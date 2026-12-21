"use server";

import { createHash } from "node:crypto";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  deleteFromR2Storage,
  isR2StorageConfigured,
  listR2FilesDetailed,
} from "@/lib/r2-storage";
import { buildStorageObjectKey, getDefaultBucketForProvider, type StorageProviderName } from "@/lib/storage/provider";
import { listSupabaseBucketRecursive } from "@/lib/storage/reconciliation";
import { isValidUuid } from "@/lib/format";
import { checkRateLimit } from "@/lib/rate-limit";
import { deleteSongPdfFromR2, getRequestOrigin, requireAuthorizedUser } from "@/lib/server-actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { isMissingRpcError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

type AdminActionResult =
  | { status: "success"; message: string }
  | { status: "error"; message: string };

const requireAdmin = () => requireAuthorizedUser(["admin"]);
const requireModeratorOrAdmin = () => requireAuthorizedUser(["admin", "moderator"]);

async function writeAuditLog(
  supabase: Awaited<ReturnType<typeof createClient>>,
  entry: {
    actorId: string;
    targetUserId?: string | null;
    targetLabel: string;
    action: string;
    details?: Record<string, unknown>;
  },
) {
  await supabase
    .from("admin_audit_logs")
    .insert({
      actor_id: entry.actorId,
      target_user_id: entry.targetUserId ?? null,
      target_label: entry.targetLabel,
      action: entry.action,
      details: entry.details ?? {},
    })
    .then(() => undefined, () => undefined);
}

