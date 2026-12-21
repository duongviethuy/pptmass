"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import {
  buildDatedImageFileName,
  deleteDirectoryFromR2Storage,
  deleteFromR2Storage,
  downloadFromR2Storage,
  extractR2ObjectPathFromUrl,
  isR2StorageConfigured,
  uploadToR2Storage,
} from "@/lib/r2-storage";
import { DATE_ISO_RE, formatDateTimeVi, isValidUuid } from "@/lib/format";
import { extractLibraryImageIdFromUrl } from "@/lib/library-images";
import { normalizeCustomTheme, normalizeSectionForStorage } from "@/lib/payload-normalizer";
import type { Mass, MassSection, MassThemeId, SavedSlideSummary, SlideAspectRatio, Song } from "@/lib/pptmass-types";
import { collectImageUrlsFromSections, findCoverImageUrl, replaceImageUrlsInSections } from "@/lib/section-media";
import {
  DEFAULT_CUSTOM_THEME,
  countCountedSlides,
  isDefaultSlidePadding,
  normalizeSlidePadding,
  unifyLegacySections,
} from "@/lib/slide-utils";
import {
  mapSlideRowToMass,
  mapSlideRowToSummary,
  type SlideFullRow,
  type SlideSummaryRow,
} from "@/lib/slides";
import {
  isForbiddenRlsError,
  isMissingColumnError,
  isMissingTableError,
  isSchemaMismatchError,
} from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

type SlideActionResult =
  | {
      status: "success";
      slide: Mass;
      summary: SavedSlideSummary;
      updatedAtLabel: string;
      cleanedImagesCount: number;
    }
  | {
      status: "renamed";
      summary: SavedSlideSummary;
      updatedAtLabel: string;
    }
  | { status: "deleted"; id: string; cleanedImagesCount: number }
  | { status: "table_missing"; message: string }
  | { status: "error"; message: string };

const titleSchema = z
  .string()
  .trim()
  .min(1, { error: "Vui lòng nhập tên bài trình chiếu trước khi lưu." })
  .max(180, { error: "Tên bài trình chiếu tối đa 180 ký tự." });

const VALID_RATIOS = new Set<SlideAspectRatio>(["16:9", "4:3"]);
const VALID_THEMES = new Set<MassThemeId>(["pure-white", "warm-light", "lenten-violet", "feast-red", "custom"]);

function hasUnresolvedBlobUrl(sections: MassSection[]): boolean {
  return collectImageUrlsFromSections(sections).some((url) => url.startsWith("blob:"));
}

function computeSlideCount(
  sections: MassSection[],
  options?: {
    songs?: Map<string, Song>;
    aspectRatio?: SlideAspectRatio;
    slidePadding?: Mass["slidePadding"];
  },
): number {
  return countCountedSlides(sections, options);
}

/**
 * Trích xuất toàn bộ `object_path` ảnh R2 từ các section (hỗ trợ cả URL R2 cũ lẫn URL proxy `/api/images/[id]`).
 * Nếu truyền `ownedPrefixes`, chỉ giữ lại các đường dẫn bắt đầu bằng một trong các tiền tố đó.
 */
async function resolveObjectPathsFromSections(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  sections: MassSection[],
  ownedPrefixes?: string[],
): Promise<Set<string>> {
  const paths = new Set<string>();
  const libraryIds = new Set<string>();

  for (const url of collectImageUrlsFromSections(sections)) {
    const directPath = extractR2ObjectPathFromUrl(url);
    if (directPath) {
      paths.add(directPath);
      continue;
    }
    const libId = extractLibraryImageIdFromUrl(url);
    if (libId) libraryIds.add(libId);
  }

  if (libraryIds.size > 0) {
    const { data, error } = await supabase
      .from("library_images")
      .select("object_path")
      .eq("owner_id", userId)
      .in("id", [...libraryIds]);
    if (!error && Array.isArray(data)) {
      for (const row of data as Array<{ object_path?: string | null }>) {
        if (row.object_path) paths.add(row.object_path);
      }
    }
  }

  if (!ownedPrefixes || ownedPrefixes.length === 0) return paths;
  const filtered = new Set<string>();
  for (const p of paths) {
    if (ownedPrefixes.some((prefix) => p.startsWith(prefix))) {
      filtered.add(p);
    }
  }
  return filtered;
}

