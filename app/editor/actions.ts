"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser, resolveProfileDisplayNames } from "@/lib/auth";
import {
  buildDatedImageFileName,
  deleteDirectoryFromBunnyStorage,
  deleteFromBunnyStorage,
  downloadFromBunnyStorage,
  extractBunnyObjectPathFromUrl,
  isBunnyStorageConfigured,
  uploadToBunnyStorage,
} from "@/lib/bunny-storage";
import { normalizeCustomTheme, normalizeSectionForStorage } from "@/lib/payload-normalizer";
import type { Mass, MassSection, MassThemeId, SavedSlideSummary, SlideAspectRatio } from "@/lib/pptmass-types";
import {
  extractOwnedBunnyPathsFromSections,
  isValidUuid,
  mapSlideRowToMass,
  mapSlideRowToSummary,
  type SlideFullRow,
  type SlideSummaryRow,
} from "@/lib/slides";
import { formatDateTimeVi } from "@/lib/songs";
import { createClient } from "@/lib/supabase/server";

export type SlideActionResult =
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

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_RATIOS = new Set<SlideAspectRatio>(["16:9", "4:3"]);
const VALID_THEMES = new Set<MassThemeId>(["pure-white", "warm-light", "lenten-violet", "feast-red", "custom"]);

function hasUnresolvedBlobUrl(sections: MassSection[]): boolean {
  for (const section of sections) {
    if (section.kind === "image" && section.imageUrl?.startsWith("blob:")) return true;
    if (section.kind !== "image") {
      for (const slide of section.slides ?? []) {
        if (slide.backgroundImage?.url?.startsWith("blob:")) return true;
      }
    }
  }
  return false;
}