/** Tạm khóa hoặc mở khóa tài khoản thành viên thường. */
export async function adminToggleUserActive(input: {
  targetUserId: string;
  targetEmail: string;
  nextActive: boolean;
  reason?: string;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { status: "error", message: "Chỉ Admin mới có quyền thực hiện thao tác này." };
  if (!isValidUuid(input.targetUserId)) return { status: "error", message: "Mã tài khoản không hợp lệ." };
  if (input.targetUserId === admin.id) {
    return { status: "error", message: "Không thể tự tạm khóa tài khoản Admin của chính bạn." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_active", {
    target_user_id: input.targetUserId,
    next_active: input.nextActive,
    note: input.reason !== undefined ? input.reason.trim().slice(0, 400) : null,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      return {
        status: "error",
        message: "Không thể cập nhật trạng thái tài khoản lúc này. Vui lòng thử lại sau.",
      };
    }
    if (error.message?.includes("admin account")) {
      return { status: "error", message: "Không thể tạm khóa tài khoản có quyền Admin." };
    }
    console.error("[admin] Failed to toggle user active:", error.code, error.message);
    return { status: "error", message: "Không thể cập nhật trạng thái tài khoản. Vui lòng thử lại." };
  }

  // Nếu có cấu hình SUPABASE_SERVICE_ROLE_KEY -> đồng bộ ban/unban ở tầng Auth để thu hồi phiên ngay lập tức
  const adminClient = createAdminClient();
  if (adminClient) {
    await adminClient.auth.admin
      .updateUserById(input.targetUserId, {
        ban_duration: input.nextActive ? "none" : "876000h",
      })
      .catch(() => undefined);
  }

  await writeAuditLog(supabase, {
    actorId: admin.id,
    targetUserId: input.targetUserId,
    targetLabel: input.targetEmail || input.targetUserId,
    action: input.nextActive ? "enable_user" : "disable_user",
    details: input.reason?.trim() ? { reason: input.reason.trim() } : {},
  });

  revalidatePath("/admin");
  return {
    status: "success",
    message: input.nextActive
      ? `Đã mở khóa tài khoản ${input.targetEmail}.`
      : `Đã tạm khóa tài khoản ${input.targetEmail}. Tài khoản sẽ bị đăng xuất và không thể truy cập.`,
  };
}

/** Gửi email chứa liên kết đặt lại mật khẩu tới tài khoản người dùng. */
export async function adminSendPasswordReset(input: {
  targetUserId: string;
  targetEmail: string;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { status: "error", message: "Chỉ Admin mới có quyền thực hiện thao tác này." };
  if (!isValidUuid(input.targetUserId)) return { status: "error", message: "Mã tài khoản không hợp lệ." };

  const email = (input.targetEmail ?? "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return { status: "error", message: "Email tài khoản không hợp lệ." };
  }

  const supabase = await createClient();
  const origin = await getRequestOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  if (error) {
    if (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit") {
      return { status: "error", message: "Đã gửi quá nhiều yêu cầu email. Vui lòng đợi ít phút rồi thử lại." };
    }
    console.error("[admin] Failed to send reset password email:", error.code, error.message);
    return { status: "error", message: "Không thể gửi email đặt lại mật khẩu. Vui lòng thử lại." };
  }

  await writeAuditLog(supabase, {
    actorId: admin.id,
    targetUserId: input.targetUserId,
    targetLabel: email,
    action: "send_password_reset",
  });

  revalidatePath("/admin");
  return {
    status: "success",
    message: `Đã gửi liên kết đặt lại mật khẩu tới email ${email}.`,
  };
}

const directPasswordSchema = z
  .string()
  .min(8, { error: "Mật khẩu mới cần ít nhất 8 ký tự." })
  .max(72, { error: "Mật khẩu mới tối đa 72 ký tự." });

/** Đặt mật khẩu mới trực tiếp cho tài khoản thường (yêu cầu SUPABASE_SERVICE_ROLE_KEY trên server). */
export async function adminSetUserPasswordDirect(input: {
  targetUserId: string;
  targetEmail: string;
  newPassword: string;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { status: "error", message: "Chỉ Admin mới có quyền thực hiện thao tác này." };
  if (!isValidUuid(input.targetUserId)) return { status: "error", message: "Mã tài khoản không hợp lệ." };

  const parsed = directPasswordSchema.safeParse(input.newPassword ?? "");
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Mật khẩu mới chưa hợp lệ." };
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    return {
      status: "error",
      message:
        "Tính năng đặt mật khẩu trực tiếp chưa được bật. Vui lòng dùng tùy chọn gửi email đặt lại mật khẩu.",
    };
  }

  const supabase = await createClient();
  const { data: targetProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", input.targetUserId)
    .maybeSingle();

  if (targetProfile?.role === "admin" && input.targetUserId !== admin.id) {
    return { status: "error", message: "Không thể đặt trực tiếp mật khẩu cho Admin khác." };
  }

  const { error } = await adminClient.auth.admin.updateUserById(input.targetUserId, {
    password: parsed.data,
  });

  if (error) {
    console.error("[admin] Failed to set direct password:", error.code, error.message);
    return { status: "error", message: "Không thể cập nhật mật khẩu trực tiếp. Vui lòng thử lại." };
  }

  await writeAuditLog(supabase, {
    actorId: admin.id,
    targetUserId: input.targetUserId,
    targetLabel: input.targetEmail || input.targetUserId,
    action: "set_password_direct",
  });

  revalidatePath("/admin");
  return {
    status: "success",
    message: `Đã đặt mật khẩu mới cho tài khoản ${input.targetEmail}. Hãy thông báo mật khẩu tạm cho người dùng để họ đổi lại sau khi đăng nhập.`,
  };
}

/** Xóa vĩnh viễn tài khoản thành viên thường cùng toàn bộ dữ liệu và tệp tin đã tải lên (xác minh email trực tiếp từ DB, xóa DB trước rồi mới dọn R2). */
export async function adminDeleteUserAccount(input: {
  targetUserId: string;
  targetEmail?: string;
  confirmEmail: string;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { status: "error", message: "Chỉ Admin mới có quyền thực hiện thao tác này." };
  if (!isValidUuid(input.targetUserId)) return { status: "error", message: "Mã tài khoản không hợp lệ." };
  if (input.targetUserId === admin.id) {
    return { status: "error", message: "Không thể tự xóa tài khoản Admin của chính bạn." };
  }

  const rate = checkRateLimit(`admin-delete-user:${admin.id}`, { limit: 10, windowMs: 10 * 60_000 });
  if (!rate.allowed) {
    return { status: "error", message: `Thao tác quá nhanh. Vui lòng thử lại sau ${rate.retryAfterSeconds} giây.` };
  }

  const supabase = await createClient();
  const { data: targetProfile, error: profileErr } = await supabase
    .from("profiles")
    .select("id, email, role")
    .eq("id", input.targetUserId)
    .maybeSingle();

  if (profileErr || !targetProfile) {
    return { status: "error", message: "Không tìm thấy tài khoản cần xóa trên hệ thống." };
  }

  if (targetProfile.role === "admin") {
    return { status: "error", message: "Không thể xóa tài khoản đang có quyền Admin." };
  }

  // Luôn đối chiếu với email thực tế trong cơ sở dữ liệu, KHÔNG tin targetEmail từ client
  const dbEmail = String(targetProfile.email ?? "").trim().toLowerCase();
  const typedEmail = (input.confirmEmail ?? "").trim().toLowerCase();
  if (!dbEmail || typedEmail !== dbEmail) {
    return { status: "error", message: "Email xác nhận không khớp với email thực tế của tài khoản cần xóa." };
  }

  // Saga xóa tài khoản bền vững: BẮT BUỘC có service-role client để tạo job + lưu manifest trước khi xóa Auth
  const adminClient = createAdminClient();
  if (!adminClient) {
    return {
      status: "error",
      message: "Thiếu SUPABASE_SERVICE_ROLE_KEY nên không thể thực hiện xóa tài khoản an toàn (bảo vệ manifest lưu trữ).",
    };
  }

  const targetUserId = input.targetUserId;
  const emailHash = createHash("sha256").update(dbEmail).digest("hex");

  // Bước 1: Thu thập ĐẦY ĐỦ manifest từ R2, Supabase Storage VÀ sổ cái `storage_objects`
  const [r2Scan, supaScan, ledgerRes] = await Promise.all([
    isR2StorageConfigured()
      ? listR2FilesDetailed(`users/${targetUserId}`, { maxDepth: Number.POSITIVE_INFINITY })
      : Promise.resolve({ complete: true, items: [], pagesScanned: 0, hasMore: false, error: undefined as string | undefined }),
    listSupabaseBucketRecursive(adminClient, getDefaultBucketForProvider("supabase"), `users/${targetUserId}`),
    adminClient
      .from("storage_objects")
      .select("storage_provider, bucket, object_path, actual_size_bytes")
      .eq("owner_id", targetUserId)
      .neq("lifecycle_status", "deleted"),
  ]);

  if (!r2Scan.complete) {
    return {
      status: "error",
      message: `Không thể thu thập đầy đủ danh sách tệp R2 (${r2Scan.error ?? "incomplete"}). Đã dừng xóa tài khoản để tránh mất dấu tệp.`,
    };
  }
  if (!supaScan.complete) {
    return {
      status: "error",
      message: `Không thể thu thập đầy đủ danh sách tệp Supabase Storage (${supaScan.error ?? "incomplete"}). Đã dừng xóa tài khoản.`,
    };
  }
  if (ledgerRes.error) {
    return {
      status: "error",
      message: "Không thể đọc sổ cái lưu trữ của tài khoản. Đã dừng xóa để bảo vệ dữ liệu.",
    };
  }

  type ManifestItem = {
    provider: StorageProviderName;
    bucket: string;
    objectPath: string;
    ownerId: string;
    sizeBytes: number;
  };
  const manifestMap = new Map<string, ManifestItem>();
  const r2Bucket = getDefaultBucketForProvider("r2");
  for (const item of r2Scan.items) {
    const key = buildStorageObjectKey({ provider: "r2", bucket: r2Bucket, objectPath: item.objectPath });
    manifestMap.set(key, { provider: "r2", bucket: r2Bucket, objectPath: item.objectPath, ownerId: targetUserId, sizeBytes: item.sizeBytes });
  }
  for (const item of supaScan.items) {
    const key = buildStorageObjectKey({ provider: "supabase", bucket: item.bucket, objectPath: item.objectPath });
    manifestMap.set(key, { provider: "supabase", bucket: item.bucket, objectPath: item.objectPath, ownerId: targetUserId, sizeBytes: item.sizeBytes });
  }
  for (const row of (ledgerRes.data ?? []) as Array<{ storage_provider: string; bucket: string; object_path: string; actual_size_bytes: number }>) {
    const provider: StorageProviderName = row.storage_provider === "supabase" ? "supabase" : "r2";
    const bucket = row.bucket?.trim() || getDefaultBucketForProvider(provider);
    const key = buildStorageObjectKey({ provider, bucket, objectPath: row.object_path });
    if (!manifestMap.has(key)) {
      manifestMap.set(key, { provider, bucket, objectPath: row.object_path, ownerId: targetUserId, sizeBytes: Number(row.actual_size_bytes ?? 0) });
    }
  }
  const manifest = [...manifestMap.values()];

  // Bước 2: Lưu manifest bền vững vào `account_deletion_jobs` (không bị CASCADE khi xóa auth.users)
  const { data: jobRow, error: jobErr } = await adminClient
    .from("account_deletion_jobs")
    .insert({
      target_user_id: targetUserId,
      target_email_hash: emailHash,
      requested_by: admin.id,
      status: "manifest_captured",
      manifest,
      attempts: 1,
    })
    .select("job_id")
    .single();

  if (jobErr || !jobRow?.job_id) {
    console.error("[admin] Failed to persist account_deletion_jobs manifest:", jobErr?.code, jobErr?.message);
    return {
      status: "error",
      message: "Không thể lưu manifest xóa tài khoản bền vững. Đã dừng xóa để tránh mất dấu tệp.",
    };
  }
  const jobId = String(jobRow.job_id);

  // Bước 3: Xóa từng object vật lý theo đúng provider + bucket trong manifest
  await adminClient
    .from("account_deletion_jobs")
    .update({ status: "deleting_objects", updated_at: new Date().toISOString() })
    .eq("job_id", jobId);

  const deletedObjects: ManifestItem[] = [];
  const failedObjects: Array<ManifestItem & { error: string }> = [];

  for (const obj of manifest) {
    try {
      let ok = false;
      if (obj.provider === "supabase") {
        const rm = await adminClient.storage.from(obj.bucket).remove([obj.objectPath]);
        ok = !rm.error;
      } else {
        ok = await deleteFromR2Storage(obj.objectPath);
      }
      if (ok) deletedObjects.push(obj);
      else failedObjects.push({ ...obj, error: "PROVIDER_DELETE_FAILED" });
    } catch (err) {
      failedObjects.push({ ...obj, error: err instanceof Error ? err.message : "DELETE_EXCEPTION" });
    }
  }

  if (failedObjects.length > 0) {
    await adminClient
      .from("account_deletion_jobs")
      .update({
        status: "failed",
        deleted_objects: deletedObjects,
        failed_objects: failedObjects,
        last_error: `Còn ${failedObjects.length} tệp chưa xóa được khỏi kho lưu trữ.`,
        updated_at: new Date().toISOString(),
      })
      .eq("job_id", jobId);

    return {
      status: "error",
      message: `Đã dừng trước khi xóa Auth vì còn ${failedObjects.length}/${manifest.length} tệp chưa dọn được (jobId: ${jobId}). Bạn có thể thử chạy lại tác vụ.`,
    };
  }

  await adminClient
    .from("account_deletion_jobs")
    .update({
      status: "objects_deleted",
      deleted_objects: deletedObjects,
      failed_objects: [],
      updated_at: new Date().toISOString(),
    })
    .eq("job_id", jobId);

  // Bước 4: CHỈ xóa tài khoản Auth sau khi toàn bộ object trong manifest đã xóa thành công
  const { error: adminDeleteError } = await adminClient.auth.admin.deleteUser(targetUserId);
  if (adminDeleteError) {
    await adminClient
      .from("account_deletion_jobs")
      .update({
        status: "failed",
        last_error: adminDeleteError.message,
        updated_at: new Date().toISOString(),
      })
      .eq("job_id", jobId);
    console.error("[admin] Failed to delete user via Admin API:", adminDeleteError.code, adminDeleteError.message);
    return { status: "error", message: `Đã dọn ${deletedObjects.length} tệp nhưng xóa tài khoản Auth thất bại (jobId: ${jobId}).` };
  }

  await adminClient
    .from("account_deletion_jobs")
    .update({ status: "completed", updated_at: new Date().toISOString() })
    .eq("job_id", jobId);

  await writeAuditLog(supabase, {
    actorId: admin.id,
    targetUserId: targetUserId,
    targetLabel: dbEmail,
    action: "delete_user",
    details: { jobId, manifestCount: manifest.length, deletedCount: deletedObjects.length },
  });

  revalidatePath("/", "layout");
  return {
    status: "success",
    message: `Đã xóa vĩnh viễn tài khoản ${dbEmail} cùng toàn bộ ${deletedObjects.length} tệp tin liên quan (jobId: ${jobId}).`,
  };
}

const adminEditProfileSchema = z.object({
  targetUserId: z.string().refine(isValidUuid, { error: "Mã tài khoản không hợp lệ." }),
  displayName: z
    .string()
    .trim()
    .min(2, { error: "Tên hiển thị cần ít nhất 2 ký tự." })
    .max(80, { error: "Tên hiển thị tối đa 80 ký tự." }),
  saintName: z.string().trim().max(60, { error: "Tên Thánh tối đa 60 ký tự." }).optional(),
  phone: z
    .string()
    .trim()
    .max(24, { error: "Số điện thoại tối đa 24 ký tự." })
    .refine((val) => val === "" || /^[0-9+\s().-]{7,24}$/.test(val), { error: "Số điện thoại chưa hợp lệ." })
    .optional(),
  parishName: z.string().trim().max(120, { error: "Tên giáo xứ tối đa 120 ký tự." }).optional(),
  dioceseName: z.string().trim().max(120, { error: "Tên giáo phận tối đa 120 ký tự." }).optional(),
  ministryRole: z.string().trim().max(80, { error: "Vai trò mục vụ tối đa 80 ký tự." }).optional(),
  adminNote: z.string().trim().max(400, { error: "Ghi chú tối đa 400 ký tự." }).optional(),
});

/** Chỉnh sửa thông tin hồ sơ được phép của người dùng từ Admin Dashboard kèm ghi nhật ký quản trị. */
export async function adminUpdateUserProfile(input: {
  targetUserId: string;
  targetEmail?: string;
  displayName: string;
  saintName?: string;
  phone?: string;
  parishName?: string;
  dioceseName?: string;
  ministryRole?: string;
  adminNote?: string;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { status: "error", message: "Chỉ Admin mới có quyền chỉnh sửa hồ sơ người dùng." };

  const parsed = adminEditProfileSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Dữ liệu hồ sơ không hợp lệ." };
  }

  const supabase = await createClient();
  const { error: rpcError } = await supabase.rpc("admin_update_user_profile", {
    target_user_id: parsed.data.targetUserId,
    next_display_name: parsed.data.displayName,
    next_saint_name: parsed.data.saintName ?? "",
    next_phone: parsed.data.phone ?? "",
    next_parish_name: parsed.data.parishName ?? "",
    next_diocese_name: parsed.data.dioceseName ?? "",
    next_ministry_role: parsed.data.ministryRole ?? "",
    next_note: parsed.data.adminNote ?? "",
  });

  if (rpcError) {
    // Dự phòng nếu chưa chạy migration hàm `admin_update_user_profile` mới nhưng có SUPABASE_SERVICE_ROLE_KEY
    const adminClient = createAdminClient();
    if (isMissingRpcError(rpcError) && adminClient) {
      const { error: directErr } = await adminClient
        .from("profiles")
        .update({
          display_name: parsed.data.displayName,
          saint_name: parsed.data.saintName || null,
          phone: parsed.data.phone || null,
          parish_name: parsed.data.parishName || null,
          diocese_name: parsed.data.dioceseName || null,
          ministry_role: parsed.data.ministryRole || null,
          admin_note: parsed.data.adminNote || null,
        })
        .eq("id", parsed.data.targetUserId);
      if (directErr) {
        console.error("[admin] Fallback profile update failed:", directErr.code, directErr.message);
        return { status: "error", message: "Không thể cập nhật thông tin người dùng." };
      }
    } else {
      console.error("[admin] Failed to update user profile:", rpcError.code, rpcError.message);
      return {
        status: "error",
        message: isMissingRpcError(rpcError)
          ? "Không thể cập nhật thông tin tài khoản lúc này. Vui lòng thử lại sau."
          : "Không thể cập nhật hồ sơ người dùng.",
      };
    }
  }

  await writeAuditLog(supabase, {
    actorId: admin.id,
    targetUserId: parsed.data.targetUserId,
    targetLabel: input.targetEmail || parsed.data.displayName,
    action: "update_user_profile",
    details: { displayName: parsed.data.displayName },
  });

  revalidatePath("/admin");
  return { status: "success", message: `Đã cập nhật hồ sơ tài khoản ${parsed.data.displayName}.` };
}

/**
 * Xác thực lại mật khẩu gắn chặt với đúng phiên Admin hiện tại (`user.id === adminId` và đúng `email`).
 * Hủy ngay token tạm để không tạo phiên thừa.
 */
async function verifyAdminPassword(adminId: string, email: string, password: string): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey || !adminId || !email || !password) return false;

  const statelessClient = createSupabaseClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  const { data, error } = await statelessClient.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error || !data.user) return false;
  const matchesCurrentAdmin =
    data.user.id === adminId &&
    (data.user.email ?? "").trim().toLowerCase() === email.trim().toLowerCase();

  await statelessClient.auth.signOut({ scope: "local" }).catch(() => undefined);
  return matchesCurrentAdmin;
}

/** Cấp hoặc thay đổi quyền tài khoản (`member` / `moderator` / `admin`). Luôn yêu cầu xác nhận mật khẩu của đúng Admin hiện tại. */
export async function adminSetUserRole(input: {
  targetUserId: string;
  targetEmail: string;
  nextRole: "member" | "moderator" | "admin";
  adminPassword: string;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { status: "error", message: "Chỉ tài khoản Admin mới có quyền phân quyền tài khoản." };
  if (!isValidUuid(input.targetUserId)) return { status: "error", message: "Mã tài khoản không hợp lệ." };
  if (input.targetUserId === admin.id) {
    return { status: "error", message: "Không thể tự thay đổi vai trò của chính bạn." };
  }
  if (input.nextRole !== "member" && input.nextRole !== "moderator" && input.nextRole !== "admin") {
    return { status: "error", message: "Vai trò phân quyền không hợp lệ." };
  }

  const rate = checkRateLimit(`admin-reauth:${admin.id}`, { limit: 6, windowMs: 10 * 60_000 });
  if (!rate.allowed) {
    return {
      status: "error",
      message: `Bạn đã nhập sai hoặc thử quá nhiều lần. Vui lòng đợi ${rate.retryAfterSeconds} giây rồi thử lại.`,
    };
  }

  const password = input.adminPassword ?? "";
  if (!password.trim()) {
    return { status: "error", message: "Vui lòng nhập mật khẩu tài khoản Admin để xác nhận phân quyền." };
  }

  const isPasswordValid = await verifyAdminPassword(admin.id, admin.email, password);
  if (!isPasswordValid) {
    return { status: "error", message: "Mật khẩu xác nhận không chính xác. Vui lòng kiểm tra lại." };
  }

  const supabase = await createClient();
  const { data: targetRow } = await supabase
    .from("profiles")
    .select("email, role")
    .eq("id", input.targetUserId)
    .maybeSingle();

  const previousRole = targetRow?.role ?? "member";
  const resolvedEmail = String(targetRow?.email || input.targetEmail || input.targetUserId);

  const { error } = await supabase.rpc("admin_set_user_role", {
    target_user_id: input.targetUserId,
    next_role: input.nextRole,
  });

  if (error) {
    if (error.message?.includes("last active admin")) {
      return { status: "error", message: "Không thể hạ quyền tài khoản Admin đang hoạt động cuối cùng của hệ thống." };
    }
    if (error.code === "22023") {
      return {
        status: "error",
        message: "Không thể cập nhật vai trò tài khoản lúc này. Vui lòng thử lại sau.",
      };
    }
    console.error("[admin] Failed to update user role:", error.code, error.message);
    return { status: "error", message: "Không thể cập nhật vai trò tài khoản lúc này. Vui lòng thử lại sau." };
  }

  const auditAction =
    input.nextRole === "admin"
      ? "promote_admin"
      : input.nextRole === "moderator"
        ? "promote_moderator"
        : "demote_member";

  await writeAuditLog(supabase, {
    actorId: admin.id,
    targetUserId: input.targetUserId,
    targetLabel: resolvedEmail,
    action: auditAction,
    details: { previousRole, nextRole: input.nextRole },
  });

  revalidatePath("/", "layout");
  return {
    status: "success",
    message:
      input.nextRole === "admin"
        ? `Đã cấp quyền Admin tối cao cho ${resolvedEmail}.`
        : input.nextRole === "moderator"
          ? `Đã cấp quyền Quản trị viên (kiểm duyệt nội dung) cho ${resolvedEmail}.`
          : `Đã chuyển vai trò của ${resolvedEmail} về Thành viên thường.`,
  };
}

/** Quản lý bài hát (Chỉ người tạo mới có quyền chỉnh riêng tư; Admin và Quản trị viên chỉ được xem hoặc xóa bài hát kèm tệp PDF). */
export async function adminModerateSong(input: {
  songId: string;
  songTitle: string;
  action: "delete";
}): Promise<AdminActionResult> {
  const actor = await requireModeratorOrAdmin();
  if (!actor) return { status: "error", message: "Chỉ Admin hoặc Quản trị viên mới có quyền quản lý bài hát." };
  if (!isValidUuid(input.songId)) return { status: "error", message: "Mã bài hát không hợp lệ." };

  const supabase = await createClient();
  const { data: deletedPdfUrl, error } = await supabase.rpc("admin_moderate_song", {
    target_song_id: input.songId,
    moderation_action: "delete",
  });

  if (error) {
    console.error("[admin] Failed to moderate song:", error.code, error.message);
    return { status: "error", message: "Không thể xóa bài hát lúc này. Vui lòng thử lại sau." };
  }

  if (typeof deletedPdfUrl === "string" && deletedPdfUrl.trim()) {
    await deleteSongPdfFromR2(deletedPdfUrl);
  }

  await writeAuditLog(supabase, {
    actorId: actor.id,
    targetLabel: input.songTitle || input.songId,
    action: "delete_public_song",
    details: { songId: input.songId },
  });

  revalidatePath("/", "layout");
  return {
    status: "success",
    message: `Đã xóa bài hát "${input.songTitle}".`,
  };
}

/**
 * Điều chỉnh hạn mức lưu trữ riêng cho từng tài khoản (chỉ Admin được phép).
 * Truyền `quotaMb: null` để đưa tài khoản về hạn mức mặc định theo vai trò.
 */
export async function adminSetUserStorageQuota(input: {
  targetUserId: string;
  targetEmail?: string;
  quotaMb: number | null;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) {
    return { status: "error", message: "Chỉ Admin mới có quyền điều chỉnh hạn mức lưu trữ tài khoản." };
  }
  if (!isValidUuid(input.targetUserId)) {
    return { status: "error", message: "Mã tài khoản không hợp lệ." };
  }

  let nextQuotaBytes: number | null = null;
  if (input.quotaMb !== null) {
    if (!Number.isFinite(input.quotaMb) || input.quotaMb < 0 || input.quotaMb > 1_048_576) {
      return { status: "error", message: "Hạn mức phải từ 0 MB đến 1.048.576 MB (1 TB)." };
    }
    nextQuotaBytes = Math.round(input.quotaMb * 1024 * 1024);
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_storage_quota", {
    target_user_id: input.targetUserId,
    next_quota_bytes: nextQuotaBytes,
  });

  if (error) {
    console.error("[admin] Failed to set user storage quota:", error.code, error.message);
    return { status: "error", message: "Không thể cập nhật hạn mức lưu trữ tài khoản. Vui lòng thử lại." };
  }

  await writeAuditLog(supabase, {
    actorId: admin.id,
    targetUserId: input.targetUserId,
    targetLabel: input.targetEmail || input.targetUserId,
    action: "update_user_storage_quota",
    details: { quotaMb: input.quotaMb, quotaBytes: nextQuotaBytes },
  });

  revalidatePath("/admin");
  revalidatePath("/account");
  return {
    status: "success",
    message:
      input.quotaMb === null
        ? `Đã đặt lại hạn mức lưu trữ của ${input.targetEmail || "tài khoản"} về mặc định theo vai trò.`
        : `Đã cập nhật hạn mức lưu trữ của ${input.targetEmail || "tài khoản"} thành ${input.quotaMb} MB.`,
  };
}

/** Cập nhật cấu hình hạn mức lưu trữ toàn hệ thống và định mức mặc định theo vai trò (chỉ Admin). */
export async function adminUpdateStorageConfig(input: {
  globalQuotaMb: number;
  memberQuotaMb: number;
  moderatorQuotaMb: number;
  adminQuotaMb: number;
  warnSoftPct?: number;
  warnMediumPct?: number;
  warnCriticalPct?: number;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) {
    return { status: "error", message: "Chỉ Admin mới có quyền thay đổi cấu hình hạn mức hệ thống." };
  }

  const globalBytes = Math.round(input.globalQuotaMb * 1024 * 1024);
  const memberBytes = Math.round(input.memberQuotaMb * 1024 * 1024);
  const moderatorBytes = Math.round(input.moderatorQuotaMb * 1024 * 1024);
  const adminBytes = Math.round(input.adminQuotaMb * 1024 * 1024);

  if (globalBytes < 1024 * 1024 || memberBytes < 0 || moderatorBytes < 0 || adminBytes < 0) {
    return { status: "error", message: "Giá trị hạn mức không hợp lệ (tối thiểu hệ thống 1 MB)." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_storage_config", {
    p_global_quota_bytes: globalBytes,
    p_member_quota_bytes: memberBytes,
    p_moderator_quota_bytes: moderatorBytes,
    p_admin_quota_bytes: adminBytes,
    p_warn_soft_pct: input.warnSoftPct ?? 70,
    p_warn_medium_pct: input.warnMediumPct ?? 85,
    p_warn_critical_pct: input.warnCriticalPct ?? 95,
  });

  if (error) {
    console.error("[admin] Failed to update storage config:", error.code, error.message);
    return { status: "error", message: "Không thể lưu cấu hình hạn mức lưu trữ hệ thống." };
  }

  await writeAuditLog(supabase, {
    actorId: admin.id,
    targetLabel: "Cấu hình hạn mức hệ thống",
    action: "update_storage_config",
    details: {
      globalQuotaMb: input.globalQuotaMb,
      memberQuotaMb: input.memberQuotaMb,
      moderatorQuotaMb: input.moderatorQuotaMb,
      adminQuotaMb: input.adminQuotaMb,
    },
  });

  revalidatePath("/admin");
  revalidatePath("/account");
  return { status: "success", message: "Đã lưu cấu hình hạn mức lưu trữ toàn hệ thống." };
}