/** Xóa bản ghi `library_images` đồng bộ với các ảnh/thư mục đã bị xóa trên kho lưu trữ R2. */
async function deleteLibraryImageRecords(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  deletedPaths: string[],
  deletedDirectoryPrefix?: string,
): Promise<void> {
  if (deletedPaths.length > 0) {
    const { error } = await supabase
      .from("library_images")
      .delete()
      .eq("owner_id", userId)
      .in("object_path", deletedPaths);
    if (error && !isMissingTableError(error)) {
      console.error("[slides] Failed to delete library_images rows by path:", error.code, error.message);
    }
  }

  if (deletedDirectoryPrefix) {
    const normalizedPrefix = deletedDirectoryPrefix.replace(/\/+$/, "");
    const { error } = await supabase
      .from("library_images")
      .delete()
      .eq("owner_id", userId)
      .like("object_path", `${normalizedPrefix}/%`);
    if (error && !isMissingTableError(error)) {
      console.error("[slides] Failed to delete library_images rows by directory:", error.code, error.message);
    }
  }
}

/** Thu thập tất cả objectPath đang được tham chiếu ở các slide khác (`id !== excludeSlideId`) và các section cá nhân của user. */
async function collectPathsReferencedElsewhere(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  excludeSlideId: string,
): Promise<Set<string>> {
  const [otherSlidesRes, savedSectionsRes] = await Promise.all([
    supabase.from("slides").select("sections").eq("created_by", userId).neq("id", excludeSlideId),
    supabase.from("saved_sections").select("section_data").eq("created_by", userId),
  ]);

  const allOtherSections: MassSection[] = [];
  for (const row of (otherSlidesRes.data ?? []) as Array<{ sections: MassSection[] | null }>) {
    if (Array.isArray(row.sections)) allOtherSections.push(...row.sections);
  }
  for (const row of (savedSectionsRes.data ?? []) as Array<{ section_data: MassSection | null }>) {
    if (row.section_data) allOtherSections.push(row.section_data);
  }

  return resolveObjectPathsFromSections(supabase, userId, allOtherSections);
}

/**
 * Lưu (tạo mới hoặc cập nhật) một bài trình chiếu Thánh lễ vào bảng `public.slides` trên Supabase.
 * Tự động chuẩn hóa dữ liệu `sections` gọn tối đa và dọn các ảnh cũ trên Cloudflare R2
 * (`{userId}/{slideId}/...`) nếu ảnh đó không còn được dùng trong bài slide nữa.
 */
