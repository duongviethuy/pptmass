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
        for (const image of slide.images ?? []) {
          if (image.url) urls.push(image.url);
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
    const nextSlides = section.slides.map((slide) => {
      let nextSlide = slide;
      const replacedBg = lookup(slide.backgroundImage?.url);
      if (replacedBg && slide.backgroundImage) {
        nextSlide = { ...nextSlide, backgroundImage: { ...slide.backgroundImage, url: replacedBg } };
      }
      if (slide.images?.length) {
        const nextImages = slide.images.map((image) => {
          const replacedImage = lookup(image.url);
          return replacedImage ? { ...image, url: replacedImage } : image;
        });
        if (nextImages.some((image, idx) => image !== slide.images?.[idx])) {
          nextSlide = { ...nextSlide, images: nextImages };
        }
      }
      return nextSlide;
    });

    if (nextSlides.some((slide, idx) => slide !== section.slides?.[idx])) {
      return { ...section, slides: nextSlides };
    }
    return section;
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
  for (const sec of sections) {
    if (sec.kind === "image") continue;
    for (const slide of sec.slides ?? []) {
      const imageUrl = slide.images?.find((image) => image.url?.trim())?.url;
      if (imageUrl?.trim()) return imageUrl.trim();
    }
  }
  return null;
}
