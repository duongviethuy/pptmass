import type {
  EditableSlideItem,
  MassSection,
  SlideAspectRatio,
  SlidePadding,
  Song,
  SongPart,
  TextStyle,
} from "@/lib/pptmass-types";
import {
  getSlideTypography,
  getTitleTypography,
  resolveSectionSlidePadding,
  type SlidePreviewItem,
} from "@/lib/slides/layout-and-theme";
import {
  reflowEditableSlides,
  resolveSlideVisibility,
  splitTextIntoSlideChunks,
} from "@/lib/slides/text-reflow";
import { normalizeSongLyrics } from "@/lib/text-normalizer";

function cloneEditableSlides(slides: EditableSlideItem[] | undefined, prefixId: string): EditableSlideItem[] | undefined {
  if (!slides) return undefined;
  return slides.map((slide, idx) => ({
    ...slide,
    id: `${prefixId}-s-${idx + 1}`,
    backgroundImage: slide.backgroundImage ? { ...slide.backgroundImage } : undefined,
    transition: slide.transition ? { ...slide.transition } : undefined,
    ...(slide.images?.length ? { images: slide.images.map((image) => ({ ...image })) } : {}),
  }));
}

/** Nhân bản sâu một section với ID mới (dùng cho Nhân đôi hoặc chèn từ Section đã lưu). */
export function cloneSectionWithNewId(
  section: MassSection,
  newId: string,
  options?: { keepSavedSectionId?: boolean; overrideSavedSectionId?: string },
): MassSection {
  const savedSectionId =
    options?.overrideSavedSectionId !== undefined
      ? options.overrideSavedSectionId
      : options?.keepSavedSectionId
        ? section.savedSectionId
        : undefined;

  if (section.kind === "image") {
    return {
      ...section,
      id: newId,
      savedSectionId,
      transition: section.transition ? { ...section.transition } : undefined,
    };
  }
  if (section.kind === "text") {
    return {
      ...section,
      id: newId,
      savedSectionId,
      customTheme: section.customTheme ? { ...section.customTheme } : undefined,
      style: { ...section.style },
      slides: cloneEditableSlides(section.slides, newId),
      extraSlides: section.extraSlides?.map((slide, idx) => ({
        ...slide,
        id: `${newId}-slide-${idx + 2}`,
      })),
    };
  }
  if (section.kind === "prayer") {
    return {
      ...section,
      id: newId,
      savedSectionId,
      customTheme: section.customTheme ? { ...section.customTheme } : undefined,
      style: { ...section.style },
      slides: cloneEditableSlides(section.slides, newId),
    };
  }
  return {
    ...section,
    id: newId,
    savedSectionId,
    customTheme: section.customTheme ? { ...section.customTheme } : undefined,
    partOrder: section.partOrder ? [...section.partOrder] : undefined,
    slides: cloneEditableSlides(section.slides, newId),
    style: { ...section.style },
  };
}

const LEADING_PART_PREFIX_RE = /^((?:ĐK|DK|Coda|Kết)\s*\d*\s*[:.]|\d+\s*[:.)])\s+/i;

/** Tạo ký hiệu/số câu hiển thị ở đầu mỗi phần bài hát (ĐK:, 1., 2., Coda:, ...). */
export function formatSongPartPrefix(part: SongPart, allParts: SongPart[]): string {
  const numMatch = part.label.match(/(\d+)/);
  const num = numMatch ? Number(numMatch[1]) : undefined;

  if (part.kind === "chorus") {
    const chorusCount = allParts.filter((item) => item.kind === "chorus").length;
    if (num && (chorusCount > 1 || num > 1)) {
      return `ĐK ${num}:`;
    }
    return "ĐK:";
  }

  if (part.kind === "verse") {
    if (num) return `${num}.`;
    const verseIndex = allParts.filter((item) => item.kind === "verse").findIndex((item) => item.id === part.id);
    return `${verseIndex >= 0 ? verseIndex + 1 : 1}.`;
  }

  if (/coda/i.test(part.label)) {
    return num && num > 1 ? `Coda ${num}:` : "Coda:";
  }
  if (/kết/i.test(part.label)) {
    return "Kết:";
  }
  const cleanLabel = part.label.trim().replace(/[:.]+$/, "");
  return cleanLabel ? `${cleanLabel}:` : "Đoạn:";
}