export async function saveMassSlide(input: {
  id: string;
  isExisting?: boolean;
  mass: Mass;
}): Promise<SlideActionResult> {
  if (!isValidUuid(input.id)) {
    return { status: "error", message: "Mã bài trình chiếu không hợp lệ." };
  }

  const parsedTitle = titleSchema.safeParse(input.mass?.title ?? "");
  if (!parsedTitle.success) {
    return { status: "error", message: parsedTitle.error.issues[0]?.message ?? "Tên bài trình chiếu chưa hợp lệ." };
  }

  if (!Array.isArray(input.mass?.sections) || input.mass.sections.length === 0) {
    return { status: "error", message: "Bài trình chiếu cần có ít nhất 1 mục." };
  }

  if (hasUnresolvedBlobUrl(input.mass.sections)) {
    return {
      status: "error",
      message: "Vẫn còn hình ảnh chưa được lưu. Vui lòng thử lưu lại.",
    };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để lưu bài trình chiếu." };
  }

  const normalizedSections = unifyLegacySections(input.mass.sections, undefined, input.mass.aspectRatio).map((section) =>
    normalizeSectionForStorage(section),
  );
  const aspectRatio: SlideAspectRatio = VALID_RATIOS.has(input.mass.aspectRatio) ? input.mass.aspectRatio : "16:9";
  const themeId: MassThemeId = VALID_THEMES.has(input.mass.themeId) ? input.mass.themeId : "pure-white";
  const customPadding =
    input.mass.slidePadding && !isDefaultSlidePadding(input.mass.slidePadding)
      ? normalizeSlidePadding(input.mass.slidePadding)
      : undefined;
  const baseCustomTheme =
    themeId === "custom"
      ? normalizeCustomTheme(input.mass.customTheme)
      : customPadding
        ? normalizeCustomTheme(input.mass.customTheme ?? DEFAULT_CUSTOM_THEME)
        : null;
  const customTheme = baseCustomTheme
    ? {
        ...baseCustomTheme,
        ...(customPadding ? { slidePadding: customPadding } : {}),
      }
    : null;
  const rawDate = (input.mass.celebrationDate ?? "").trim();
  const celebrationDate = DATE_ISO_RE.test(rawDate) ? rawDate : null;

  const sectionCount = normalizedSections.length;
  const slideCount = computeSlideCount(normalizedSections, {
    aspectRatio: input.mass.aspectRatio,
    slidePadding: input.mass.slidePadding,
  });
  const coverImageUrl = findCoverImageUrl(normalizedSections);

  const supabase = await createClient();
  // Cấu trúc chuẩn trên Cloudflare R2: `users/{userId}/slides/{slideId}/`
  const ownerSlidePrefixes = [`users/${user.id}/slides/${input.id}/`];

  // Nếu đang cập nhật bài slide đã tồn tại -> đọc danh sách sections cũ để dọn ảnh thừa trên Cloudflare R2 sau khi lưu
  let previousSections: MassSection[] = [];
  let actuallyExists = false;
  if (input.isExisting) {
    const { data: existingRow, error: fetchError } = await supabase
      .from("slides")
      .select("sections")
      .eq("id", input.id)
      .eq("created_by", user.id)
      .maybeSingle();

    if (fetchError) {
      if (isMissingTableError(fetchError)) {
        return {
          status: "table_missing",
          message: "Hệ thống lưu trữ bài trình chiếu đang tạm gián đoạn. Vui lòng thử lại sau hoặc liên hệ quản trị viên.",
        };
      }
      console.error("[slides] Failed to load existing slide before update:", fetchError.code, fetchError.message);
      return { status: "error", message: "Không thể kiểm tra bài trình chiếu cũ. Vui lòng thử lại." };
    }

    if (existingRow) {
      actuallyExists = true;
      if (Array.isArray(existingRow.sections)) {
        previousSections = existingRow.sections as MassSection[];
      }
    }
  }

  const slidePadding = normalizeSlidePadding(input.mass.slidePadding);
  const dbPayload = {
    title: parsedTitle.data,
    celebration_date: celebrationDate,
    aspect_ratio: aspectRatio,
    slide_padding: slidePadding,
    theme_id: themeId,
    custom_theme: customTheme,
    sections: normalizedSections,
    section_count: sectionCount,
    slide_count: slideCount,
    cover_image_url: coverImageUrl,
  };

  const runSaveQuery = (payload: Record<string, unknown>) =>
    actuallyExists
      ? supabase
          .from("slides")
          .update(payload)
          .eq("id", input.id)
          .eq("created_by", user.id)
          .select("*")
          .single()
      : supabase
          .from("slides")
          .insert({
            id: input.id,
            ...payload,
            created_by: user.id,
          })
          .select("*")
          .single();

  let { data, error } = await runSaveQuery(dbPayload);

  // Dự phòng an toàn nếu cột `slide_padding` chưa được thêm trên Supabase (dữ liệu vùng đệm vẫn được giữ trong `custom_theme`)
  if (error && isMissingColumnError(error)) {
    const { slide_padding: _omitPadding, ...legacyPayload } = dbPayload;
    void _omitPadding;
    const retry = await runSaveQuery(legacyPayload);
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    if (isMissingTableError(error)) {
      return {
        status: "table_missing",
        message: "Hệ thống lưu trữ bài trình chiếu đang tạm gián đoạn. Vui lòng thử lại sau hoặc liên hệ quản trị viên.",
      };
    }
    if (isSchemaMismatchError(error)) {
      console.error("[slides] Schema mismatch when saving slide:", error.code, error.message);
      return {
        status: "error",
        message: "Hệ thống lưu trữ bài trình chiếu đang được cập nhật. Vui lòng thử lại sau hoặc liên hệ quản trị viên.",
      };
    }
    if (isForbiddenRlsError(error)) {
      return { status: "error", message: "Bạn không có quyền lưu bài trình chiếu này." };
    }
    console.error("[slides] Failed to save slide:", error.code, error.message);
    return { status: "error", message: "Không thể lưu bài trình chiếu. Vui lòng thử lại." };
  }

  // Dọn ảnh rác trên Cloudflare R2 và đồng bộ xóa bản ghi `library_images`
  // (chỉ xóa ảnh thuộc đúng `users/{userId}/slides/{slideId}/` đã bị gỡ khỏi bài slide và KHÔNG được tái sử dụng ở slide/section khác)
  let cleanedImagesCount = 0;
  if (previousSections.length > 0) {
    const [oldPaths, newPaths] = await Promise.all([
      resolveObjectPathsFromSections(supabase, user.id, previousSections, ownerSlidePrefixes),
      resolveObjectPathsFromSections(supabase, user.id, normalizedSections, ownerSlidePrefixes),
    ]);
    const candidateRemovals = [...oldPaths].filter((p) => !newPaths.has(p));
    if (candidateRemovals.length > 0) {
      const usedElsewhere = await collectPathsReferencedElsewhere(supabase, user.id, input.id);
      const deletedPaths: string[] = [];
      for (const oldPath of candidateRemovals) {
        if (usedElsewhere.has(oldPath)) continue;
        const deleted = await deleteFromR2Storage(oldPath).catch(() => false);
        if (deleted) {
          cleanedImagesCount += 1;
          deletedPaths.push(oldPath);
        }
      }
      if (deletedPaths.length > 0) {
        await deleteLibraryImageRecords(supabase, user.id, deletedPaths);
      }
    }
  }

  revalidatePath("/", "layout");
  const savedRow = data as SlideFullRow;
  const displayNames = new Map([[user.id, user.name]]);
  const slide = mapSlideRowToMass(savedRow, displayNames);
  const summary = mapSlideRowToSummary(savedRow, displayNames);

  return {
    status: "success",
    slide,
    summary,
    updatedAtLabel: formatDateTimeVi(summary.updatedAt),
    cleanedImagesCount,
  };
}

