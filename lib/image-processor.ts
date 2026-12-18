import sharp, { type Metadata } from "sharp";

export const IMAGE_ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

/** Giới hạn tệp ảnh đầu vào tối đa 15MB (cho phép tải ảnh gốc độ phân giải cao từ máy ảnh/Canva rồi nén xuống < 1MB). */
export const IMAGE_MAX_INPUT_BYTES = 15 * 1024 * 1024;
/** Đích dung lượng đầu ra nghiêm ngặt: luôn dưới 1MB (mặc định 980 KB để mọi hệ đo đều hiển thị < 1 MB). */
export const IMAGE_DEFAULT_MAX_OUTPUT_BYTES = 980 * 1024;
/** Chuẩn độ phân giải Full HD 16:9 giữ nguyên sắc nét khi chiếu máy chiếu & xuất PowerPoint. */
export const IMAGE_FULL_HD_MAX_WIDTH = 1920;
export const IMAGE_FULL_HD_MAX_HEIGHT = 1080;
/** Chống tấn công pixel-bomb (ảnh khai báo kích thước cực lớn gây tràn RAM). */
const MAX_INPUT_PIXELS = 100_000_000;

export type ImageOutputFormat = "jpeg" | "png" | "webp";

export type CompressImageOptions = {
  /** Dung lượng mục tiêu tối đa (bytes). Mặc định 980 KB (< 1MB). */
  maxBytes?: number;
  /** Chiều rộng tối đa (mặc định 1920px - Full HD). */
  maxWidth?: number;
  /** Chiều cao tối đa (mặc định 1080px - Full HD). */
  maxHeight?: number;
  /**
   * Giữ kênh trong suốt (PNG/WebP) nếu ảnh có alpha.
   * Mặc định `false`: luôn chuyển đổi tất cả hình ảnh sang chuẩn `.jpg` (MozJPEG) để đồng nhất và tối ưu dung lượng.
   */
  preserveTransparency?: boolean;
  /** Cho phép chuyển sang WebP khi `preserveTransparency: true` hoặc khi cần dự phòng nén cực đoan. Mặc định `false` để giữ chuẩn JPEG. */
  allowWebpFallback?: boolean;
};

export type CompressedImageResult = {
  buffer: Buffer;
  format: ImageOutputFormat;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  extension: "jpg" | "png" | "webp";
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
  quality: number;
  hasTransparency: boolean;
  wasResized: boolean;
};

export class ImageValidationError extends Error {
  readonly code: "EMPTY" | "TOO_LARGE" | "UNSUPPORTED_FORMAT" | "CORRUPT" | "DIMENSION_INVALID";

  constructor(code: ImageValidationError["code"], message: string) {
    super(message);
    this.name = "ImageValidationError";
    this.code = code;
  }
}

const FORMAT_META: Record<ImageOutputFormat, { contentType: CompressedImageResult["contentType"]; extension: CompressedImageResult["extension"] }> = {
  jpeg: { contentType: "image/jpeg", extension: "jpg" },
  png: { contentType: "image/png", extension: "png" },
  webp: { contentType: "image/webp", extension: "webp" },
};

/**
 * Kiểm tra chữ ký nhị phân (Magic Bytes) thực tế ở đầu tệp ảnh trước khi đưa vào bộ giải mã gốc.
 * Chặn đứng các tệp giả mạo phần mở rộng/MIME (SVG chứa XSS, HTML, PDF, EXE...).
 */
export function detectImageMagicSignature(
  buf: Buffer | Uint8Array,
): "jpeg" | "png" | "gif" | "webp" | "avif" | null {
  if (buf.byteLength < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "png";
  }

  // GIF87a / GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return "gif";
  }

  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return "webp";
  }

  // ISO BMFF (AVIF / HEIF): bytes 4..7 == "ftyp" và major brand thuộc avif/avis/mif1/heic
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    const brand = String.fromCharCode(buf[8], buf[9], buf[10], buf[11]).toLowerCase();
    if (brand === "avif" || brand === "avis" || brand === "mif1" || brand === "heic" || brand === "heix") {
      return "avif";
    }
  }

  return null;
}

/**
 * Kiểm tra xem ảnh có thực sự chứa điểm ảnh trong suốt hay không.
 * Rất nhiều ảnh PNG xuất từ Canva/Photoshop khai báo `hasAlpha = true` nhưng mọi pixel đều đục (alpha = 255);
 * phát hiện chính xác giúp chuyển sang MozJPEG/WebP giảm 70–90% dung lượng mà không mất bất kỳ chi tiết nào.
 */