function computeSlideCount(sections: MassSection[]): number {
  let count = 0;
  for (const section of sections) {
    if (section.kind === "image") {
      count += 1;
      continue;
    }
    if (Array.isArray(section.slides)) {
      count += section.slides.length;
    } else if (section.kind === "text") {
      count += 1 + (section.extraSlides?.length ?? 0);
    } else {
      count += 1;
    }
  }
  return count;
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

/** Thu thập tất cả objectPath đang được tham chiếu ở các slide khác (`id !== excludeSlideId`) và các section cá nhân của user. */
async function collectPathsReferencedElsewhere(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  excludeSlideId: string,
): Promise<Set<string>> {
  const referenced = new Set<string>();
  const addUrl = (url?: string) => {
    if (!url) return;
    const path = extractBunnyObjectPathFromUrl(url);
    if (path) referenced.add(path);
  };
  const walk = (sections: MassSection[]) => {
    for (const sec of sections) {
      if (sec.kind === "image") addUrl(sec.imageUrl);
      else {
        for (const s of sec.slides ?? []) addUrl(s.backgroundImage?.url);
      }
    }
  };

  const [otherSlidesRes, savedSectionsRes] = await Promise.all([
    supabase.from("slides").select("sections").eq("created_by", userId).neq("id", excludeSlideId),
    supabase.from("saved_sections").select("section_data").eq("created_by", userId),
  ]);

  for (const row of (otherSlidesRes.data ?? []) as Array<{ sections: MassSection[] | null }>) {
    if (Array.isArray(row.sections)) walk(row.sections);
  }
  for (const row of (savedSectionsRes.data ?? []) as Array<{ section_data: MassSection | null }>) {
    if (row.section_data) walk([row.section_data]);
  }
  return referenced;
}

/**
 * Lưu (tạo mới hoặc cập nhật) một bài trình chiếu Thánh lễ vào bảng `public.slides` trên Supabase.
 * Tự động chuẩn hóa dữ liệu `sections` gọn tối đa và dọn các ảnh cũ trên Bunny Storage
 * (`{userId}/{slideId}/...`) nếu ảnh đó không còn được dùng trong bài slide nữa.
 */
export async function saveMassSlide(input: {
  id: string;
  isExisting?: boolean;
  mass: Mass;
}): Promise<SlideActionResult> {
  if (!isValidUuid(input.id)) {
    return { status: "error", message: "Mã định danh slide (UUID) không hợp lệ." };
  }

  const parsedTitle = titleSchema.safeParse(input.mass?.title ?? "");
  if (!parsedTitle.success) {
    return { status: "error", message: parsedTitle.error.issues[0]?.message ?? "Tên bài trình chiếu chưa hợp lệ." };
  }

  if (!Array.isArray(input.mass?.sections) || input.mass.sections.length === 0) {
    return { status: "error", message: "Bài trình chiếu phải có ít nhất 1 section." };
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

  const normalizedSections = input.mass.sections.map((section) => normalizeSectionForStorage(section));
  const aspectRatio: SlideAspectRatio = VALID_RATIOS.has(input.mass.aspectRatio) ? input.mass.aspectRatio : "16:9";
  const themeId: MassThemeId = VALID_THEMES.has(input.mass.themeId) ? input.mass.themeId : "pure-white";
  const customTheme = themeId === "custom" ? normalizeCustomTheme(input.mass.customTheme) : null;
  const rawDate = (input.mass.celebrationDate ?? "").trim();
  const celebrationDate = DATE_RE.test(rawDate) ? rawDate : null;

  const sectionCount = normalizedSections.length;
  const slideCount = computeSlideCount(normalizedSections);
  const coverImageUrl = findCoverImageUrl(normalizedSections);

  const supabase = await createClient();
  // Cấu trúc chính: `mass-images/{userId}/{slideId}/` (kèm tương thích ngược nếu có ảnh cũ ở `{userId}/{slideId}/`)
  const ownerSlidePrefixes = [`mass-images/${user.id}/${input.id}/`, `${user.id}/${input.id}/`];

  // Nếu đang cập nhật bài slide đã tồn tại -> đọc danh sách sections cũ để dọn ảnh thừa trên Bunny sau khi lưu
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
      if (fetchError.code === "PGRST205" || fetchError.code === "42P01") {
        return {
          status: "table_missing",
          message: "Bảng slides chưa được tạo trên Supabase. Hãy chạy mục 6 trong file supabase/schema.sql.",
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

  const dbPayload = {
    title: parsedTitle.data,
    celebration_date: celebrationDate,
    aspect_ratio: aspectRatio,
    theme_id: themeId,
    custom_theme: customTheme,
    sections: normalizedSections,
    section_count: sectionCount,
    slide_count: slideCount,
    cover_image_url: coverImageUrl,
  };

  const query = actuallyExists
    ? supabase
        .from("slides")
        .update(dbPayload)
        .eq("id", input.id)
        .eq("created_by", user.id)
        .select("*")
        .single()
    : supabase
        .from("slides")
        .insert({
          id: input.id,
          ...dbPayload,
          created_by: user.id,
        })
        .select("*")
        .single();

  const { data, error } = await query;

  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") {
      return {
        status: "table_missing",
        message: "Bảng slides chưa được tạo trên Supabase. Hãy chạy file supabase/schema.sql trong SQL Editor.",
      };
    }
    if (error.code === "23502" || error.code === "PGRST204" || error.code === "42703") {
      console.error("[slides] Schema mismatch when saving slide:", error.code, error.message);
      return {
        status: "error",
        message:
          "Cấu trúc bảng slides trên cơ sở dữ liệu chưa đồng bộ (có thể vẫn còn cột cũ như created_by_name). Hãy chạy lại file supabase/schema.sql trong Supabase SQL Editor.",
      };
    }
    if (error.code === "42501") {
      return { status: "error", message: "Bạn không có quyền lưu bài trình chiếu này." };
    }
    console.error("[slides] Failed to save slide:", error.code, error.message);
    return { status: "error", message: "Không thể lưu bài trình chiếu. Vui lòng thử lại." };
  }

  // Dọn ảnh rác trên Bunny Storage (những ảnh thuộc đúng `mass-images/{userId}/{slideId}/` đã bị gỡ khỏi bài slide và KHÔNG được tái sử dụng ở slide/section khác)
  let cleanedImagesCount = 0;
  if (previousSections.length > 0) {
    const oldPaths = extractOwnedBunnyPathsFromSections(previousSections, ownerSlidePrefixes);
    const newPaths = extractOwnedBunnyPathsFromSections(normalizedSections, ownerSlidePrefixes);
    const candidateRemovals = [...oldPaths].filter((p) => !newPaths.has(p));
    if (candidateRemovals.length > 0) {
      const usedElsewhere = await collectPathsReferencedElsewhere(supabase, user.id, input.id);
      for (const oldPath of candidateRemovals) {
        if (usedElsewhere.has(oldPath)) continue;
        const deleted = await deleteFromBunnyStorage(oldPath).catch(() => false);
        if (deleted) cleanedImagesCount += 1;
      }
    }
  }

  revalidatePath("/", "layout");
  const savedRow = data as SlideFullRow;
  const displayNames = await resolveProfileDisplayNames([savedRow.created_by], [user]);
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

/** Xóa một bài trình chiếu đã lưu của người dùng và BẮT BUỘC xóa toàn bộ hình ảnh & thư mục slide đó trên Bunny Storage. */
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
    if (fetchError.code === "PGRST205" || fetchError.code === "42P01") {
      return {
        status: "table_missing",
        message: "Bảng slides chưa được tạo trên Supabase.",
      };
    }
    console.error("[slides] Failed to inspect slide before delete:", fetchError.code, fetchError.message);
    return { status: "error", message: "Không thể xóa bài trình chiếu. Vui lòng thử lại." };
  }

  // Bước 1: Xóa các hình ảnh của slide này trên Bunny Storage TRƯỚC khi xóa bản ghi Supabase
  // (bảo vệ an toàn: giữ lại những ảnh đang được dùng chung từ thư viện ở các slide/section khác)
  const mainSlideDir = `mass-images/${user.id}/${slideId}`;
  const legacySlideDir = `${user.id}/${slideId}`;
  const sections = existingRow && Array.isArray(existingRow.sections) ? (existingRow.sections as MassSection[]) : [];
  const bunnyPaths = extractOwnedBunnyPathsFromSections(sections, [`${mainSlideDir}/`, `${legacySlideDir}/`]);

  let cleanedImagesCount = 0;
  if (isBunnyStorageConfigured()) {
    const usedElsewhere = await collectPathsReferencedElsewhere(supabase, user.id, slideId);
    const hasSharedInMainDir = [...usedElsewhere].some((p) => p.startsWith(`${mainSlideDir}/`));
    const hasSharedInLegacyDir = [...usedElsewhere].some((p) => p.startsWith(`${legacySlideDir}/`));

    const failedDeletes: string[] = [];
    for (const objectPath of bunnyPaths) {
      if (usedElsewhere.has(objectPath)) continue;
      const ok = await deleteFromBunnyStorage(objectPath).catch(() => false);
      if (ok) {
        cleanedImagesCount += 1;
      } else {
        failedDeletes.push(objectPath);
      }
    }

    // Chỉ xóa cả thư mục chứa ảnh của slide trên Bunny nếu không còn ảnh nào đang được dùng chung ở slide/section khác
    const mainDirDeleted = hasSharedInMainDir
      ? true
      : await deleteDirectoryFromBunnyStorage(mainSlideDir).catch(() => false);
    const hasLegacyPaths = [...bunnyPaths].some((p) => p.startsWith(`${legacySlideDir}/`));
    if (hasLegacyPaths && !hasSharedInLegacyDir) {
      await deleteDirectoryFromBunnyStorage(legacySlideDir).catch(() => false);
    }

    if (failedDeletes.length > 0 && !mainDirDeleted) {
      console.error("[slides] Failed to delete Bunny images before slide removal:", failedDeletes);
      return {
        status: "error",
        message: "Không thể xóa hình ảnh đính kèm nên bài trình chiếu chưa bị xóa. Vui lòng thử lại.",
      };
    }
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
      "id, title, celebration_date, aspect_ratio, theme_id, section_count, slide_count, cover_image_url, created_by, created_at, updated_at",
    )
    .single();

  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") {
      return { status: "table_missing", message: "Bảng slides chưa được tạo trên hệ thống." };
    }
    console.error("[slides] Failed to rename slide:", error.code, error.message);
    return { status: "error", message: "Không thể đổi tên bài trình chiếu. Vui lòng thử lại." };
  }

  revalidatePath("/", "layout");
  const summaryRow = data as SlideSummaryRow;
  const displayNames = await resolveProfileDisplayNames([summaryRow.created_by], [user]);
  const summary = mapSlideRowToSummary(summaryRow, displayNames);
  return {
    status: "renamed",
    summary,
    updatedAtLabel: formatDateTimeVi(summary.updatedAt),
  };
}

