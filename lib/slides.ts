import { getCurrentUser, resolveProfileDisplayNames } from "@/lib/auth";
import { extractBunnyObjectPathFromUrl } from "@/lib/bunny-storage";
import { isValidUuid } from "@/lib/format";
import type {
  CustomSlideTheme,
  Mass,
  MassSection,
  MassThemeId,
  SavedSlideSummary,
  SlideAspectRatio,
  SlidePadding,
} from "@/lib/pptmass-types";
import { collectImageUrlsFromSections } from "@/lib/section-media";
import {
  DEFAULT_CUSTOM_THEME,
  DEFAULT_SLIDE_PADDING,
  normalizeAspectRatio,
  normalizeSlidePadding,
} from "@/lib/slide-utils";
import { isMissingColumnError, isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

export { isValidUuid };

export type SlideSummaryRow = {
  id: string;
  title: string;
  celebration_date: string | null;
  aspect_ratio: SlideAspectRatio;
  slide_padding?: SlidePadding | null;
  theme_id: MassThemeId;
  section_count: number;
  slide_count: number;
  cover_image_url: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type SlideFullRow = SlideSummaryRow & {
  custom_theme: CustomSlideTheme | null;
  sections: MassSection[] | null;
};

export type ListMySlidesResult = {
  slides: SavedSlideSummary[];
  tableMissing: boolean;
  error?: string;
};

const SUMMARY_SELECT =
  "id, title, celebration_date, aspect_ratio, slide_padding, theme_id, section_count, slide_count, cover_image_url, created_by, created_at, updated_at";
const LEGACY_SUMMARY_SELECT =
  "id, title, celebration_date, aspect_ratio, theme_id, section_count, slide_count, cover_image_url, created_by, created_at, updated_at";

export function mapSlideRowToSummary(
  row: SlideSummaryRow,
  displayNames?: ReadonlyMap<string, string>,
): SavedSlideSummary {
  return {
    id: row.id,
    title: row.title,
    celebrationDate: row.celebration_date ?? "",
    aspectRatio: normalizeAspectRatio(row.aspect_ratio),
    slidePadding: row.slide_padding ? normalizeSlidePadding(row.slide_padding) : { ...DEFAULT_SLIDE_PADDING },
    themeId: row.theme_id ?? "pure-white",
    sectionCount: typeof row.section_count === "number" ? row.section_count : 0,
    slideCount: typeof row.slide_count === "number" ? row.slide_count : 0,
    coverImageUrl: row.cover_image_url ?? undefined,
    createdBy: row.created_by,
    createdByName: displayNames?.get(row.created_by) ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapSlideRowToMass(row: SlideFullRow, displayNames?: ReadonlyMap<string, string>): Mass {
  const rawPadding = row.slide_padding ?? row.custom_theme?.slidePadding;
  return {
    id: row.id,
    title: row.title,
    celebrationDate: row.celebration_date ?? "",
    aspectRatio: normalizeAspectRatio(row.aspect_ratio),
    slidePadding: rawPadding ? normalizeSlidePadding(rawPadding) : { ...DEFAULT_SLIDE_PADDING },
    themeId: row.theme_id ?? "pure-white",
    customTheme: row.custom_theme ?? DEFAULT_CUSTOM_THEME,
    isPublic: false,
    createdBy: row.created_by,
    createdByName: displayNames?.get(row.created_by),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    sections: Array.isArray(row.sections) ? row.sections : [],
  };
}

/**
 * Trích xuất tất cả objectPath trên Bunny Storage thuộc một hoặc nhiều tiền tố cho phép
 * (VD: `mass-images/{userId}/{slideId}/`) đang được tham chiếu trong `sections`.
 */
export function extractOwnedBunnyPathsFromSections(
  sections: MassSection[],
  requiredPrefixes: string | string[],
): Set<string> {
  const paths = new Set<string>();
  const prefixList = (Array.isArray(requiredPrefixes) ? requiredPrefixes : [requiredPrefixes]).map((prefix) =>
    prefix.endsWith("/") ? prefix : `${prefix}/`,
  );

  for (const url of collectImageUrlsFromSections(sections)) {
    const objectPath = extractBunnyObjectPathFromUrl(url);
    if (objectPath && prefixList.some((prefix) => objectPath.startsWith(prefix))) {
      paths.add(objectPath);
    }
  }

  return paths;
}

/** Lấy danh sách tóm tắt các bài trình chiếu của người đang đăng nhập (chỉ đọc cột nhẹ, không kéo JSONB `sections`). */
export async function listMySlides(limit = 50): Promise<ListMySlidesResult> {
  "use cache: private";

  const user = await getCurrentUser();
  if (!user) {
    return { slides: [], tableMissing: false };
  }

  const supabase = await createClient();
  let { data, error } = await supabase
    .from("slides")
    .select(SUMMARY_SELECT)
    .eq("created_by", user.id)
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (error && isMissingColumnError(error)) {
    const retry = await supabase
      .from("slides")
      .select(LEGACY_SUMMARY_SELECT)
      .eq("created_by", user.id)
      .order("updated_at", { ascending: false })
      .limit(limit);
    data = retry.data as typeof data;
    error = retry.error;
  }

  if (error) {
    if (isMissingTableError(error)) {
      return { slides: [], tableMissing: true };
    }
    console.error("[slides] Failed to list slides:", error.code, error.message);
    return { slides: [], tableMissing: false, error: error.message };
  }

  const rows = (data ?? []) as SlideSummaryRow[];
  const displayNames = await resolveProfileDisplayNames(
    rows.map((row) => row.created_by),
    [user],
  );

  return {
    slides: rows.map((row) => mapSlideRowToSummary(row, displayNames)),
    tableMissing: false,
  };
}

/** Tải chi tiết một bài trình chiếu thuộc sở hữu của người đang đăng nhập để mở lại trong `/editor?id=...`. */
export async function getMySlideById(id: string): Promise<{ slide: Mass | null; tableMissing: boolean }> {
  "use cache: private";

  if (!isValidUuid(id)) {
    return { slide: null, tableMissing: false };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { slide: null, tableMissing: false };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("slides")
    .select("*")
    .eq("id", id)
    .eq("created_by", user.id)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return { slide: null, tableMissing: true };
    }
    console.error("[slides] Failed to get slide by id:", error.code, error.message);
    return { slide: null, tableMissing: false };
  }

  if (!data) {
    return { slide: null, tableMissing: false };
  }

  const row = data as SlideFullRow;
  const displayNames = await resolveProfileDisplayNames([row.created_by], [user]);

  return {
    slide: mapSlideRowToMass(row, displayNames),
    tableMissing: false,
  };
}