async function detectRealTransparency(rawAlphaBuffer: Buffer): Promise<boolean> {
  const { data, info } = await sharp(rawAlphaBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (info.channels < 4) return false;
  // Quét mẫu đủ dày trên toàn khung hình (tối đa ~60.000 điểm ảnh, chạy < 2ms)
  const pixelCount = info.width * info.height;
  const stridePixels = Math.max(1, Math.floor(pixelCount / 60_000));
  const strideBytes = stridePixels * 4;

  for (let i = 3; i < data.length; i += strideBytes) {
    if (data[i] < 250) {
      return true;
    }
  }
  return false;
}

/** Mã hóa MozJPEG chất lượng cao nhất với trellis quantisation + progressive scans. */
async function encodeMozJpeg(basePngBuffer: Buffer, quality: number, flattenBg = false): Promise<Buffer> {
  let pipeline = sharp(basePngBuffer);
  if (flattenBg) {
    pipeline = pipeline.flatten({ background: { r: 255, g: 255, b: 255 } });
  }
  return pipeline
    .jpeg({
      quality,
      mozjpeg: true,
      progressive: true,
      chromaSubsampling: quality >= 88 ? "4:4:4" : "4:2:0",
      trellisQuantisation: true,
      overshootDeringing: true,
      optimizeScans: true,
    })
    .toBuffer();
}

/** Mã hóa WebP tối ưu nén cao (hỗ trợ cả ảnh đục lẫn ảnh có nền trong suốt alpha). */
async function encodeWebp(basePngBuffer: Buffer, quality: number, hasAlpha: boolean): Promise<Buffer> {
  return sharp(basePngBuffer)
    .webp({
      quality,
      alphaQuality: hasAlpha ? Math.min(95, quality + 8) : 100,
      effort: 5,
      smartSubsample: true,
    })
    .toBuffer();
}

/**
 * Tìm kiếm nhị phân (binary search) mức chất lượng CAO NHẤT trong `[minQ, maxQ]`
 * sao cho dung lượng sau nén `<= maxBytes`. Luôn ưu tiên chất lượng cao nhất có thể trong ngân sách.
 */
async function binarySearchMaxQuality(
  encode: (quality: number) => Promise<Buffer>,
  minQ: number,
  maxQ: number,
  maxBytes: number,
): Promise<{ buffer: Buffer; quality: number } | null> {
  // Nhánh nhanh: thử mức chất lượng cao nhất trước — phần lớn ảnh Full HD chỉ cần đúng 1 lần nén
  const topBuf = await encode(maxQ);
  if (topBuf.byteLength <= maxBytes) {
    return { buffer: topBuf, quality: maxQ };
  }

  // Kiểm tra chặn dưới: nếu ngay cả minQ vẫn vượt ngưỡng thì dừng sớm không tốn CPU
  const floorBuf = await encode(minQ);
  if (floorBuf.byteLength > maxBytes) {
    return null;
  }

  let best: { buffer: Buffer; quality: number } = { buffer: floorBuf, quality: minQ };
  let low = minQ + 1;
  let high = maxQ - 1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const candidate = await encode(mid);
    if (candidate.byteLength <= maxBytes) {
      best = { buffer: candidate, quality: mid };
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return best;
}

/**
 * Module kiểm tra hợp lệ và nén hình ảnh chuẩn Full HD (`1920×1080`) dưới 1MB:
 * 1. Xác thực định dạng thật bằng bộ giải mã libvips (không tin mù MIME header), tự xoay theo EXIF, chuẩn hóa màu sRGB.
 * 2. Chuẩn hóa kích thước tối đa Full HD (`1920×1080`, giữ nguyên tỷ lệ khung hình, không phóng to ảnh nhỏ).
 * 3. Tự phát hiện ảnh có nền trong suốt thực sự hay không để chọn bộ mã hóa tối ưu:
 *    - Ảnh đục (ảnh bìa, ảnh nền): ưu tiên MozJPEG (tìm kiếm nhị phân chất lượng cao nhất ≤ 1MB, mặc định Q=90),
 *      chỉ chuyển sang WebP khi ảnh quá phức tạp để vẫn giữ trọn độ phân giải Full HD.
 *    - Ảnh trong suốt (logo, khung trang trí): giữ PNG lossless nếu ≤ 1MB, nếu lớn hơn chuyển sang WebP alpha Full HD.
 * 4. Tầng dự phòng cuối (chỉ kích hoạt với ảnh nhiễu nhân tạo cực đoan): giảm nhẹ kích thước theo bậc nhỏ cho tới khi ≤ 1MB.
 */
export async function validateAndCompressImage(
  input: Buffer | Uint8Array,
  options?: CompressImageOptions,
): Promise<CompressedImageResult> {
  const inputBuffer = Buffer.isBuffer(input) ? input : Buffer.from(input);
  const originalBytes = inputBuffer.byteLength;

  if (originalBytes === 0) {
    throw new ImageValidationError("EMPTY", "Tệp hình ảnh bị rỗng.");
  }
  if (originalBytes > IMAGE_MAX_INPUT_BYTES) {
    throw new ImageValidationError("TOO_LARGE", "Ảnh gốc vượt quá giới hạn tối đa 15MB. Vui lòng chọn ảnh nhẹ hơn.");
  }

  if (!detectImageMagicSignature(inputBuffer)) {
    throw new ImageValidationError(
      "UNSUPPORTED_FORMAT",
      "Định dạng tệp thực tế không hợp lệ. Chỉ chấp nhận ảnh JPG, PNG, WebP, GIF hoặc AVIF thật.",
    );
  }

  const maxBytes = Math.max(64 * 1024, Math.round(options?.maxBytes ?? IMAGE_DEFAULT_MAX_OUTPUT_BYTES));
  const maxWidth = Math.max(320, Math.round(options?.maxWidth ?? IMAGE_FULL_HD_MAX_WIDTH));
  const maxHeight = Math.max(240, Math.round(options?.maxHeight ?? IMAGE_FULL_HD_MAX_HEIGHT));
  const preserveTransparency = options?.preserveTransparency === true;
  const allowWebpFallback = options?.allowWebpFallback === true;

  let meta: Metadata;
  try {
    meta = await sharp(inputBuffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch {
    throw new ImageValidationError("CORRUPT", "Tệp tải lên không phải hình ảnh hợp lệ hoặc đã bị hỏng.");
  }

  const supportedSharpFormats = new Set(["jpeg", "png", "webp", "gif", "avif", "heif", "tiff"]);
  if (!meta.format || !supportedSharpFormats.has(meta.format)) {
    throw new ImageValidationError("UNSUPPORTED_FORMAT", "Chỉ hỗ trợ định dạng ảnh JPG, PNG, WebP hoặc GIF.");
  }

  if (!meta.width || !meta.height || meta.width <= 0 || meta.height <= 0) {
    throw new ImageValidationError("DIMENSION_INVALID", "Không thể đọc kích thước của hình ảnh này.");
  }

  // Tính kích thước gốc sau khi xoay EXIF (orientation 5..8 hoán đổi rộng/cao)
  const isRotated90 = typeof meta.orientation === "number" && meta.orientation >= 5 && meta.orientation <= 8;
  const originalWidth = isRotated90 ? meta.height : meta.width;
  const originalHeight = isRotated90 ? meta.width : meta.height;

  // Chuẩn hóa 1 lần sang buffer trung gian Full HD sRGB (giải mã 1 lần, thử nén cực nhanh)
  const normalized = await sharp(inputBuffer, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .toColorspace("srgb")
    .resize({
      width: maxWidth,
      height: maxHeight,
      fit: "inside",
      withoutEnlargement: true,
      kernel: sharp.kernel.lanczos3,
    })
    .png({ compressionLevel: 1 })
    .toBuffer({ resolveWithObject: true });

  const fullHdBuffer = normalized.data;
  const targetWidth = normalized.info.width;
  const targetHeight = normalized.info.height;
  const wasResized = targetWidth < originalWidth || targetHeight < originalHeight;

  const maybeHasAlpha = Boolean(
    meta.hasAlpha && (meta.format === "png" || meta.format === "webp" || meta.format === "gif" || meta.format === "heif"),
  );
  const hasTransparency = preserveTransparency && maybeHasAlpha ? await detectRealTransparency(fullHdBuffer) : false;

  const finalize = (
    buffer: Buffer,
    format: ImageOutputFormat,
    quality: number,
    width: number,
    height: number,
  ): CompressedImageResult => {
    const compressedBytes = buffer.byteLength;
    const savedPercent =
      originalBytes > 0 ? Math.max(0, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100)) : 0;
    const fmt = FORMAT_META[format];
    return {
      buffer,
      format,
      contentType: fmt.contentType,
      extension: fmt.extension,
      width,
      height,
      originalWidth,
      originalHeight,
      originalBytes,
      compressedBytes,
      savedPercent,
      quality,
      hasTransparency,
      wasResized: width < originalWidth || height < originalHeight || wasResized,
    };
  };

  // === NHÁNH 1: ẢNH CÓ NỀN TRONG SUỐT THỰC SỰ ===
  if (hasTransparency) {
    // 1a. Thử giữ PNG nén cao không mất nét ở đúng Full HD
    const losslessPng = await sharp(fullHdBuffer)
      .png({ compressionLevel: 9, adaptiveFiltering: true, effort: 8 })
      .toBuffer();
    if (losslessPng.byteLength <= maxBytes) {
      return finalize(losslessPng, "png", 100, targetWidth, targetHeight);
    }

    // 1b. Dùng WebP có kênh alpha (nén nhẹ hơn PNG 3–6 lần, giữ nguyên 100% độ phân giải Full HD & viền trong suốt mượt)
    if (allowWebpFallback) {
      const webpAlpha = await binarySearchMaxQuality(
        (q) => encodeWebp(fullHdBuffer, q, true),
        62,
        92,
        maxBytes,
      );
      if (webpAlpha) {
        return finalize(webpAlpha.buffer, "webp", webpAlpha.quality, targetWidth, targetHeight);
      }
    }

    // 1c. Thử PNG bảng màu 256 (palette quantization) ở Full HD
    const palettePng = await sharp(fullHdBuffer)
      .png({ palette: true, quality: 85, compressionLevel: 9, effort: 8 })
      .toBuffer();
    if (palettePng.byteLength <= maxBytes) {
      return finalize(palettePng, "png", 85, targetWidth, targetHeight);
    }
  } else {
    // === NHÁNH 2: MẶC ĐỊNH CHUYỂN VỀ JPEG (MOZJPEG FULL HD < 1MB) ===
    // 2a. Tìm kiếm nhị phân chất lượng MozJPEG cao nhất (55..90) ở đúng độ phân giải Full HD
    const mozJpeg = await binarySearchMaxQuality(
      (q) => encodeMozJpeg(fullHdBuffer, q, maybeHasAlpha),
      55,
      90,
      maxBytes,
    );
    if (mozJpeg) {
      return finalize(mozJpeg.buffer, "jpeg", mozJpeg.quality, targetWidth, targetHeight);
    }

    // 2b. Chỉ chuyển sang WebP nếu người gọi bật tường minh `allowWebpFallback: true`
    if (allowWebpFallback) {
      const webpBest = await binarySearchMaxQuality(
        (q) => encodeWebp(fullHdBuffer, q, false),
        58,
        88,
        maxBytes,
      );
      if (webpBest) {
        return finalize(webpBest.buffer, "webp", webpBest.quality, targetWidth, targetHeight);
      }
    }
  }

  // === NHÁNH 3: DỰ PHÒNG CỰC ĐOAN (chỉ gặp ở ảnh nhiễu trắng/pixel ngẫu nhiên 1920×1080) ===
  const fallbackScales = [0.9, 0.8, 0.7, 0.6];
  for (const scale of fallbackScales) {
    const scaled = await sharp(fullHdBuffer)
      .resize({
        width: Math.max(320, Math.round(targetWidth * scale)),
        height: Math.max(240, Math.round(targetHeight * scale)),
        fit: "inside",
        withoutEnlargement: true,
        kernel: sharp.kernel.lanczos3,
      })
      .png({ compressionLevel: 1 })
      .toBuffer({ resolveWithObject: true });

    const candidate = allowWebpFallback
      ? await binarySearchMaxQuality((q) => encodeWebp(scaled.data, q, hasTransparency), 50, 82, maxBytes)
      : await binarySearchMaxQuality((q) => encodeMozJpeg(scaled.data, q, maybeHasAlpha), 45, 82, maxBytes);

    if (candidate) {
      return finalize(
        candidate.buffer,
        allowWebpFallback ? "webp" : "jpeg",
        candidate.quality,
        scaled.info.width,
        scaled.info.height,
      );
    }
  }

  // Tối thiểu tuyệt đối (luôn trả về định dạng mặc định JPEG nếu không bật WebP fallback)
  const finalBuf = allowWebpFallback
    ? await encodeWebp(fullHdBuffer, 45, hasTransparency)
    : await encodeMozJpeg(fullHdBuffer, 42, maybeHasAlpha);
  return finalize(finalBuf, allowWebpFallback ? "webp" : "jpeg", allowWebpFallback ? 45 : 42, targetWidth, targetHeight);
}
