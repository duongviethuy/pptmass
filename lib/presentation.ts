import type {
  CustomSlideTheme,
  Mass,
  MassThemeId,
  SectionKind,
  SlideAspectRatio,
  SlidePadding,
  Song,
} from "@/lib/pptmass-types";
import {
  buildSectionSlides,
  normalizeSlidePadding,
  resolveEffectiveSectionTheme,
  type SlidePreviewItem,
} from "@/lib/slide-utils";

export type PresentationStartFrom = "current" | "beginning";
export type PresentationDisplayMode = "fullscreen" | "presenter";

export type PresentationSlide = {
  globalIndex: number;
  id: string;
  sectionId: string;
  sectionTitle: string;
  sectionKind: SectionKind;
  slideIndexInSection: number;
  sectionSlideCount: number;
  /** Ảnh chèn toàn màn: có mặt trong trình chiếu nhưng không tính vào số slide nội dung. */
  isImageInsert?: boolean;
  /** Số thứ tự slide nội dung (1-based), không tăng cho ảnh chèn đặc biệt. */
  countedIndex?: number;
  themeId: MassThemeId;
  customTheme?: CustomSlideTheme;
  preview: SlidePreviewItem;
};

export type PresentationSectionSummary = {
  sectionId: string;
  title: string;
  kind: SectionKind;
  startIndex: number;
  slideCount: number;
  countedSlideCount: number;
  isImageInsert?: boolean;
};

export type PresentationDeck = {
  title: string;
  celebrationDate: string;
  aspectRatio: SlideAspectRatio;
  slidePadding?: SlidePadding;
  countedSlideCount: number;
  slides: PresentationSlide[];
  sections: PresentationSectionSummary[];
};

export type PresentationMessage =
  | { type: "AUDIENCE_READY"; sessionId: string }
  | {
      type: "SYNC_DECK";
      sessionId: string;
      deck: PresentationDeck;
      currentIndex: number;
    }
  | {
      type: "SET_STATE";
      sessionId: string;
      currentIndex: number;
    }
  | { type: "REQUEST_NAV"; sessionId: string; delta: number }
  | { type: "AUDIENCE_CLOSED"; sessionId: string }
  | { type: "END_SESSION"; sessionId: string };

export function getPresentationChannelName(sessionId: string): string {
  return `pptmass-present-${sessionId}`;
}

/**
 * Biên dịch toàn bộ các section của bài Thánh lễ thành một bộ slide hoàn chỉnh, phẳng,
 * tự chứa đủ giao diện/màu sắc/font chữ/ảnh nền để trình chiếu tức thì không cần tính lại.
 */
export function buildPresentationDeck(mass: Mass, songLookup: Map<string, Song>): PresentationDeck {
  const slides: PresentationSlide[] = [];
  const sections: PresentationSectionSummary[] = [];
  let countedSlideCount = 0;

  const slidePadding = normalizeSlidePadding(mass.slidePadding);

  for (const section of mass.sections) {
    const linkedSong = section.kind === "song" ? songLookup.get(section.songId) : undefined;
    const previews = buildSectionSlides(section, linkedSong, mass.aspectRatio, slidePadding);
    const startIndex = slides.length;

    // Section Hình ảnh luôn độc lập trên nền trắng trung tính (không bị ảnh hưởng bởi theme chữ)
    const { themeId: effectiveThemeId, customTheme: effectiveCustomTheme } = resolveEffectiveSectionTheme(
      section,
      mass.themeId,
      mass.customTheme,
    );

    let sectionCountedCount = 0;
    previews.forEach((preview, slideIndexInSection) => {
      const isImageInsert = section.kind === "image";
      const countedIndex = isImageInsert ? undefined : ++countedSlideCount;
      if (!isImageInsert) sectionCountedCount += 1;
      slides.push({
        globalIndex: slides.length,
        id: `${section.id}::${preview.id || slideIndexInSection}`,
        sectionId: section.id,
        sectionTitle: section.title || "Chưa đặt tiêu đề",
        sectionKind: section.kind,
        slideIndexInSection,
        sectionSlideCount: previews.length,
        isImageInsert,
        countedIndex,
        themeId: effectiveThemeId,
        customTheme: effectiveCustomTheme,
        preview,
      });
    });

    if (previews.length > 0) {
      sections.push({
        sectionId: section.id,
        title: section.title || "Chưa đặt tiêu đề",
        kind: section.kind,
        startIndex,
        slideCount: previews.length,
        countedSlideCount: sectionCountedCount,
        isImageInsert: section.kind === "image",
      });
    }
  }

  return {
    title: mass.title.trim() || "Trình chiếu Thánh lễ",
    celebrationDate: mass.celebrationDate ?? "",
    aspectRatio: mass.aspectRatio,
    slidePadding,
    countedSlideCount,
    slides,
    sections,
  };
}

/** Tìm vị trí slide toàn cục (0-based) tương ứng với section và trang đang chọn trong trình soạn thảo. */
export function findGlobalSlideIndex(
  deck: PresentationDeck,
  sectionId: string | undefined,
  slideIndexInSection = 0,
): number {
  if (deck.slides.length === 0) return 0;
  if (!sectionId) return 0;

  const summary = deck.sections.find((item) => item.sectionId === sectionId);
  if (!summary || summary.slideCount === 0) return 0;

  const clampedInSection = Math.min(Math.max(0, slideIndexInSection), summary.slideCount - 1);
  return Math.min(summary.startIndex + clampedInSection, deck.slides.length - 1);
}
