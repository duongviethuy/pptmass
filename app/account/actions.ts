"use server";

import { revalidatePath, updateTag } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { isObjectPathOwnedByUser } from "@/lib/account";
import { deleteFromR2Storage, extractR2ObjectPathFromUrl } from "@/lib/r2-storage";
import {
  deleteStoredObjectByProvider,
  lookupStorageObjectIdentities,
  markStorageObjectsDeletedInternal,
  type StorageObjectIdentity,
} from "@/lib/storage-quota";
import { getDefaultBucketForProvider } from "@/lib/storage/provider";
import { DATE_ISO_RE } from "@/lib/format";
import { extractLibraryImageIdFromUrl } from "@/lib/library-images";
import type { MassSection, SlideAspectRatio, SlidePadding } from "@/lib/pptmass-types";
import { collectImageUrlsFromSections, findCoverImageUrl } from "@/lib/section-media";
import { normalizeAspectRatio, normalizeSlidePadding } from "@/lib/slide-utils";
import { isMissingColumnError, isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_FAVORITE_COLOR,
  FAVORITE_COLOR_COOKIE_NAME,
  isValidFavoriteColor,
  normalizeFavoriteColor,
} from "@/lib/theme-colors";

type AccountActionResult =
  | { status: "success"; message: string }
  | { status: "error"; message: string };

type DeleteFileActionResult =
  | { status: "deleted"; objectPath: string; unlinkedCount: number }
  | { status: "error"; message: string };

type BulkCleanupActionResult =
  | { status: "cleaned"; deletedPaths: string[]; skippedCount: number }
  | { status: "error"; message: string };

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
    .refine((val) => val === "" || DATE_ISO_RE.test(val), { error: "Ngày sinh không hợp lệ." })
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
  avatarUrl: z
    .string()
    .trim()
    .max(1000, { error: "Đường dẫn ảnh đại diện quá dài." })
    .refine(
      (val) =>
        val === "" ||
        /^https?:\/\/\S+$/i.test(val) ||
        /^\/api\/images\/avatar\/[0-9a-f-]{36}(?:\?v=\d+)?$/i.test(val),
      {
        error: "Đường dẫn ảnh đại diện không hợp lệ.",
      },
    )
    .optional(),
  favoriteColor: z
    .string()
    .trim()
    .refine((val) => val === "" || isValidFavoriteColor(val), {
      error: "Màu yêu thích không hợp lệ.",
    })
    .optional(),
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

