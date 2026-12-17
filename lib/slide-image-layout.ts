import type { SlideImageItem } from "@/lib/pptmass-types";

/** Vị trí tương thích cho ảnh cũ chưa có geometry; ảnh đơn được đặt lớn hơn ảnh trong bộ nhiều ảnh. */
export function getSlideImagePosition(
  image: SlideImageItem,
  index: number,
  totalImages = 1,
): NonNullable<SlideImageItem["position"]> {
  const normalizedPosition = normalizeSlideImagePosition(image.position);
  if (normalizedPosition) return normalizedPosition;
  if (totalImages <= 1) return { x: 30, y: 54, width: 40, height: 32 };

  const column = index % 3;
  const row = Math.floor(index / 3);
  const width = 26;
  const height = 22;
  return {
    x: Math.min(100 - width, 8 + column * 33),
    y: Math.max(0, 74 - row * 24),
    width,
    height,
  };
}

/** Giới hạn geometry ảnh vào khung slide theo phần trăm. */
export function normalizeSlideImagePosition(
  position: SlideImageItem["position"],
): SlideImageItem["position"] | undefined {
  if (!position || ![position.x, position.y, position.width, position.height].every(Number.isFinite)) return undefined;
  const width = Math.min(100, Math.max(4, position.width));
  const height = Math.min(100, Math.max(4, position.height));
  return {
    x: Math.min(100 - width, Math.max(0, position.x)),
    y: Math.min(100 - height, Math.max(0, position.y)),
    width,
    height,
  };
}