/** Xóa một bài trình chiếu đã lưu của người dùng và BẮT BUỘC xóa toàn bộ hình ảnh & thư mục slide đó trên Cloudflare R2. */
export async function deleteMassSlide(slideId: string): Promise<SlideActionResult> {
  if (!isValidUuid(slideId)) {
    return { status: "error", message: "Mã bài trình chiếu không hợp lệ." };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để xóa bài trình chiếu." };
  }

  const supabase = await createClient();
  const { data: existingRow, error: fetchError } = await supabase
    .from("slides")
    .select("sections")
    .eq("id", slideId)
    .eq("created_by", user.id)
    .maybeSingle();

  if (fetchError) {
    if (isMissingTableError(fetchError)) {
      return {
        status: "table_missing",
        message: "Hệ thống lưu trữ bài trình chiếu đang tạm gián đoạn. Vui lòng thử lại sau.",
      };
    }
    console.error("[slides] Failed to inspect slide before delete:", fetchError.code, fetchError.message);
    return { status: "error", message: "Không thể xóa bài trình chiếu. Vui lòng thử lại." };
  }

  // Bước 1: Xóa các hình ảnh của slide này trên Cloudflare R2 và đồng bộ xóa bản ghi `library_images` TRƯỚC khi xóa bản ghi slide
  // (bảo vệ an toàn: giữ lại những ảnh đang được dùng chung ở các slide/section khác)
  const mainSlideDir = `users/${user.id}/slides/${slideId}`;
  const sections = existingRow && Array.isArray(existingRow.sections) ? (existingRow.sections as MassSection[]) : [];
  const r2Paths = await resolveObjectPathsFromSections(supabase, user.id, sections, [`${mainSlideDir}/`]);

  let cleanedImagesCount = 0;
  if (isR2StorageConfigured()) {
    const usedElsewhere = await collectPathsReferencedElsewhere(supabase, user.id, slideId);
    const hasSharedInMainDir = [...usedElsewhere].some((p) => p.startsWith(`${mainSlideDir}/`));

    const deletedPaths: string[] = [];
    const failedDeletes: string[] = [];
    for (const objectPath of r2Paths) {
      if (usedElsewhere.has(objectPath)) continue;
      const ok = await deleteFromR2Storage(objectPath).catch(() => false);
      if (ok) {
        cleanedImagesCount += 1;
        deletedPaths.push(objectPath);
      } else {
        failedDeletes.push(objectPath);
      }
    }

    // Chỉ xóa cả thư mục chứa ảnh của slide trên Cloudflare R2 nếu không còn ảnh nào đang được dùng chung ở slide/section khác
    const mainDirDeleted = hasSharedInMainDir
      ? true
      : await deleteDirectoryFromR2Storage(mainSlideDir).catch(() => false);

    if (failedDeletes.length > 0 && !mainDirDeleted) {
      console.error("[slides] Failed to delete R2 images before slide removal:", failedDeletes);
      return {
        status: "error",
        message: "Không thể xóa hình ảnh đính kèm nên bài trình chiếu chưa bị xóa. Vui lòng thử lại.",
      };
    }

    // Đồng bộ xóa bản ghi trong `library_images` (Kho ảnh) để không còn thẻ ảnh rỗng sau khi tệp gốc đã bị xóa
    await deleteLibraryImageRecords(
      supabase,
      user.id,
      deletedPaths,
      !hasSharedInMainDir && mainDirDeleted ? mainSlideDir : undefined,
    );
  } else {
    // Ngay cả khi không cấu hình R2, dọn sạch bản ghi `library_images` mồ côi của slide nếu không còn dùng ở nơi khác
    const usedElsewhere = await collectPathsReferencedElsewhere(supabase, user.id, slideId);
    const hasSharedInMainDir = [...usedElsewhere].some((p) => p.startsWith(`${mainSlideDir}/`));
    const removable = [...r2Paths].filter((p) => !usedElsewhere.has(p));
    await deleteLibraryImageRecords(supabase, user.id, removable, !hasSharedInMainDir ? mainSlideDir : undefined);
  }

  // Bước 2: Xóa bản ghi bài trình chiếu trên Supabase
  const { error: deleteError } = await supabase
    .from("slides")
    .delete()
    .eq("id", slideId)
    .eq("created_by", user.id);

  if (deleteError) {
    console.error("[slides] Failed to delete slide:", deleteError.code, deleteError.message);
    return { status: "error", message: "Không thể xóa bài trình chiếu. Vui lòng thử lại." };
  }

  revalidatePath("/", "layout");
  return { status: "deleted", id: slideId, cleanedImagesCount };
}

