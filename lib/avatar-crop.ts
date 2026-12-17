/**
 * Toán học cắt ảnh đại diện (tỉ lệ 1:1) độc lập với DOM để dễ kiểm thử và tái sử dụng.
 * Ảnh luôn phủ kín (cover) khung cắt `cropSize × cropSize` ở mức `zoom = 1`,
 * và độ lệch `(offsetX, offsetY)` luôn được kẹp trong giới hạn không hở viền.
 */

export const AVATAR_CROP_MIN_ZOOM = 1;
export const AVATAR_CROP_MAX_ZOOM = 3;
export const AVATAR_OUTPUT_SIZE = 512;

export type AvatarCropState = {
  zoom: number;
  offsetX: number;
  offsetY: number;
};

export type AvatarSourceRect = {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
};

/** Giới hạn mức zoom hợp lệ trong khoảng `[minZoom, maxZoom]`. */
export function clampAvatarZoom(
  zoom: number,
  minZoom = AVATAR_CROP_MIN_ZOOM,
  maxZoom = AVATAR_CROP_MAX_ZOOM,
): number {
  if (!Number.isFinite(zoom)) return minZoom;
  return Math.min(maxZoom, Math.max(minZoom, zoom));
}

/**
 * Tính tỉ lệ cơ bản (cover) để ảnh `naturalWidth × naturalHeight` vừa khít phủ kín
 * khung vuông `cropSize × cropSize` khi `zoom = 1`.
 */
export function computeAvatarBaseScale(
  naturalWidth: number,
  naturalHeight: number,
  cropSize: number,
): number {
  if (naturalWidth <= 0 || naturalHeight <= 0 || cropSize <= 0) {
    return 1;
  }
  return Math.max(cropSize / naturalWidth, cropSize / naturalHeight);
}

/**
 * Tính kích thước hiển thị (pixel) của ảnh trong khung cắt tại mức `zoom`.
 */
export function computeAvatarDisplayedSize(
  naturalWidth: number,
  naturalHeight: number,
  cropSize: number,
  zoom: number,
): { width: number; height: number; scale: number } {
  const safeZoom = clampAvatarZoom(zoom);
  const scale = computeAvatarBaseScale(naturalWidth, naturalHeight, cropSize) * safeZoom;
  return {
    width: naturalWidth * scale,
    height: naturalHeight * scale,
    scale,
  };
}

/**
 * Kẹp độ lệch `(offsetX, offsetY)` (tính bằng pixel trong không gian khung cắt, gốc tại tâm)
 * sao cho ảnh luôn phủ kín toàn bộ vùng cắt `cropSize × cropSize`, không bao giờ hở viền.
 */
export function clampAvatarCropOffset(
  offsetX: number,
  offsetY: number,
  naturalWidth: number,
  naturalHeight: number,
  cropSize: number,
  zoom: number,
): { offsetX: number; offsetY: number } {
  const { width, height } = computeAvatarDisplayedSize(naturalWidth, naturalHeight, cropSize, zoom);
  const maxOffsetX = Math.max(0, (width - cropSize) / 2);
  const maxOffsetY = Math.max(0, (height - cropSize) / 2);

  const safeX = Number.isFinite(offsetX) ? offsetX : 0;
  const safeY = Number.isFinite(offsetY) ? offsetY : 0;

  return {
    offsetX: Math.min(maxOffsetX, Math.max(-maxOffsetX, safeX)) || 0,
    offsetY: Math.min(maxOffsetY, Math.max(-maxOffsetY, safeY)) || 0,
  };
}

/**
 * Quy đổi khung cắt hiện tại `(cropSize, zoom, offsetX, offsetY)` sang hình chữ nhật nguồn
 * `(sx, sy, sw, sh)` trên ảnh gốc `naturalWidth × naturalHeight`.
 */
export function computeAvatarSourceRect(
  naturalWidth: number,
  naturalHeight: number,
  cropSize: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
): AvatarSourceRect {
  if (naturalWidth <= 0 || naturalHeight <= 0 || cropSize <= 0) {
    return { sx: 0, sy: 0, sw: Math.max(1, naturalWidth), sh: Math.max(1, naturalHeight) };
  }

  const { scale } = computeAvatarDisplayedSize(naturalWidth, naturalHeight, cropSize, zoom);
  const clamped = clampAvatarCropOffset(offsetX, offsetY, naturalWidth, naturalHeight, cropSize, zoom);

  const sw = Math.min(naturalWidth, cropSize / scale);
  const sh = Math.min(naturalHeight, cropSize / scale);

  // Khi ảnh dịch chuyển sang phải (+offsetX), vùng nguồn nằm lệch sang trái (-offsetX / scale)
  const rawSx = naturalWidth / 2 - sw / 2 - clamped.offsetX / scale;
  const rawSy = naturalHeight / 2 - sh / 2 - clamped.offsetY / scale;

  const sx = Math.min(Math.max(0, rawSx), Math.max(0, naturalWidth - sw));
  const sy = Math.min(Math.max(0, rawSy), Math.max(0, naturalHeight - sh));

  return { sx, sy, sw, sh };
}

/**
 * Vẽ vùng đã cắt từ `HTMLImageElement` lên canvas `outputSize × outputSize` (mặc định 512×512)
 * và xuất ra đối tượng `File` JPEG sẵn sàng gửi tới `/api/upload-image`.
 */
export async function renderCroppedAvatarFile(
  image: HTMLImageElement,
  params: {
    cropSize: number;
    zoom: number;
    offsetX: number;
    offsetY: number;
    outputSize?: number;
    quality?: number;
  },
): Promise<File> {
  const naturalWidth = image.naturalWidth || image.width;
  const naturalHeight = image.naturalHeight || image.height;
  if (naturalWidth <= 0 || naturalHeight <= 0) {
    throw new Error("Không thể đọc kích thước ảnh để cắt.");
  }

  const outputSize = params.outputSize ?? AVATAR_OUTPUT_SIZE;
  const quality = params.quality ?? 0.92;
  const { sx, sy, sw, sh } = computeAvatarSourceRect(
    naturalWidth,
    naturalHeight,
    params.cropSize,
    params.zoom,
    params.offsetX,
    params.offsetY,
  );

  const canvas = document.createElement("canvas");
  canvas.width = outputSize;
  canvas.height = outputSize;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Trình duyệt không hỗ trợ xử lý ảnh trên canvas.");
  }

  // Nền trắng cho ảnh PNG/WebP có kênh trong suốt trước khi xuất JPEG
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outputSize, outputSize);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, outputSize, outputSize);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), "image/jpeg", quality);
  });

  if (!blob) {
    throw new Error("Không thể xuất ảnh đại diện sau khi cắt.");
  }

  return new File([blob], "avatar.jpg", {
    type: "image/jpeg",
    lastModified: Date.now(),
  });
}