/** Mặc định khi thêm bài hát: chỉ chọn sẵn 1 phần Điệp khúc đầu tiên (hoặc phần đầu nếu không có Điệp khúc). */
export function buildDefaultSongPartOrder(parts: SongPart[]): string[] {
  if (parts.length === 0) return [];
  const primaryChorus = parts.find((part) => part.kind === "chorus");
  return [primaryChorus ? primaryChorus.id : parts[0].id];
}

/** Tiện ích nhanh: rải Điệp khúc xen kẽ sau mỗi Phiên khúc để người dùng bấm nếu muốn. */
export function buildRepeatChorusOrder(parts: SongPart[]): string[] {
  if (parts.length === 0) return [];
  const primaryChorus = parts.find((part) => part.kind === "chorus");
  if (!primaryChorus) return parts.map((part) => part.id);

  const order: string[] = [primaryChorus.id];
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    if (part.id === primaryChorus.id && order[order.length - 1] === primaryChorus.id) {
      continue;
    }
    order.push(part.id);
    const nextPart = parts[i + 1];
    if (part.kind === "verse" && nextPart?.id !== primaryChorus.id) {
      order.push(primaryChorus.id);
    }
  }
  return order;
}

/**
 * Đổ lời của 1 phần bài hát (Điệp khúc / Phiên khúc) thành danh sách EditableSlideItem.
 * Khi `firstSlideHasHeading = true`, slide đầu tiên hiển thị tiêu đề bài hát, các slide tràn sau ẩn tiêu đề (trừ khi bật `showTitleOnEverySlide`).
 */
export function createEditableSlidesFromSongPart(
  song: Song,
  part: SongPart,
  style: TextStyle,
  aspectRatio: SlideAspectRatio = "16:9",
  idPrefix = "slide",
  firstSlideHasHeading?: boolean,
): EditableSlideItem[] {
  const trimmedLyrics = normalizeSongLyrics(part.lyrics);
  const manualPrefixMatch = trimmedLyrics.match(LEADING_PART_PREFIX_RE);
  const partPrefix = manualPrefixMatch ? manualPrefixMatch[1].trim() : formatSongPartPrefix(part, song.parts);
  const effectiveLyrics = manualPrefixMatch
    ? trimmedLyrics.slice(manualPrefixMatch[0].length)
    : normalizeSongLyrics(part.lyrics);

  const firstHeading = firstSlideHasHeading ?? Boolean(style.showTitleOnEverySlide);
  const nextHeading = Boolean(style.showTitleOnEverySlide);
  const chunks = splitTextIntoSlideChunks(
    effectiveLyrics,
    style.fontSize,
    aspectRatio,
    firstHeading,
    nextHeading,
    style.fontSizePt,
    {
      leadingPrefix: partPrefix,
      fontFamily: style.fontFamily,
      customLineSpacingPt: style.lineSpacingPt,
      slidePadding: style.slidePadding,
    },
  );

  if (chunks.length === 0) {
    return [
      {
        id: `${idPrefix}-0`,
        partLabel: part.label,
        showHeading: firstHeading,
        bodyPrefix: partPrefix,
        body: "",
        showBody: true,
      },
    ];
  }

  return chunks.map((body, idx) => ({
    id: `${idPrefix}-${idx}`,
    partLabel: part.label,
    showHeading: idx === 0 ? firstHeading : nextHeading,
    bodyPrefix: idx === 0 ? partPrefix : undefined,
    body,
    showBody: true,
    flowWithPrev: idx > 0,
    joinSeparator: idx > 0 ? " " : undefined,
  }));
}

/** Đổ danh sách phần hát (partOrder) thành EditableSlideItem[] ban đầu — mặc định hiển thị Tiêu đề ở slide đầu tiên. */
export function createEditableSlidesFromSongOrder(
  song: Song,
  partOrder: string[],
  style: TextStyle,
  aspectRatio: SlideAspectRatio = "16:9",
  idPrefix = "song-slide",
  firstSlideHasHeading = true,
): EditableSlideItem[] {
  const partsMap = new Map(song.parts.map((part) => [part.id, part]));
  const orderedIds = partOrder.length > 0 ? partOrder : buildDefaultSongPartOrder(song.parts);
  const result: EditableSlideItem[] = [];

  orderedIds.forEach((partId, orderIdx) => {
    const part = partsMap.get(partId);
    if (!part) return;
    const showHeadingOnFirst = result.length === 0 ? firstSlideHasHeading : Boolean(style.showTitleOnEverySlide);
    result.push(
      ...createEditableSlidesFromSongPart(song, part, style, aspectRatio, `${idPrefix}-${orderIdx}`, showHeadingOnFirst),
    );
  });

  if (result.length === 0) {
    return [{ id: `${idPrefix}-empty`, showHeading: firstSlideHasHeading, body: "", showBody: true }];
  }
  return result;
}

