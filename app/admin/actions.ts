"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";

import { getCurrentUser, isAdminUser, isModeratorOrAdmin } from "@/lib/auth";
import {
  deleteDirectoryFromBunnyStorage,
  deleteFromBunnyStorage,
  extractBunnyObjectPathFromUrl,
  isBunnyStorageConfigured,
} from "@/lib/bunny-storage";
import { isValidUuid } from "@/lib/slides";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type AdminActionResult =
  | { status: "success"; message: string }
  | { status: "error"; message: string };

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) return null;
  const admin = await isAdminUser(user.id);
  if (!admin) return null;
  return user;
}

async function requireModeratorOrAdmin() {
  const user = await getCurrentUser();
  if (!user) return null;
  const allowed = await isModeratorOrAdmin(user.id);
  if (!allowed) return null;
  return user;
}

async function getOrigin() {
  const headerList = await headers();
  const origin = headerList.get("origin");
  if (origin) return origin;
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const protocol = headerList.get("x-forwarded-proto") ?? "http";
  return `${protocol}://${host}`;
}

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
  if (!admin) return { status: "error", message: "Chỉ Quản trị viên mới có quyền thực hiện thao tác này." };
  if (!isValidUuid(input.targetUserId)) return { status: "error", message: "Mã tài khoản không hợp lệ." };
  if (input.targetUserId === admin.id) {
    return { status: "error", message: "Không thể tự tạm khóa tài khoản quản trị của chính bạn." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_active", {
    target_user_id: input.targetUserId,
    next_active: input.nextActive,
    note: input.reason !== undefined ? input.reason.trim().slice(0, 400) : null,
  });

  if (error) {
    if (error.code === "PGRST202") {
      return {
        status: "error",
        message: "Hàm quản trị chưa được tạo trên cơ sở dữ liệu. Hãy chạy lại file supabase/schema.sql trong SQL Editor.",
      };
    }
    if (error.message?.includes("admin account")) {
      return { status: "error", message: "Không thể tạm khóa tài khoản có quyền Quản trị viên." };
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
  if (!admin) return { status: "error", message: "Chỉ Quản trị viên mới có quyền thực hiện thao tác này." };
  if (!isValidUuid(input.targetUserId)) return { status: "error", message: "Mã tài khoản không hợp lệ." };

  const email = (input.targetEmail ?? "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return { status: "error", message: "Email tài khoản không hợp lệ." };
  }

  const supabase = await createClient();
  const origin = await getOrigin();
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
  if (!admin) return { status: "error", message: "Chỉ Quản trị viên mới có quyền thực hiện thao tác này." };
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
        "Chưa cấu hình khóa quản trị máy chủ (SUPABASE_SERVICE_ROLE_KEY). Hãy dùng tùy chọn gửi email đặt lại mật khẩu.",
    };
  }

  const supabase = await createClient();
  const { data: targetProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", input.targetUserId)
    .maybeSingle();

  if (targetProfile?.role === "admin" && input.targetUserId !== admin.id) {
    return { status: "error", message: "Không thể đặt trực tiếp mật khẩu cho Quản trị viên khác." };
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

/** Xóa vĩnh viễn tài khoản thành viên thường cùng toàn bộ dữ liệu và tệp tin đã tải lên. */
export async function adminDeleteUserAccount(input: {
  targetUserId: string;
  targetEmail: string;
  confirmEmail: string;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { status: "error", message: "Chỉ Quản trị viên mới có quyền thực hiện thao tác này." };
  if (!isValidUuid(input.targetUserId)) return { status: "error", message: "Mã tài khoản không hợp lệ." };
  if (input.targetUserId === admin.id) {
    return { status: "error", message: "Không thể tự xóa tài khoản quản trị của chính bạn." };
  }

  const expectedEmail = (input.targetEmail ?? "").trim().toLowerCase();
  const typedEmail = (input.confirmEmail ?? "").trim().toLowerCase();
  if (!expectedEmail || typedEmail !== expectedEmail) {
    return { status: "error", message: "Email xác nhận không khớp với tài khoản cần xóa." };
  }

  const supabase = await createClient();
  const { data: targetProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", input.targetUserId)
    .maybeSingle();

  if (targetProfile?.role === "admin") {
    return { status: "error", message: "Không thể xóa tài khoản đang có quyền Quản trị viên." };
  }

  // Bước 1: Xóa sạch tệp tin hình ảnh và sheet nhạc PDF của người dùng trên Bunny Storage
  if (isBunnyStorageConfigured()) {
    await Promise.all([
      deleteDirectoryFromBunnyStorage(`mass-images/${input.targetUserId}`).catch(() => false),
      deleteDirectoryFromBunnyStorage(`songs/pdfs/${input.targetUserId}`).catch(() => false),
    ]);
  }

  // Bước 2: Xóa tài khoản khỏi auth.users (ưu tiên Admin API nếu có key, dự phòng RPC SECURITY DEFINER)
  const adminClient = createAdminClient();
  if (adminClient) {
    const { error: adminDeleteError } = await adminClient.auth.admin.deleteUser(input.targetUserId);
    if (adminDeleteError) {
      console.error("[admin] Failed to delete user via Admin API:", adminDeleteError.code, adminDeleteError.message);
      return { status: "error", message: "Không thể xóa tài khoản. Vui lòng thử lại." };
    }
  } else {
    const { error: rpcError } = await supabase.rpc("admin_delete_user", {
      target_user_id: input.targetUserId,
    });
    if (rpcError) {
      if (rpcError.code === "PGRST202") {
        return {
          status: "error",
          message: "Hàm xóa tài khoản chưa được tạo trên cơ sở dữ liệu. Hãy chạy lại file supabase/schema.sql trong SQL Editor.",
        };
      }
      console.error("[admin] Failed to delete user via RPC:", rpcError.code, rpcError.message);
      return {
        status: "error",
        message: "Không thể xóa tài khoản. Hãy đảm bảo đã chạy đầy đủ file supabase/schema.sql hoặc cấu hình SUPABASE_SERVICE_ROLE_KEY.",
      };
    }
  }

  await writeAuditLog(supabase, {
    actorId: admin.id,
    targetUserId: input.targetUserId,
    targetLabel: expectedEmail,
    action: "delete_user",
  });

  revalidatePath("/", "layout");
  return {
    status: "success",
    message: `Đã xóa vĩnh viễn tài khoản ${expectedEmail} cùng toàn bộ bài trình chiếu, bài hát và tệp tin liên quan.`,
  };
}

/** Cập nhật ghi chú quản trị nội bộ cho một tài khoản. */
export async function adminUpdateUserNote(input: {
  targetUserId: string;
  targetEmail: string;
  note: string;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { status: "error", message: "Chỉ Quản trị viên mới có quyền thực hiện thao tác này." };
  if (!isValidUuid(input.targetUserId)) return { status: "error", message: "Mã tài khoản không hợp lệ." };

  const cleanNote = (input.note ?? "").trim().slice(0, 400);
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_update_user_note", {
    target_user_id: input.targetUserId,
    note: cleanNote,
  });

  if (error) {
    console.error("[admin] Failed to update user note:", error.code, error.message);
    return { status: "error", message: "Không thể lưu ghi chú. Hãy chạy lại file supabase/schema.sql nếu chưa cập nhật." };
  }

  await writeAuditLog(supabase, {
    actorId: admin.id,
    targetUserId: input.targetUserId,
    targetLabel: input.targetEmail || input.targetUserId,
    action: "update_note",
  });

  revalidatePath("/admin");
  return { status: "success", message: "Đã lưu ghi chú quản trị." };
}

/** Cấp hoặc thu hồi quyền Quản trị viên nội dung (`moderator`). Tuyệt đối không cho cấp/gỡ quyền `admin` qua giao diện web. */
export async function adminSetUserRole(input: {
  targetUserId: string;
  targetEmail: string;
  nextRole: "member" | "moderator";
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { status: "error", message: "Chỉ tài khoản Admin mới có quyền phân quyền Quản trị viên." };
  if (!isValidUuid(input.targetUserId)) return { status: "error", message: "Mã tài khoản không hợp lệ." };
  if (input.targetUserId === admin.id) {
    return { status: "error", message: "Không thể tự thay đổi vai trò của chính bạn." };
  }
  if (input.nextRole !== "member" && input.nextRole !== "moderator") {
    return { status: "error", message: "Chỉ được phép cấp hoặc gỡ quyền Quản trị viên (moderator)." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_user_role", {
    target_user_id: input.targetUserId,
    next_role: input.nextRole,
  });

  if (error) {
    if (error.message?.includes("admin account")) {
      return { status: "error", message: "Không thể thay đổi quyền của tài khoản Admin." };
    }
    console.error("[admin] Failed to update user role:", error.code, error.message);
    return { status: "error", message: "Không thể cập nhật vai trò tài khoản. Vui lòng chạy lại supabase/schema.sql nếu chưa cập nhật." };
  }

  await writeAuditLog(supabase, {
    actorId: admin.id,
    targetUserId: input.targetUserId,
    targetLabel: input.targetEmail || input.targetUserId,
    action: input.nextRole === "moderator" ? "promote_moderator" : "demote_member",
  });

  revalidatePath("/", "layout");
  return {
    status: "success",
    message:
      input.nextRole === "moderator"
        ? `Đã cấp quyền Quản trị viên (kiểm duyệt nội dung) cho ${input.targetEmail}.`
        : `Đã gỡ quyền Quản trị viên của ${input.targetEmail} về Thành viên thường.`,
  };
}

/** Kiểm duyệt bài hát công khai (Admin và Quản trị viên moderator đều có quyền ẩn về riêng tư hoặc xóa bài hát vi phạm kèm tệp PDF). */
export async function adminModerateSong(input: {
  songId: string;
  songTitle: string;
  action: "set_private" | "delete";
}): Promise<AdminActionResult> {
  const actor = await requireModeratorOrAdmin();
  if (!actor) return { status: "error", message: "Chỉ Admin hoặc Quản trị viên mới có quyền kiểm duyệt bài hát." };
  if (!isValidUuid(input.songId)) return { status: "error", message: "Mã bài hát không hợp lệ." };

  const supabase = await createClient();
  const { data: deletedPdfUrl, error } = await supabase.rpc("admin_moderate_song", {
    target_song_id: input.songId,
    moderation_action: input.action,
  });

  if (error) {
    console.error("[admin] Failed to moderate song:", error.code, error.message);
    return { status: "error", message: "Không thể xử lý bài hát. Hãy chạy lại file supabase/schema.sql nếu chưa cập nhật." };
  }

  if (input.action === "delete" && typeof deletedPdfUrl === "string" && deletedPdfUrl.trim()) {
    const objectPath = extractBunnyObjectPathFromUrl(deletedPdfUrl);
    if (objectPath && objectPath.startsWith("songs/pdfs/")) {
      await deleteFromBunnyStorage(objectPath).catch(() => false);
    }
  }

  await writeAuditLog(supabase, {
    actorId: actor.id,
    targetLabel: input.songTitle || input.songId,
    action: input.action === "delete" ? "delete_public_song" : "hide_public_song",
    details: { songId: input.songId },
  });

  revalidatePath("/", "layout");
  return {
    status: "success",
    message:
      input.action === "delete"
        ? `Đã xóa bài hát công khai "${input.songTitle}".`
        : `Đã chuyển bài hát "${input.songTitle}" sang chế độ riêng tư.`,
  };
}

/**
 * Điều chỉnh hạn mức dung lượng lưu trữ (ĐANG TẠM KHÓA cho giai đoạn sau theo yêu cầu).
 * Khóa chặt ở cả tầng giao diện lẫn server action để bảo đảm an toàn.
 */
export async function adminUpdateStorageQuota(input: {
  targetUserId: string;
  quotaMb: number;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { status: "error", message: "Chỉ Quản trị viên mới có quyền thực hiện thao tác này." };
  if (!isValidUuid(input.targetUserId) || !Number.isFinite(input.quotaMb)) {
    return { status: "error", message: "Tham số hạn mức dung lượng không hợp lệ." };
  }
  return {
    status: "error",
    message: "Tính năng mở rộng / điều chỉnh hạn mức dung lượng lưu trữ hiện đang được tạm khóa cho giai đoạn sau.",
  };
}
