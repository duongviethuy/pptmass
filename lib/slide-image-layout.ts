import type { SlideImageItem } from "@/lib/pptmass-types";

export type SlideImagePosition = NonNullable<SlideImageItem["position"]>;
export type SlideImageResizeCorner = "nw" | "ne" | "sw" | "se";

const MIN_IMAGE_SIDE_PCT = 4;

/** Vị trí tương thích cho ảnh cũ chưa có geometry; ảnh đơn được đặt lớn hơn ảnh trong bộ nhiều ảnh. */
export function getSlideImagePosition(
  image: SlideImageItem,
  index: number,
  totalImages = 1,
): SlideImagePosition {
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
  const width = Math.min(100, Math.max(MIN_IMAGE_SIDE_PCT, position.width));
  const height = Math.min(100, Math.max(MIN_IMAGE_SIDE_PCT, position.height));
  return {
    x: Math.min(100 - width, Math.max(0, position.x)),
    y: Math.min(100 - height, Math.max(0, position.y)),
    width,
    height,
  };
}

/**
 * Thu gọn khung ảnh (giữ nguyên tâm) sao cho khung bao ngoài trùng khít với tỉ lệ gốc của ảnh
 * trên slide có tỉ lệ `slideRatio` (width/height), không để khoảng trắng thừa và không làm méo ảnh.
 */
export function fitSlideImagePositionToRatio(
  position: SlideImagePosition,
  imageNaturalRatio: number,
  slideRatio: number,
): SlideImagePosition {
  if (
    !Number.isFinite(imageNaturalRatio) ||
    imageNaturalRatio <= 0 ||
    !Number.isFinite(slideRatio) ||
    slideRatio <= 0
  ) {
    return position;
  }

  // Tỉ lệ phần trăm (widthPct / heightPct) tương ứng với ảnh không bị méo trên slide hiện tại
  const pctRatio = imageNaturalRatio / slideRatio;
  const currentPctRatio = position.width / position.height;
  if (Math.abs(currentPctRatio - pctRatio) / pctRatio < 0.002) {
    return position;
  }

  let width: number;
  let height: number;
  if (currentPctRatio > pctRatio) {
    height = position.height;
    width = height * pctRatio;
  } else {
    width = position.width;
    height = width / pctRatio;
  }

  // Đảm bảo kích thước tối thiểu & không vượt quá 100% khung slide mà vẫn giữ nguyên pctRatio
  const minScale = Math.max(1, MIN_IMAGE_SIDE_PCT / width, MIN_IMAGE_SIDE_PCT / height);
  width *= minScale;
  height *= minScale;

  const maxScale = Math.min(1, 100 / width, 100 / height);
  width *= maxScale;
  height *= maxScale;

  const centerX = position.x + position.width / 2;
  const centerY = position.y + position.height / 2;
  const x = Math.min(100 - width, Math.max(0, centerX - width / 2));
  const y = Math.min(100 - height, Math.max(0, centerY - height / 2));

  return { x, y, width, height };
}

/**
 * Đổi kích thước ảnh từ một trong 4 góc, luôn khóa cứng tỉ lệ gốc (neo góc đối diện)
 * và chặn gọn trong biên slide [0..100] mà không bao giờ phá vỡ tỉ lệ.
 */
export function resizeSlideImageProportionally(
  startPosition: SlideImagePosition,
  corner: SlideImageResizeCorner,
  dxPct: number,
  dyPct: number,
): SlideImagePosition {
  if (!Number.isFinite(dxPct) || !Number.isFinite(dyPct)) return startPosition;
  const anchorX = corner === "nw" || corner === "sw" ? startPosition.x + startPosition.width : startPosition.x;
  const anchorY = corner === "nw" || corner === "ne" ? startPosition.y + startPosition.height : startPosition.y;

  const signedDx = corner === "nw" || corner === "sw" ? -dxPct : dxPct;
  const signedDy = corner === "nw" || corner === "ne" ? -dyPct : dyPct;

  const scaleX = (startPosition.width + signedDx) / startPosition.width;
  const scaleY = (startPosition.height + signedDy) / startPosition.height;
  const rawScale =
    Math.abs(signedDx / startPosition.width) >= Math.abs(signedDy / startPosition.height) ? scaleX : scaleY;

  const maxWidth = corner === "nw" || corner === "sw" ? anchorX : 100 - anchorX;
  const maxHeight = corner === "nw" || corner === "ne" ? anchorY : 100 - anchorY;

  const maxScale = Math.min(maxWidth / startPosition.width, maxHeight / startPosition.height);
  const minScale = Math.min(
    maxScale,
    Math.max(MIN_IMAGE_SIDE_PCT / startPosition.width, MIN_IMAGE_SIDE_PCT / startPosition.height),
  );
  const clampedScale = Math.min(maxScale, Math.max(minScale, Number.isFinite(rawScale) ? rawScale : 1));

  const width = startPosition.width * clampedScale;
  const height = startPosition.height * clampedScale;
  const x = corner === "nw" || corner === "sw" ? anchorX - width : anchorX;
  const y = corner === "nw" || corner === "ne" ? anchorY - height : anchorY;

  return {
    x: Math.min(100 - width, Math.max(0, x)),
    y: Math.min(100 - height, Math.max(0, y)),
    width,
    height,
  };
}
