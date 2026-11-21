"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { isObjectPathOwnedByUser } from "@/lib/account";
import { deleteFromBunnyStorage, extractBunnyObjectPathFromUrl } from "@/lib/bunny-storage";
import type { MassSection } from "@/lib/pptmass-types";
import { createClient } from "@/lib/supabase/server";

export type AccountActionResult =
  | { status: "success"; message: string }
  | { status: "error"; message: string };

export type DeleteFileActionResult =
  | { status: "deleted"; objectPath: string; unlinkedCount: number }
  | { status: "error"; message: string };

export type BulkCleanupActionResult =
  | { status: "cleaned"; deletedPaths: string[]; skippedCount: number }
  | { status: "error"; message: string };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, { error: "Họ và tên cần ít nhất 2 ký tự." })
    .max(80, { error: "Họ và tên tối đa 80 ký tự." }),
  saintName: z.string().trim().max(60, { error: "Tên Thánh tối đa 60 ký tự." }).optional(),
  dateOfBirth: z
    .string()
    .trim()
    .refine((val) => val === "" || DATE_RE.test(val), { error: "Ngày sinh không đúng định dạng YYYY-MM-DD." })
    .optional(),
  phone: z
    .string()
    .trim()
    .max(24, { error: "Số điện thoại tối đa 24 ký tự." })
    .refine((val) => val === "" || /^[0-9+\s().-]{7,24}$/.test(val), { error: "Số điện thoại chưa hợp lệ." })
    .optional(),
  parishName: z.string().trim().max(120, { error: "Tên giáo xứ / cộng đoàn tối đa 120 ký tự." }).optional(),
  dioceseName: z.string().trim().max(120, { error: "Tên giáo phận tối đa 120 ký tự." }).optional(),
  ministryRole: z.string().trim().max(80, { error: "Ban ngành / vai trò tối đa 80 ký tự." }).optional(),
  defaultAspectRatio: z.enum(["16:9", "4:3"]).optional(),
  bio: z.string().trim().max(400, { error: "Giới thiệu ngắn tối đa 400 ký tự." }).optional(),
});

const emailSchema = z.email({ error: "Địa chỉ email không hợp lệ." });

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, { error: "Vui lòng nhập mật khẩu hiện tại." }),
    newPassword: z
      .string()
      .min(8, { error: "Mật khẩu mới cần ít nhất 8 ký tự." })
      .max(72, { error: "Mật khẩu mới tối đa 72 ký tự." }),
    confirmPassword: z.string().min(1, { error: "Vui lòng xác nhận mật khẩu mới." }),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp.",
    path: ["confirmPassword"],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "Mật khẩu mới phải khác mật khẩu hiện tại.",
    path: ["newPassword"],
  });

/** Cập nhật toàn bộ hồ sơ cá nhân vào bảng `public.profiles` và đồng bộ `display_name` với Auth. */
export async function updateAccountProfile(input: {
  displayName: string;
  saintName?: string;
  dateOfBirth?: string;
  phone?: string;
  parishName?: string;
  dioceseName?: string;
  ministryRole?: string;
  defaultAspectRatio?: "16:9" | "4:3";
  bio?: string;
}): Promise<AccountActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Thông tin hồ sơ chưa hợp lệ." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để cập nhật hồ sơ." };
  }

  const profilePayload = {
    display_name: parsed.data.displayName,
    saint_name: parsed.data.saintName || null,
    date_of_birth: parsed.data.dateOfBirth || null,
    phone: parsed.data.phone || null,
    parish_name: parsed.data.parishName || null,
    diocese_name: parsed.data.dioceseName || null,
    ministry_role: parsed.data.ministryRole || null,
    default_aspect_ratio: parsed.data.defaultAspectRatio ?? "16:9",
    bio: parsed.data.bio || null,
  };

  // Kiểm tra hồ sơ đã tồn tại trong `public.profiles` chưa (không bao giờ truyền `role`/`is_active` từ client)
  const { data: existing, error: checkError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (checkError) {
    if (checkError.code === "PGRST205" || checkError.code === "42P01") {
      return {
        status: "error",
        message: "Bảng profiles chưa được tạo trên Supabase. Hãy chạy mục 2 trong file supabase/schema.sql.",
      };
    }
    console.error("[account] Failed to check profile row:", checkError.code, checkError.message);
    return { status: "error", message: "Không thể cập nhật hồ sơ. Vui lòng thử lại." };
  }

  const { error: saveError } = existing
    ? await supabase.from("profiles").update(profilePayload).eq("id", user.id)
    : await supabase.from("profiles").insert({
        id: user.id,
        email: user.email ?? "",
        ...profilePayload,
      });

  if (saveError) {
    console.error("[account] Failed to save profile row:", saveError.code, saveError.message);
    return { status: "error", message: "Không thể lưu hồ sơ cá nhân. Vui lòng thử lại." };
  }

  // Đồng bộ tên hiển thị lên Auth metadata để thanh tiêu đề & JWT luôn khớp ngay lập tức
  await supabase.auth.updateUser({
    data: {
      display_name: parsed.data.displayName,
      full_name: parsed.data.displayName,
    },
  });

  revalidatePath("/", "layout");
  return { status: "success", message: "Đã lưu thông tin hồ sơ cá nhân." };
}