/** Đổ nội dung một bài kinh thành EditableSlideItem[] ban đầu (mỗi đoạn tách bởi dòng trống là 1 nhóm luồng riêng). */
export function createEditableSlidesFromPrayer(
  title: string,
  content: string,
  style: TextStyle,
  aspectRatio: SlideAspectRatio = "16:9",
  idPrefix = "prayer-slide",
): EditableSlideItem[] {
  const hasTitleText = Boolean(title.trim());
  const rawBlocks = content
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  if (rawBlocks.length === 0) {
    return [
      {
        id: `${idPrefix}-0`,
        ...(hasTitleText ? { heading: title.trim() } : {}),
        showHeading: hasTitleText,
        body: "",
        showBody: true,
      },
    ];
  }

  const result: EditableSlideItem[] = [];
  rawBlocks.forEach((block, blockIdx) => {
    const isFirstOverall = result.length === 0;
    const chunks = splitTextIntoSlideChunks(
      block,
      style.fontSize,
      aspectRatio,
      hasTitleText && (isFirstOverall || style.showTitleOnEverySlide),
      hasTitleText && style.showTitleOnEverySlide,
      style.fontSizePt,
      {
        fontFamily: style.fontFamily,
        customLineSpacingPt: style.lineSpacingPt,
        slidePadding: style.slidePadding,
      },
    );
    chunks.forEach((body, chunkIdx) => {
      const slideIndex = result.length;
      result.push({
        id: `${idPrefix}-${blockIdx}-${chunkIdx}`,
        ...(hasTitleText ? { heading: title.trim() } : {}),
        showHeading: hasTitleText && (slideIndex === 0 || style.showTitleOnEverySlide),
        body,
        showBody: true,
        flowWithPrev: chunkIdx > 0,
        joinSeparator: chunkIdx > 0 ? " " : undefined,
      });
    });
  });

  return result;
}

/** Tạo một mục slide thống nhất từ bài hát trong thư viện, giữ nguyên nội dung từng phần hát. */
export function createUnifiedSectionFromSong(
  song: Song,
  id: string,
  aspectRatio: SlideAspectRatio = "16:9",
): Extract<MassSection, { kind: "text" }> {
  const style: TextStyle = { fontSize: "xlarge", showTitleOnEverySlide: false };
  const slides = createEditableSlidesFromSongOrder(song, [], style, aspectRatio, `${id}-s`, true).map((slide) =>
    slide.bodyPrefix?.trim()
      ? { ...slide, body: `${slide.bodyPrefix.trim()} ${slide.body}`.trim(), bodyPrefix: undefined }
      : slide,
  );
  return { id, kind: "text", title: song.title, content: "", slides, style };
}

/**
 * Lấy danh sách EditableSlideItem của một section không phải Hình ảnh.
 * - Nếu section đã có `section.slides` → trả trực tiếp 1:1 (KHÔNG tự nhảy chữ!).
 * - Nếu là dữ liệu cũ chưa có `slides` → khởi tạo 1 lần từ `content`/`extraSlides`/`partOrder`.
 */
export function getEffectiveEditableSlides(
  section: Exclude<MassSection, { kind: "image" }>,
  song?: Song,
  aspectRatio: SlideAspectRatio = "16:9",
): EditableSlideItem[] {
  // Cho phép mọi section chữ/kinh/bài hát chủ động ở trạng thái rỗng (`slides: []`) khi người dùng xóa hết slide
  if (Array.isArray(section.slides)) {
    return section.slides;
  }

  if (section.kind === "text") {
    const showTitle = section.showTitle !== false;
    const showContent = section.showContent !== false;
    return [
      {
        id: `${section.id}-s-1`,
        showHeading: showTitle,
        body: section.content,
        showBody: showContent,
        flowWithPrev: false,
      },
      ...(section.extraSlides ?? []).map((extra, idx) => ({
        id: extra.id || `${section.id}-s-${idx + 2}`,
        showHeading: showTitle && Boolean(section.style.showTitleOnEverySlide),
        body: extra.content,
        showBody: showContent,
        flowWithPrev: false,
      })),
    ];
  }

  if (section.kind === "prayer") {
    return createEditableSlidesFromPrayer(section.title, section.content, section.style, aspectRatio, `${section.id}-p`);
  }

  if (!song) {
    return [{ id: `${section.id}-missing`, showHeading: true, body: "", showBody: true, flowWithPrev: false }];
  }

  return createEditableSlidesFromSongOrder(
    song,
    section.partOrder && section.partOrder.length > 0 ? section.partOrder : buildDefaultSongPartOrder(song.parts),
    section.style,
    aspectRatio,
    `${section.id}-sg`,
  );
}