/** Đổi tên nhanh một bài trình chiếu ngay tại trang Quản lý Slide mà không cần mở trình soạn thảo. */
export async function renameMassSlide(input: { id: string; title: string }): Promise<SlideActionResult> {
  if (!isValidUuid(input.id)) {
    return { status: "error", message: "Mã bài trình chiếu không hợp lệ." };
  }

  const parsedTitle = titleSchema.safeParse(input.title ?? "");
  if (!parsedTitle.success) {
    return { status: "error", message: parsedTitle.error.issues[0]?.message ?? "Tên bài trình chiếu chưa hợp lệ." };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để đổi tên bài trình chiếu." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("slides")
    .update({ title: parsedTitle.data })
    .eq("id", input.id)
    .eq("created_by", user.id)
    .select(
      "id, title, celebration_date, aspect_ratio, slide_padding, theme_id, section_count, slide_count, cover_image_url, created_by, created_at, updated_at",
    )
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      return { status: "table_missing", message: "Hệ thống lưu trữ bài trình chiếu đang tạm gián đoạn. Vui lòng thử lại sau." };
    }
    console.error("[slides] Failed to rename slide:", error.code, error.message);
    return { status: "error", message: "Không thể đổi tên bài trình chiếu. Vui lòng thử lại." };
  }

  revalidatePath("/", "layout");
  const summaryRow = data as SlideSummaryRow;
  const summary = mapSlideRowToSummary(summaryRow, new Map([[user.id, user.name]]));
  return {
    status: "renamed",
    summary,
    updatedAtLabel: formatDateTimeVi(summary.updatedAt),
  };
}