/** Cập nhật địa chỉ email tài khoản (Supabase sẽ gửi thư xác nhận nếu bật xác thực đổi email). */
export async function updateAccountEmail(input: { email: string }): Promise<AccountActionResult> {
  const normalizedEmail = (input.email ?? "").trim().toLowerCase();
  const parsed = emailSchema.safeParse(normalizedEmail);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Địa chỉ email không hợp lệ." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để thay đổi email." };
  }

  if ((user.email ?? "").toLowerCase() === parsed.data) {
    return { status: "error", message: "Email mới đang trùng với email hiện tại." };
  }

  const { error } = await supabase.auth.updateUser({ email: parsed.data });
  if (error) {
    if (error.code === "email_exists" || error.code === "user_already_exists") {
      return { status: "error", message: "Địa chỉ email này đã được sử dụng bởi tài khoản khác." };
    }
    if (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit") {
      return { status: "error", message: "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút." };
    }
    console.error("[account] Failed to update email:", error.code, error.message);
    return { status: "error", message: "Không thể thay đổi email. Vui lòng thử lại." };
  }

  revalidatePath("/", "layout");
  return {
    status: "success",
    message: `Đã gửi yêu cầu đổi email sang ${parsed.data}. Hãy kiểm tra hộp thư để xác nhận nếu hệ thống yêu cầu.`,
  };
}

/** Đổi mật khẩu sau khi xác minh đúng mật khẩu hiện tại. */
export async function changeAccountPassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<AccountActionResult> {
  const parsed = passwordSchema.safeParse(input);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Thông tin mật khẩu chưa hợp lệ." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.email) {
    return { status: "error", message: "Vui lòng đăng nhập để đổi mật khẩu." };
  }

  // Xác minh mật khẩu hiện tại trước khi cho phép đặt mật khẩu mới
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword,
  });
  if (verifyError) {
    return { status: "error", message: "Mật khẩu hiện tại không chính xác." };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });
  if (updateError) {
    if (updateError.code === "weak_password") {
      return { status: "error", message: "Mật khẩu mới quá yếu. Hãy kết hợp chữ hoa, chữ thường và số." };
    }
    console.error("[account] Failed to update password:", updateError.code, updateError.message);
    return { status: "error", message: "Không thể đổi mật khẩu. Vui lòng thử lại." };
  }

  revalidatePath("/", "layout");
  return { status: "success", message: "Đã đổi mật khẩu thành công." };
}

/** Đăng xuất khỏi tất cả các thiết bị khác (giữ lại phiên hiện tại). */
export async function signOutOtherDevices(): Promise<AccountActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập." };
  }

  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) {
    console.error("[account] Failed to sign out other devices:", error.code, error.message);
    return { status: "error", message: "Không thể đăng xuất các thiết bị khác. Vui lòng thử lại." };
  }

  return { status: "success", message: "Đã đăng xuất khỏi tất cả các thiết bị khác." };
}

/** Đăng xuất khỏi mọi thiết bị bao gồm cả thiết bị hiện tại. */
export async function signOutAllDevices() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "global" });
  revalidatePath("/", "layout");
  redirect("/login");
}

function stripObjectPathFromSections(
  sections: MassSection[],
  targetObjectPath: string,
): { sections: MassSection[]; changed: boolean } {
  let changed = false;
  const nextSections = sections.map((section) => {
    if (section.kind === "image") {
      const path = section.imageUrl ? extractBunnyObjectPathFromUrl(section.imageUrl) : null;
      if (path === targetObjectPath) {
        changed = true;
        return { ...section, imageUrl: undefined };
      }
      return section;
    }

    if (!Array.isArray(section.slides) || section.slides.length === 0) return section;

    let slideChanged = false;
    const nextSlides = section.slides.map((slide) => {
      const path = slide.backgroundImage?.url ? extractBunnyObjectPathFromUrl(slide.backgroundImage.url) : null;
      if (path === targetObjectPath) {
        slideChanged = true;
        changed = true;
        return { ...slide, backgroundImage: undefined };
      }
      return slide;
    });

    return slideChanged ? { ...section, slides: nextSlides } : section;
  });

  return { sections: nextSections, changed };
}

function findCoverImageUrl(sections: MassSection[]): string | null {
  for (const section of sections) {
    if (section.kind === "image" && section.imageCategory === "cover" && section.imageUrl?.trim()) {
      return section.imageUrl.trim();
    }
  }
  for (const section of sections) {
    if (section.kind === "image" && section.imageUrl?.trim()) {
      return section.imageUrl.trim();
    }
  }
  return null;
}

/**
 * Xóa một tệp tin thuộc sở hữu của người dùng trên kho lưu trữ,
 * đồng thời tự động gỡ liên kết (nếu tệp đang gắn vào Slide / Section / Bài hát) để không sinh đường dẫn hỏng.
 */