/** Chuyển một section thành danh sách các slide xem trước & xuất PowerPoint (luôn bảo đảm không tràn viewport). */
export function buildSectionSlides(
  section: MassSection,
  song?: Song,
  aspectRatio: SlideAspectRatio = "16:9",
  slidePadding?: Partial<SlidePadding> | null,
): SlidePreviewItem[] {
  if (section.kind === "image") {
    return [
      {
        id: `${section.id}-0`,
        kind: "image",
        heading: section.title,
        imageUrl: section.imageUrl,
        imageFit: section.imageFit ?? "cover",
        transition: section.transition,
        emptyHint: section.imageUrl ? undefined : "Chưa có ảnh được tải lên",
      },
    ];
  }

  const effectivePadding = resolveSectionSlidePadding(section, slidePadding);
  const rawEditableSlides = getEffectiveEditableSlides(section, song, aspectRatio);
  const { slides: editableSlides } = reflowEditableSlides(
    rawEditableSlides,
    section,
    aspectRatio,
    undefined,
    undefined,
    undefined,
    effectivePadding,
  );
  const titleFont =
    section.kind === "text"
      ? (section.titleFontFamily ?? section.style.titleFontFamily ?? "Arial")
      : (section.style.titleFontFamily ?? "Arial");
  const titleTypo =
    section.kind === "text"
      ? getTitleTypography(
          section.titleFontSize ?? "large",
          section.titleFontSizePt ?? section.style.titleFontSizePt,
          section.titleLineSpacingPt ?? section.style.titleLineSpacingPt,
        )
      : getTitleTypography("large", section.style.titleFontSizePt, section.style.titleLineSpacingPt);
  const titleAlign =
    section.kind === "text"
      ? (section.titleAlign ?? section.style.titleAlign ?? "center")
      : (section.style.titleAlign ?? "center");
  const titleColor =
    section.kind === "text" ? (section.titleColor ?? section.style.titleColor) : section.style.titleColor;

  const bodyFont = section.style.fontFamily ?? "Arial";
  const bodyTypo = getSlideTypography(section.style.fontSize, section.style.fontSizePt, section.style.lineSpacingPt);
  const bodyAlign = section.style.textAlign ?? "justify";
  const bodyColor =
    section.kind === "text" ? (section.contentColor ?? section.style.contentColor) : section.style.contentColor;
  const showPartPrefix = section.kind === "song";

  return editableSlides.map((slideItem, idx) => {
    const { showHeading, showBody } = resolveSlideVisibility(section, slideItem, idx);

    const isTitleOnlySlide = showHeading && !showBody;
    const rawCustomTitlePt =
      section.kind === "text"
        ? (section.titleFontSizePt ?? section.style.titleFontSizePt)
        : section.style.titleFontSizePt;
    const rawCustomTitleLinePt =
      section.kind === "text"
        ? (section.titleLineSpacingPt ?? section.style.titleLineSpacingPt)
        : section.style.titleLineSpacingPt;
    const slideHeadingTypo =
      isTitleOnlySlide && rawCustomTitlePt === undefined
        ? getTitleTypography("xlarge", 70, rawCustomTitleLinePt)
        : titleTypo;

    const rawHeading = (slideItem.heading ?? section.title).trim();
    const heading = showHeading && rawHeading ? rawHeading : undefined;
    const rawSubheading = (slideItem.subheading ?? "").trim();
    const subheading = showHeading && !showBody && slideItem.showSubheading && rawSubheading ? rawSubheading : undefined;
    const cleanedBody = slideItem.body.replace(/[ \t]+$/, "");
    const body = showBody && cleanedBody.trim() ? cleanedBody : undefined;
    const bodyPrefix = showPartPrefix && body && slideItem.bodyPrefix ? slideItem.bodyPrefix : undefined;

    return {
      id: slideItem.id || `${section.id}-${idx}`,
      kind: section.kind,
      heading,
      headingFont: titleFont,
      headingPt: slideHeadingTypo.fontSizePt,
      headingLinePt: slideHeadingTypo.lineSpacingPt,
      headingColor: titleColor,
      headingAlign: titleAlign,
      subheading,
      bodyPrefix,
      body,
      bodyFont,
      bodyPt: bodyTypo.fontSizePt,
      bodyLinePt: bodyTypo.lineSpacingPt,
      bodyColor,
      bodyAlign,
      backgroundImage: slideItem.backgroundImage,
      images: slideItem.images?.length ? slideItem.images : undefined,
      transition: slideItem.transition,
      partLabel: slideItem.partLabel,
      emptyHint:
        !heading && !body && !slideItem.backgroundImage?.url && !slideItem.images?.length ? "Slide trống" : undefined,
    };
  });
}