function buildDuplicateSlideTitle(originalTitle: string): string {
  const base = originalTitle.trim() || "Thánh lễ";
  const suffix = " (Bản sao)";
  const maxBaseLen = 180 - suffix.length;
  return `${base.slice(0, maxBaseLen)}${suffix}`;
}

/**
 * Nhân đôi một bài trình chiếu đã lưu thành bản sao hoàn toàn độc lập:
 * - Tự động sao chép các hình ảnh thuộc slide gốc sang thư mục mới `users/{userId}/slides/{newSlideId}/...`
 *   để việc sửa hoặc xóa slide gốc sau này không bao giờ làm hỏng ảnh của bản sao (và ngược lại).
 */
export async function duplicateMassSlide(sourceSlideId: string): Promise<SlideActionResult> {
  if (!isValidUuid(sourceSlideId)) {
    return { status: "error", message: "Mã bài trình chiếu không hợp lệ." };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để nhân đôi bài trình chiếu." };
  }

  const supabase = await createClient();
  const { data: sourceData, error: fetchError } = await supabase
    .from("slides")
    .select("*")
    .eq("id", sourceSlideId)
    .eq("created_by", user.id)
    .maybeSingle();

  if (fetchError) {
    if (isMissingTableError(fetchError)) {
      return { status: "table_missing", message: "Hệ thống lưu trữ bài trình chiếu đang tạm gián đoạn. Vui lòng thử lại sau." };
    }
    console.error("[slides] Failed to load source slide for duplicate:", fetchError.code, fetchError.message);
    return { status: "error", message: "Không thể tải dữ liệu bài trình chiếu gốc." };
  }

  if (!sourceData) {
    return { status: "error", message: "Không tìm thấy bài trình chiếu cần nhân đôi." };
  }

  const sourceRow = sourceData as SlideFullRow;
  const sourceSections = Array.isArray(sourceRow.sections) ? sourceRow.sections : [];
  const newSlideId = crypto.randomUUID();

  // Gom các URL ảnh thuộc sở hữu của slide gốc để nhân bản sang thư mục riêng của slide mới
  const sourcePrefixes = [`users/${user.id}/slides/${sourceSlideId}/`];
  const urlToSourcePath = new Map<string, string>();
  for (const rawUrl of collectImageUrlsFromSections(sourceSections)) {
    const trimmed = rawUrl.trim();
    if (!trimmed || urlToSourcePath.has(trimmed)) continue;
    const objectPath = extractR2ObjectPathFromUrl(trimmed);
    if (objectPath && sourcePrefixes.some((prefix) => objectPath.startsWith(prefix))) {
      urlToSourcePath.set(trimmed, objectPath);
    }
  }

  const urlReplacements = new Map<string, string>();
  const createdObjectPaths: string[] = [];
  const newSlideDir = `users/${user.id}/slides/${newSlideId}`;
  const cleanupClonedImages = async () => {
    for (const path of createdObjectPaths) {
      await deleteFromR2Storage(path).catch(() => false);
    }
    if (createdObjectPaths.length > 0) {
      await deleteDirectoryFromR2Storage(newSlideDir).catch(() => false);
    }
  };

  if (isR2StorageConfigured() && urlToSourcePath.size > 0) {
    try {
      for (const [oldUrl, oldObjectPath] of urlToSourcePath.entries()) {
        const downloaded = await downloadFromR2Storage(oldObjectPath);
        if (!downloaded) {
          throw new Error("Không thể sao chép hình ảnh đính kèm của bài trình chiếu.");
        }
        const rawFileName = oldObjectPath.split("/").pop() || "image.jpg";
        const extMatch = /\.([a-zA-Z0-9]+)$/.exec(rawFileName);
        const ext = extMatch ? extMatch[1].toLowerCase() : "jpg";
        const newFileName = buildDatedImageFileName(ext);
        const newObjectPath = `${newSlideDir}/${newFileName}`;

        const uploaded = await uploadToR2Storage({
          buffer: downloaded.buffer,
          objectPath: newObjectPath,
          contentType: downloaded.contentType,
        });
        urlReplacements.set(oldUrl, uploaded.publicUrl);
        createdObjectPaths.push(uploaded.objectPath);
      }
    } catch (error) {
      await cleanupClonedImages();
      console.error("[slides] Failed to clone R2 images during slide duplication:", error);
      return { status: "error", message: "Không thể sao chép hình ảnh cho bản sao. Vui lòng thử lại." };
    }
  }

  const duplicateAspectRatio: SlideAspectRatio = sourceRow.aspect_ratio === "4:3" ? "4:3" : "16:9";
  const duplicateSlidePadding = normalizeSlidePadding(sourceRow.slide_padding ?? sourceRow.custom_theme?.slidePadding);
  const clonedSections = unifyLegacySections(
    replaceImageUrlsInSections(sourceSections, urlReplacements, { trim: true }),
    undefined,
    duplicateAspectRatio,
  ).map((section) => normalizeSectionForStorage(section));
  const newTitle = buildDuplicateSlideTitle(sourceRow.title);
  const newCoverUrl = findCoverImageUrl(clonedSections);

  const duplicatePayload = {
    id: newSlideId,
    title: newTitle,
    celebration_date: sourceRow.celebration_date,
    aspect_ratio: sourceRow.aspect_ratio,
    slide_padding: duplicateSlidePadding,
    theme_id: sourceRow.theme_id,
    custom_theme: sourceRow.custom_theme,
    sections: clonedSections,
    section_count: clonedSections.length,
    slide_count: computeSlideCount(clonedSections, {
      aspectRatio: duplicateAspectRatio,
      slidePadding: duplicateSlidePadding,
    }),
    cover_image_url: newCoverUrl,
    created_by: user.id,
  };

  let { data: insertedData, error: insertError } = await supabase
    .from("slides")
    .insert(duplicatePayload)
    .select("*")
    .single();

  if (insertError && isMissingColumnError(insertError)) {
    const { slide_padding: _omitPadding, ...legacyDuplicatePayload } = duplicatePayload;
    void _omitPadding;
    const retry = await supabase.from("slides").insert(legacyDuplicatePayload).select("*").single();
    insertedData = retry.data;
    insertError = retry.error;
  }

  if (insertError) {
    await cleanupClonedImages();
    if (isSchemaMismatchError(insertError)) {
      return {
        status: "error",
        message: "Hệ thống lưu trữ bài trình chiếu đang được cập nhật. Vui lòng thử lại sau hoặc liên hệ quản trị viên.",
      };
    }
    console.error("[slides] Failed to insert duplicated slide:", insertError.code, insertError.message);
    return { status: "error", message: "Không thể tạo bản sao bài trình chiếu. Vui lòng thử lại." };
  }

  revalidatePath("/", "layout");
  const savedRow = insertedData as SlideFullRow;
  const displayNames = new Map([[user.id, user.name]]);
  const slide = mapSlideRowToMass(savedRow, displayNames);
  const summary = mapSlideRowToSummary(savedRow, displayNames);

  return {
    status: "success",
    slide,
    summary,
    updatedAtLabel: formatDateTimeVi(summary.updatedAt),
    cleanedImagesCount: 0,
  };
}