export async function deleteUploadedFile(objectPath: string): Promise<DeleteFileActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để xóa tệp." };
  }

  const trimmedPath = objectPath.trim();
  if (!isObjectPathOwnedByUser(trimmedPath, user.id)) {
    return { status: "error", message: "Bạn không có quyền xóa tệp này." };
  }

  const deleted = await deleteFromBunnyStorage(trimmedPath).catch(() => false);
  if (!deleted) {
    return { status: "error", message: "Không thể xóa tệp khỏi hệ thống lưu trữ. Vui lòng thử lại." };
  }

  let unlinkedCount = 0;

  if (trimmedPath.startsWith(`songs/pdfs/${user.id}/`)) {
    const { data: songRows } = await supabase
      .from("songs")
      .select("id, pdf_url")
      .eq("created_by", user.id)
      .not("pdf_url", "is", null);

    for (const row of (songRows ?? []) as Array<{ id: string; pdf_url: string | null }>) {
      const path = row.pdf_url ? extractBunnyObjectPathFromUrl(row.pdf_url) : null;
      if (path === trimmedPath) {
        const { error } = await supabase
          .from("songs")
          .update({ pdf_url: null })
          .eq("id", row.id)
          .eq("created_by", user.id);
        if (!error) unlinkedCount += 1;
      }
    }
  } else {
    const [slidesRes, sectionsRes] = await Promise.all([
      supabase.from("slides").select("id, sections").eq("created_by", user.id),
      supabase.from("saved_sections").select("id, section_data").eq("created_by", user.id),
    ]);

    for (const row of (slidesRes.data ?? []) as Array<{ id: string; sections: MassSection[] | null }>) {
      const sections = Array.isArray(row.sections) ? row.sections : [];
      const stripped = stripObjectPathFromSections(sections, trimmedPath);
      if (stripped.changed) {
        const { error } = await supabase
          .from("slides")
          .update({
            sections: stripped.sections,
            cover_image_url: findCoverImageUrl(stripped.sections),
          })
          .eq("id", row.id)
          .eq("created_by", user.id);
        if (!error) unlinkedCount += 1;
      }
    }

    for (const row of (sectionsRes.data ?? []) as Array<{ id: string; section_data: MassSection | null }>) {
      if (!row.section_data) continue;
      const stripped = stripObjectPathFromSections([row.section_data], trimmedPath);
      if (stripped.changed && stripped.sections[0]) {
        const { error } = await supabase
          .from("saved_sections")
          .update({ section_data: stripped.sections[0] })
          .eq("id", row.id)
          .eq("created_by", user.id);
        if (!error) unlinkedCount += 1;
      }
    }
  }

  revalidatePath("/", "layout");
  return { status: "deleted", objectPath: trimmedPath, unlinkedCount };
}

/** Dọn hàng loạt các tệp không còn liên kết (mồ côi) của người dùng — server tự kiểm chứng lại trước khi xóa. */
export async function cleanupOrphanedFiles(objectPaths: string[]): Promise<BulkCleanupActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để dọn tệp." };
  }

  const candidatePaths = [...new Set(objectPaths.map((p) => p.trim()))].filter((p) =>
    isObjectPathOwnedByUser(p, user.id),
  );
  if (candidatePaths.length === 0) {
    return { status: "cleaned", deletedPaths: [], skippedCount: 0 };
  }

  // Kiểm chứng server-side: gom toàn bộ objectPath đang thực sự được sử dụng
  const [slidesRes, sectionsRes, songsRes] = await Promise.all([
    supabase.from("slides").select("sections").eq("created_by", user.id),
    supabase.from("saved_sections").select("section_data").eq("created_by", user.id),
    supabase.from("songs").select("pdf_url").eq("created_by", user.id).not("pdf_url", "is", null),
  ]);

  const activePaths = new Set<string>();
  const registerUrl = (url?: string | null) => {
    if (!url) return;
    const p = extractBunnyObjectPathFromUrl(url);
    if (p) activePaths.add(p);
  };
  const walkSections = (sections: MassSection[]) => {
    for (const sec of sections) {
      if (sec.kind === "image") registerUrl(sec.imageUrl);
      else {
        for (const s of sec.slides ?? []) registerUrl(s.backgroundImage?.url);
      }
    }
  };

  for (const row of (slidesRes.data ?? []) as Array<{ sections: MassSection[] | null }>) {
    if (Array.isArray(row.sections)) walkSections(row.sections);
  }
  for (const row of (sectionsRes.data ?? []) as Array<{ section_data: MassSection | null }>) {
    if (row.section_data) walkSections([row.section_data]);
  }
  for (const row of (songsRes.data ?? []) as Array<{ pdf_url: string | null }>) {
    registerUrl(row.pdf_url);
  }

  const deletedPaths: string[] = [];
  let skippedCount = 0;

  for (const path of candidatePaths) {
    if (activePaths.has(path)) {
      skippedCount += 1;
      continue;
    }
    const ok = await deleteFromBunnyStorage(path).catch(() => false);
    if (ok) deletedPaths.push(path);
    else skippedCount += 1;
  }

  revalidatePath("/", "layout");
  return { status: "cleaned", deletedPaths, skippedCount };
}