/** Cập nhật toàn bộ hồ sơ cá nhân (bao gồm ảnh đại diện & màu yêu thích) vào bảng `public.profiles` và đồng bộ với Auth. */
export async function updateAccountProfile(input: {
  displayName: string;
  saintName?: string;
  dateOfBirth?: string;
  phone?: string;
  parishName?: string;
  dioceseName?: string;
  ministryRole?: string;
  avatarUrl?: string;
  favoriteColor?: string;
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

  const nextAvatarUrl = parsed.data.avatarUrl || null;
  const nextFavoriteColor = normalizeFavoriteColor(parsed.data.favoriteColor || DEFAULT_FAVORITE_COLOR);

  const profilePayload = {
    display_name: parsed.data.displayName,
    saint_name: parsed.data.saintName || null,
    date_of_birth: parsed.data.dateOfBirth || null,
    phone: parsed.data.phone || null,
    parish_name: parsed.data.parishName || null,
    diocese_name: parsed.data.dioceseName || null,
    ministry_role: parsed.data.ministryRole || null,
    avatar_url: nextAvatarUrl,
    favorite_color: nextFavoriteColor,
    bio: parsed.data.bio || null,
  };

  // Kiểm tra hồ sơ đã tồn tại trong `public.profiles` chưa (không bao giờ truyền `role`/`is_active` từ client)
  const { data: existing, error: checkError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (checkError) {
    if (isMissingTableError(checkError)) {
      return {
        status: "error",
        message: "Hệ thống lưu trữ hồ sơ đang tạm gián đoạn. Vui lòng thử lại sau hoặc liên hệ quản trị viên.",
      };
    }
    console.error("[account] Failed to check profile row:", checkError.code, checkError.message);
    return { status: "error", message: "Không thể cập nhật hồ sơ. Vui lòng thử lại." };
  }

  const previousAvatarUrl =
    (existing as { avatar_url?: string | null } | null)?.avatar_url ??
    (typeof user.user_metadata?.avatar_url === "string" ? user.user_metadata.avatar_url : null);

  let { error: saveError } = existing
    ? await supabase.from("profiles").update(profilePayload).eq("id", user.id)
    : await supabase.from("profiles").insert({
        id: user.id,
        email: user.email ?? "",
        ...profilePayload,
      });

  // Dự phòng an toàn nếu cột `favorite_color` chưa kịp tạo trên DB (vẫn lưu các trường còn lại và lưu màu vào Auth metadata)
  if (saveError && isMissingColumnError(saveError)) {
    const { favorite_color: _omitColor, ...legacyPayload } = profilePayload;
    void _omitColor;
    const retry = existing
      ? await supabase.from("profiles").update(legacyPayload).eq("id", user.id)
      : await supabase.from("profiles").insert({
          id: user.id,
          email: user.email ?? "",
          ...legacyPayload,
        });
    saveError = retry.error;
  }

  if (saveError) {
    console.error("[account] Failed to save profile row:", saveError.code, saveError.message);
    return { status: "error", message: "Không thể lưu hồ sơ cá nhân. Vui lòng thử lại." };
  }

  // Nếu người dùng gỡ ảnh đại diện hoặc chuyển từ đường dẫn cũ sang `avatar/{userId}.jpg`,
  // xóa tệp cũ trên Cloudflare R2 (không xóa nếu cùng một objectPath `avatar/{userId}.jpg` vì PUT đã ghi đè trực tiếp).
  if (previousAvatarUrl && previousAvatarUrl !== nextAvatarUrl) {
    const oldObjectPath = extractR2ObjectPathFromUrl(previousAvatarUrl);
    const newObjectPath = nextAvatarUrl ? extractR2ObjectPathFromUrl(nextAvatarUrl) : null;
    if (
      oldObjectPath &&
      oldObjectPath !== newObjectPath &&
      isObjectPathOwnedByUser(oldObjectPath, user.id)
    ) {
      const deletedOld = await deleteFromR2Storage(oldObjectPath).catch(() => false);
      if (deletedOld) {
        await markStorageObjectsDeletedInternal({
          ownerId: user.id,
          identities: [{ provider: "r2", bucket: getDefaultBucketForProvider("r2"), objectPath: oldObjectPath }],
        });
      }
    }
  }

  // Đồng bộ tên hiển thị, ảnh đại diện và màu yêu thích lên Auth metadata để thanh tiêu đề & JWT luôn khớp ngay lập tức
  await supabase.auth.updateUser({
    data: {
      display_name: parsed.data.displayName,
      full_name: parsed.data.displayName,
      avatar_url: nextAvatarUrl,
      favorite_color: nextFavoriteColor,
    },
  });

  // Lưu cookie màu yêu thích theo userId để SSR & trình duyệt nhận màu mới ngay lập tức không bị trễ cache
  const cookieStore = await cookies();
  cookieStore.set(FAVORITE_COLOR_COOKIE_NAME, `${user.id}:${nextFavoriteColor}`, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  updateTag("current-user");
  revalidatePath("/", "layout");
  return { status: "success", message: "Đã lưu thông tin hồ sơ cá nhân." };
}

/** Cập nhật cài đặt trình chiếu đồng bộ cho tài khoản (tỉ lệ màn hình & vùng đệm khung chiếu). */
export async function updateAccountPresentationSettings(input: {
  aspectRatio: SlideAspectRatio;
  slidePadding: SlidePadding;
}): Promise<AccountActionResult> {
  const aspectRatio: SlideAspectRatio = normalizeAspectRatio(input.aspectRatio);
  const slidePadding = normalizeSlidePadding(input.slidePadding);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để lưu cài đặt trình chiếu." };
  }

  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  const payload = {
    default_aspect_ratio: aspectRatio,
    default_slide_padding: slidePadding,
  };

  if (existing) {
    const { error } = await supabase.from("profiles").update(payload).eq("id", user.id);
    if (error && !isMissingColumnError(error)) {
      console.error("[account] Failed to save presentation settings:", error.code, error.message);
      return { status: "error", message: "Không thể lưu cài đặt trình chiếu. Vui lòng thử lại." };
    }
  }

  await supabase.auth.updateUser({
    data: {
      default_aspect_ratio: aspectRatio,
      default_slide_padding: slidePadding,
    },
  });

  updateTag("current-user");
  revalidatePath("/", "layout");
  return {
    status: "success",
    message: `Đã lưu cài đặt trình chiếu (${aspectRatio}). Mọi bài trình chiếu và mẫu đã lưu sẽ tự động áp dụng theo cài đặt mới.`,
  };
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
  targetLibraryImageId?: string | null,
): { sections: MassSection[]; changed: boolean } {
  const matchesTargetUrl = (url?: string | null): boolean => {
    if (!url) return false;
    const path = extractR2ObjectPathFromUrl(url);
    if (path && path === targetObjectPath) return true;
    if (targetLibraryImageId) {
      const libId = extractLibraryImageIdFromUrl(url);
      if (libId === targetLibraryImageId) return true;
    }
    return false;
  };

  let changed = false;
  const nextSections = sections.map((section) => {
    if (section.kind === "image") {
      if (matchesTargetUrl(section.imageUrl)) {
        changed = true;
        return { ...section, imageUrl: undefined };
      }
      return section;
    }

    if (!Array.isArray(section.slides) || section.slides.length === 0) return section;

    let slideChanged = false;
    const nextSlides = section.slides.map((slide) => {
      let nextSlide = slide;
      if (matchesTargetUrl(slide.backgroundImage?.url)) {
        slideChanged = true;
        changed = true;
        nextSlide = { ...nextSlide, backgroundImage: undefined };
      }
      if (Array.isArray(nextSlide.images) && nextSlide.images.some((img) => matchesTargetUrl(img.url))) {
        slideChanged = true;
        changed = true;
        const kept = nextSlide.images.filter((img) => !matchesTargetUrl(img.url));
        nextSlide = { ...nextSlide, images: kept.length > 0 ? kept : undefined };
      }
      return nextSlide;
    });

    return slideChanged ? { ...section, slides: nextSlides } : section;
  });

  return { sections: nextSections, changed };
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

  // Tra cứu tất cả identity khớp `(owner_id, object_path)` để fail-closed nếu lỗi hoặc mơ hồ provider/bucket
  const [{ data: libRow, error: libErr }, ledgerLookup] = await Promise.all([
    supabase
      .from("library_images")
      .select("id, storage_provider")
      .eq("owner_id", user.id)
      .eq("object_path", trimmedPath)
      .maybeSingle(),
    lookupStorageObjectIdentities(supabase, user.id, trimmedPath),
  ]);

  if (libErr || !ledgerLookup.ok) {
    return { status: "error", message: "Không thể xác minh vị trí lưu trữ của tệp lúc này. Đã dừng xóa để bảo vệ dữ liệu." };
  }
  if (ledgerLookup.matches.length > 1) {
    return { status: "error", message: "Tệp đang trùng đường dẫn ở nhiều kho lưu trữ khác nhau. Vui lòng đối soát trước khi xóa." };
  }

  const libraryImageId = (libRow as { id?: string } | null)?.id ?? null;
  const matched = ledgerLookup.matches[0];
  const provider =
    matched?.provider ??
    ((libRow as { storage_provider?: string } | null)?.storage_provider === "supabase" ? "supabase" : "r2");
  const bucket = matched?.bucket ?? getDefaultBucketForProvider(provider);

  const deleted = await deleteStoredObjectByProvider(supabase, {
    provider,
    bucket,
    objectPath: trimmedPath,
  });
  if (!deleted) {
    return { status: "error", message: "Không thể xóa tệp khỏi hệ thống lưu trữ. Vui lòng thử lại." };
  }

  // Xóa đồng bộ bản ghi trong `library_images` nếu tệp nằm trong Kho ảnh
  if (libraryImageId) {
    await supabase.from("library_images").delete().eq("id", libraryImageId).eq("owner_id", user.id);
  }
  await markStorageObjectsDeletedInternal({
    ownerId: user.id,
    identities: [{ provider, bucket, objectPath: trimmedPath }],
  });

  let unlinkedCount = 0;

  if (trimmedPath.startsWith(`users/${user.id}/songs/`) || trimmedPath.startsWith(`songs/pdfs/${user.id}/`)) {
    const { data: songRows } = await supabase
      .from("songs")
      .select("id, pdf_url")
      .eq("created_by", user.id)
      .not("pdf_url", "is", null);

    for (const row of (songRows ?? []) as Array<{ id: string; pdf_url: string | null }>) {
      const path = row.pdf_url ? extractR2ObjectPathFromUrl(row.pdf_url) : null;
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
    const [slidesRes, sectionsRes, profileRes] = await Promise.all([
      supabase.from("slides").select("id, sections").eq("created_by", user.id),
      supabase.from("saved_sections").select("id, section_data").eq("created_by", user.id),
      supabase.from("profiles").select("avatar_url").eq("id", user.id).maybeSingle(),
    ]);

    const currentAvatarUrl = (profileRes.data as { avatar_url?: string | null } | null)?.avatar_url ?? null;
    const isAvatarFile =
      trimmedPath.startsWith(`users/${user.id}/avatar`) ||
      trimmedPath === `avatar/${user.id}.jpg` ||
      Boolean(currentAvatarUrl && extractR2ObjectPathFromUrl(currentAvatarUrl) === trimmedPath);

    if (isAvatarFile) {
      const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", user.id);
      await supabase.auth.updateUser({ data: { avatar_url: null } });
      if (!error) unlinkedCount += 1;
    }

    for (const row of (slidesRes.data ?? []) as Array<{ id: string; sections: MassSection[] | null }>) {
      const sections = Array.isArray(row.sections) ? row.sections : [];
      const stripped = stripObjectPathFromSections(sections, trimmedPath, libraryImageId);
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
      const stripped = stripObjectPathFromSections([row.section_data], trimmedPath, libraryImageId);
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

  updateTag("current-user");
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

  // Kiểm chứng server-side FAIL-CLOSED: nếu BẤT KỲ truy vấn tham chiếu nào lỗi, DỪNG ngay, không xóa tệp nào
  const [slidesRes, sectionsRes, songsRes, profileRes, libraryRes] = await Promise.all([
    supabase.from("slides").select("sections").eq("created_by", user.id),
    supabase.from("saved_sections").select("section_data").eq("created_by", user.id),
    supabase.from("songs").select("pdf_url").eq("created_by", user.id).not("pdf_url", "is", null),
    supabase.from("profiles").select("avatar_url").eq("id", user.id).maybeSingle(),
    supabase.from("library_images").select("id, object_path").eq("owner_id", user.id),
  ]);

  if (slidesRes.error || sectionsRes.error || songsRes.error || profileRes.error || libraryRes.error) {
    return {
      status: "error",
      message: "Không thể xác minh đầy đủ các liên kết tệp lúc này nên hệ thống đã dừng dọn dẹp để bảo vệ dữ liệu.",
    };
  }

  const activePaths = new Set<string>();
  if (!libraryRes.error && Array.isArray(libraryRes.data)) {
    for (const row of libraryRes.data as Array<{ object_path?: string | null }>) {
      if (row.object_path) activePaths.add(row.object_path);
    }
  }
  const registerUrl = (url?: string | null) => {
    if (!url) return;
    const p = extractR2ObjectPathFromUrl(url);
    if (p) activePaths.add(p);
    if (url.includes(`/api/images/avatar/${user.id}`)) {
      activePaths.add(`users/${user.id}/avatar.jpg`);
      activePaths.add(`users/${user.id}/avatar.png`);
      activePaths.add(`users/${user.id}/avatar.webp`);
    }
  };
  registerUrl((profileRes.data as { avatar_url?: string | null } | null)?.avatar_url);
  registerUrl(typeof user.user_metadata?.avatar_url === "string" ? user.user_metadata.avatar_url : null);
  const registerSections = (sections: MassSection[]) => {
    for (const url of collectImageUrlsFromSections(sections)) registerUrl(url);
  };

  for (const row of (slidesRes.data ?? []) as Array<{ sections: MassSection[] | null }>) {
    if (Array.isArray(row.sections)) registerSections(row.sections);
  }
  for (const row of (sectionsRes.data ?? []) as Array<{ section_data: MassSection | null }>) {
    if (row.section_data) registerSections([row.section_data]);
  }
  for (const row of (songsRes.data ?? []) as Array<{ pdf_url: string | null }>) {
    registerUrl(row.pdf_url);
  }

  const deletedPaths: string[] = [];
  const deletedIdentities: StorageObjectIdentity[] = [];
  let skippedCount = 0;

  const { data: ledgerRows, error: ledgerErr } = await supabase
    .from("storage_objects")
    .select("object_path, storage_provider, bucket")
    .eq("owner_id", user.id)
    .neq("lifecycle_status", "deleted")
    .in("object_path", candidatePaths);

  // Fail-closed: nếu truy vấn sổ cái lỗi, dừng toàn bộ dọn dẹp!
  if (ledgerErr) {
    return {
      status: "error",
      message: "Không thể đọc sổ cái lưu trữ nên hệ thống đã dừng dọn dẹp để bảo vệ dữ liệu.",
    };
  }

  const ledgerByPath = new Map<string, Array<{ storage_provider: string; bucket: string }>>();
  for (const r of (ledgerRows ?? []) as Array<{ object_path: string; storage_provider: string; bucket: string }>) {
    const list = ledgerByPath.get(r.object_path) ?? [];
    list.push(r);
    ledgerByPath.set(r.object_path, list);
  }

  for (const path of candidatePaths) {
    if (activePaths.has(path)) {
      skippedCount += 1;
      continue;
    }
    const matches = ledgerByPath.get(path) ?? [];
    // Bỏ qua an toàn nếu mơ hồ (trùng path ở nhiều provider/bucket)
    if (matches.length > 1) {
      skippedCount += 1;
      continue;
    }
    const provider = matches[0]?.storage_provider === "supabase" ? "supabase" : "r2";
    const bucket = matches[0]?.bucket?.trim() || getDefaultBucketForProvider(provider);
    const ok = await deleteStoredObjectByProvider(supabase, {
      provider,
      bucket,
      objectPath: path,
    });
    if (ok) {
      deletedPaths.push(path);
      deletedIdentities.push({ provider, bucket, objectPath: path });
    } else {
      skippedCount += 1;
    }
  }

  if (deletedIdentities.length > 0) {
    await markStorageObjectsDeletedInternal({
      ownerId: user.id,
      identities: deletedIdentities,
    });
  }

  revalidatePath("/", "layout");
  return { status: "cleaned", deletedPaths, skippedCount };
}
