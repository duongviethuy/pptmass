import type { MassSection } from "@/lib/pptmass-types";

/** Thu thập toàn bộ URL ảnh (ảnh chính của section Hình ảnh + ảnh nền từng slide) từ danh sách `MassSection`. */
export function collectImageUrlsFromSections(sections: MassSection[]): string[] {
  const urls: string[] = [];
  for (const section of sections) {
    if (section.kind === "image") {
      if (section.imageUrl) urls.push(section.imageUrl);
      continue;
    }
    if (section.slides) {
      for (const slide of section.slides) {
        if (slide.backgroundImage?.url) {
          urls.push(slide.backgroundImage.url);
        }
      }
    }
  }
  return urls;
}

/** Thay thế bất biến toàn bộ URL ảnh và ảnh nền trong danh sách `MassSection` theo bảng ánh xạ `urlMap`. */
export function replaceImageUrlsInSections(
  sections: MassSection[],
  urlMap: Map<string, string>,
  options?: { trim?: boolean },
): MassSection[] {
  if (urlMap.size === 0) return sections;
  const trim = Boolean(options?.trim);
  const lookup = (raw?: string) => {
    if (!raw) return undefined;
    return urlMap.get(trim ? raw.trim() : raw);
  };

  return sections.map((section) => {
    if (section.kind === "image") {
      const replaced = lookup(section.imageUrl);
      return replaced ? { ...section, imageUrl: replaced } : section;
    }

    if (!section.slides || section.slides.length === 0) return section;
    let changed = false;
    const nextSlides = section.slides.map((slide) => {
      const replaced = lookup(slide.backgroundImage?.url);
      if (!replaced || !slide.backgroundImage) return slide;
      changed = true;
      return {
        ...slide,
        backgroundImage: {
          ...slide.backgroundImage,
          url: replaced,
        },
      };
    });

    return changed ? { ...section, slides: nextSlides } : section;
  });
}

/** Tìm URL ảnh bìa đại diện đầu tiên của bài trình chiếu (ưu tiên `Ảnh bìa lễ`, rồi tới ảnh bất kỳ). */
export function findCoverImageUrl(sections: MassSection[]): string | null {
  for (const sec of sections) {
    if (sec.kind === "image" && (sec.imageCategory ?? "cover") === "cover" && sec.imageUrl?.trim()) {
      return sec.imageUrl.trim();
    }
  }
  for (const sec of sections) {
    if (sec.kind === "image" && sec.imageUrl?.trim()) {
      return sec.imageUrl.trim();
    }
  }
  return null;
}