function replaceUrlsInSectionsServer(sections: MassSection[], replacements: Map<string, string>): MassSection[] {
  if (replacements.size === 0) return sections;
  return sections.map((section) => {
    if (section.kind === "image") {
      const nextUrl = section.imageUrl ? replacements.get(section.imageUrl.trim()) : undefined;
      return nextUrl ? { ...section, imageUrl: nextUrl } : section;
    }
    if (!Array.isArray(section.slides) || section.slides.length === 0) return section;
    let changed = false;
    const nextSlides = section.slides.map((slide) => {
      const curUrl = slide.backgroundImage?.url?.trim();
      const nextUrl = curUrl ? replacements.get(curUrl) : undefined;
      if (!nextUrl || !slide.backgroundImage) return slide;
      changed = true;
      return {
        ...slide,
        backgroundImage: {
          ...slide.backgroundImage,
          url: nextUrl,
        },
      };
    });
    return changed ? { ...section, slides: nextSlides } : section;
  });
}

function buildDuplicateSlideTitle(originalTitle: string): string {
  const base = originalTitle.trim() || "Thánh lễ";
  const suffix = " (Bản sao)";
  const maxBaseLen = 180 - suffix.length;
  return `${base.slice(0, maxBaseLen)}${suffix}`;
}

/**
 * Nhân đôi một bài trình chiếu đã lưu thành bản sao hoàn toàn độc lập:
 * - Tự động sao chép các hình ảnh thuộc slide gốc sang thư mục mới `mass-images/{userId}/{newSlideId}/...`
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
    if (fetchError.code === "PGRST205" || fetchError.code === "42P01") {
      return { status: "table_missing", message: "Bảng slides chưa được tạo trên hệ thống." };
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
  const sourcePrefixes = [`mass-images/${user.id}/${sourceSlideId}/`, `${user.id}/${sourceSlideId}/`];
  const urlToSourcePath = new Map<string, string>();
  const registerUrl = (rawUrl?: string) => {
    const trimmed = rawUrl?.trim();
    if (!trimmed || urlToSourcePath.has(trimmed)) return;
    const objectPath = extractBunnyObjectPathFromUrl(trimmed);
    if (objectPath && sourcePrefixes.some((prefix) => objectPath.startsWith(prefix))) {
      urlToSourcePath.set(trimmed, objectPath);
    }
  };

  for (const section of sourceSections) {
    if (section.kind === "image") {
      registerUrl(section.imageUrl);
    } else {
      for (const slide of section.slides ?? []) {
        registerUrl(slide.backgroundImage?.url);
      }
    }
  }

  const urlReplacements = new Map<string, string>();
  const createdObjectPaths: string[] = [];
  const newSlideDir = `mass-images/${user.id}/${newSlideId}`;

  if (isBunnyStorageConfigured() && urlToSourcePath.size > 0) {
    try {
      for (const [oldUrl, oldObjectPath] of urlToSourcePath.entries()) {
        const downloaded = await downloadFromBunnyStorage(oldObjectPath);
        if (!downloaded) {
          throw new Error("Không thể sao chép hình ảnh đính kèm của bài trình chiếu.");
        }
        const rawFileName = oldObjectPath.split("/").pop() || "image.jpg";
        const extMatch = /\.([a-zA-Z0-9]+)$/.exec(rawFileName);
        const ext = extMatch ? extMatch[1].toLowerCase() : "jpg";
        const newFileName = buildDatedImageFileName(ext);
        const newObjectPath = `${newSlideDir}/${newFileName}`;

        const uploaded = await uploadToBunnyStorage({
          buffer: downloaded.buffer,
          objectPath: newObjectPath,
          contentType: downloaded.contentType,
        });
        urlReplacements.set(oldUrl, uploaded.publicUrl);
        createdObjectPaths.push(uploaded.objectPath);
      }
    } catch (error) {
      for (const path of createdObjectPaths) {
        await deleteFromBunnyStorage(path).catch(() => false);
      }
      if (createdObjectPaths.length > 0) {
        await deleteDirectoryFromBunnyStorage(newSlideDir).catch(() => false);
      }
      console.error("[slides] Failed to clone Bunny images during slide duplication:", error);
      return { status: "error", message: "Không thể sao chép hình ảnh cho bản sao. Vui lòng thử lại." };
    }
  }

  const clonedSections = replaceUrlsInSectionsServer(sourceSections, urlReplacements).map((section) =>
    normalizeSectionForStorage(section),
  );
  const newTitle = buildDuplicateSlideTitle(sourceRow.title);
  const newCoverUrl = findCoverImageUrl(clonedSections);

  const { data: insertedData, error: insertError } = await supabase
    .from("slides")
    .insert({
      id: newSlideId,
      title: newTitle,
      celebration_date: sourceRow.celebration_date,
      aspect_ratio: sourceRow.aspect_ratio,
      theme_id: sourceRow.theme_id,
      custom_theme: sourceRow.custom_theme,
      sections: clonedSections,
      section_count: clonedSections.length,
      slide_count: computeSlideCount(clonedSections),
      cover_image_url: newCoverUrl,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (insertError) {
    for (const path of createdObjectPaths) {
      await deleteFromBunnyStorage(path).catch(() => false);
    }
    if (createdObjectPaths.length > 0) {
      await deleteDirectoryFromBunnyStorage(newSlideDir).catch(() => false);
    }
    if (insertError.code === "23502" || insertError.code === "PGRST204" || insertError.code === "42703") {
      return {
        status: "error",
        message:
          "Cấu trúc bảng slides chưa đồng bộ (còn cột cũ như created_by_name). Hãy chạy lại file supabase/schema.sql trong Supabase SQL Editor.",
      };
    }
    console.error("[slides] Failed to insert duplicated slide:", insertError.code, insertError.message);
    return { status: "error", message: "Không thể tạo bản sao bài trình chiếu. Vui lòng thử lại." };
  }

  revalidatePath("/", "layout");
  const savedRow = insertedData as SlideFullRow;
  const displayNames = await resolveProfileDisplayNames([savedRow.created_by], [user]);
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