/**
 * Chuyển một section nội dung (kể cả dữ liệu cũ bài hát/kinh nguyện) sang một cụm slide thống nhất.
 * Ảnh chèn toàn màn không bị chuyển vì là thực thể riêng của bài trình chiếu.
 */
export function toUnifiedSlideSection(
  section: MassSection,
  song?: Song,
  aspectRatio: SlideAspectRatio = "16:9",
): Extract<MassSection, { kind: "text" }> {
  if (section.kind === "image") {
    throw new Error("Không thể chuyển ảnh chèn toàn màn thành slide nội dung.");
  }

  const slides: EditableSlideItem[] = getEffectiveEditableSlides(section, song, aspectRatio).map((slide) => {
    if (!slide.bodyPrefix?.trim()) return { ...slide, images: slide.images?.map((image) => ({ ...image })) };
    return {
      ...slide,
      body: `${slide.bodyPrefix.trim()} ${slide.body}`.trim(),
      bodyPrefix: undefined,
      images: slide.images?.map((image) => ({ ...image })),
    };
  });

  return {
    id: section.id,
    kind: "text",
    title: section.title,
    ...(section.savedSectionId ? { savedSectionId: section.savedSectionId } : {}),
    content: "",
    slides,
    ...(section.kind === "text"
      ? {
          ...(section.titleFontFamily ? { titleFontFamily: section.titleFontFamily } : {}),
          ...(section.titleFontSize ? { titleFontSize: section.titleFontSize } : {}),
          ...(section.titleFontSizePt !== undefined ? { titleFontSizePt: section.titleFontSizePt } : {}),
          ...(section.titleLineSpacingPt !== undefined ? { titleLineSpacingPt: section.titleLineSpacingPt } : {}),
          ...(section.titleAlign ? { titleAlign: section.titleAlign } : {}),
          ...(section.titleColor ? { titleColor: section.titleColor } : {}),
          ...(section.contentColor ? { contentColor: section.contentColor } : {}),
        }
      : {}),
    ...(section.themeId ? { themeId: section.themeId } : {}),
    ...(section.customTheme ? { customTheme: section.customTheme } : {}),
    style: section.style,
  };
}

/** Chuẩn hóa toàn bộ section nội dung về một cụm slide duy nhất; ảnh chèn toàn màn được giữ nguyên. */
export function unifyLegacySections(
  sections: MassSection[],
  songLookup?: Map<string, Song>,
  aspectRatio: SlideAspectRatio = "16:9",
): MassSection[] {
  return sections.map((section) => {
    if (section.kind === "image" || section.kind === "text") return section;
    if (section.kind === "song") {
      const song = songLookup?.get(section.songId);
      // Không có lời bài hát để dựng slide thì giữ nguyên dữ liệu cũ, tránh ghi đè thành slide trống.
      if (!Array.isArray(section.slides) && !song) return section;
      return toUnifiedSlideSection(section, song, aspectRatio);
    }
    return toUnifiedSlideSection(section, undefined, aspectRatio);
  });
}

/** Đếm số slide nội dung thật đang hiển thị/được xuất; ảnh chèn toàn màn bị loại khỏi tổng này. */
export function countCountedSlides(
  sections: MassSection[],
  options?: {
    songs?: Map<string, Song>;
    aspectRatio?: SlideAspectRatio;
    slidePadding?: Partial<SlidePadding> | null;
  },
): number {
  let total = 0;
  for (const section of sections) {
    if (section.kind === "image") continue;
    const song = section.kind === "song" ? options?.songs?.get(section.songId) : undefined;
    total += buildSectionSlides(
      section,
      song,
      options?.aspectRatio ?? "16:9",
      options?.slidePadding,
    ).length;
  }
  return total;
}
