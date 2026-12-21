import { createHash } from "node:crypto";

import * as mupdf from "mupdf";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";

export const MAX_PDF_UPLOAD_BYTES = 30 * 1024 * 1024; // 30MB đầu vào tối đa
export const MAX_PDF_PAGES = 30;
/** Ngân sách dung lượng mục tiêu cho mỗi trang PDF sau khi nén: 180 KB/trang. */
export const PDF_TARGET_BYTES_PER_PAGE = 180 * 1024;
/** Trần mềm tự chấp nhận cho mỗi trang PDF sau khi nén (350 KB/trang, giữ nốt nhạc sắc nét). */
export const PDF_SOFT_CAP_BYTES_PER_PAGE = 350 * 1024;
/** Trần cứng tối đa cho 1 tệp PDF sau nén (8 MB). Vượt trần cứng sẽ bị từ chối rõ ràng. */
export const PDF_HARD_MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
/** Sàn độ phân giải tối thiểu khi buộc phải rasterize trang scan: 200 PPI để nốt nhạc & dấu hóa rõ nét. */
export const PDF_MIN_RASTER_PPI = 200;
/** Chuẩn độ phân giải in ấn A4 300 PPI (2480 × 3508 px). */
export const PDF_TARGET_PPI = 300;
export const PDF_MAX_A4_WIDTH_PX = 2480;
export const PDF_MAX_A4_HEIGHT_PX = 3508;

export type PdfContentClass = "vector" | "scanned-grayscale" | "scanned-color" | "mixed";

export type PdfValidationFailureCode =
  | "empty"
  | "too_large"
  | "invalid_header"
  | "encrypted"
  | "corrupted"
  | "no_pages"
  | "too_many_pages";

export type PdfValidationResult =
  | {
      valid: true;
      pageCount: number;
      originalBytes: number;
      maxBudgetBytes: number;
      pages: { widthPt: number; heightPt: number }[];
    }
  | {
      valid: false;
      code: PdfValidationFailureCode;
      message: string;
    };

export type PdfCompressionResult = {
  buffer: Buffer;
  pageCount: number;
  originalBytes: number;
  compressedBytes: number;
  maxBudgetBytes: number;
  softCapBytes: number;
  hardMaxBytes: number;
  pdfClass: PdfContentClass;
  strategy: "original" | "lossless-repack" | "raster-300ppi" | "raster-adaptive";
  appliedPpi: number;
  appliedQuality?: number;
  withinBudget: boolean;
  withinSoftCap: boolean;
  withinHardLimit: boolean;
  sha256: string;
  sourceSha256: string;
  peakMemoryEstimateBytes: number;
};

/** Kiểm tra nhanh chữ ký nhị phân `%PDF-` trong 1024 byte đầu tiên. */
function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 1024);
  const head = Buffer.from(bytes.subarray(0, limit)).toString("latin1");
  return /%PDF-\d\.\d/.test(head);
}

/** Kiểm tra dấu kết thúc `%%EOF` ở cuối tệp để phát hiện PDF tải dở / bị cắt cụt. */
function hasPdfEofMarker(bytes: Uint8Array): boolean {
  const start = Math.max(0, bytes.length - 4096);
  const tail = Buffer.from(bytes.subarray(start)).toString("latin1");
  return tail.includes("%%EOF");
}

/**
 * Kiểm tra tính khả dụng của tệp PDF trước khi nén & lưu trữ:
 * - Định dạng nhị phân chuẩn (%PDF- & %%EOF), không quá 30MB.
 * - Không bị khóa mật khẩu / mã hóa.
 * - Đọc được toàn bộ cấu trúc trang (1–30 trang), không hỏng/lỗi luồng dữ liệu.
 */
export async function validatePdfBuffer(input: Buffer | Uint8Array): Promise<PdfValidationResult> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);

  if (bytes.byteLength === 0) {
    return { valid: false, code: "empty", message: "Tệp PDF rỗng, không có dữ liệu." };
  }
  if (bytes.byteLength > MAX_PDF_UPLOAD_BYTES) {
    return {
      valid: false,
      code: "too_large",
      message: "Tệp PDF vượt quá dung lượng tải lên tối đa (30MB).",
    };
  }
  if (!hasPdfMagicHeader(bytes)) {
    return {
      valid: false,
      code: "invalid_header",
      message: "Tệp này không phải định dạng PDF hợp lệ. Vui lòng chọn đúng tệp .pdf.",
    };
  }

  let doc: mupdf.Document | null = null;
  mupdf.setLog({ error: () => {}, warning: () => {} });
  try {
    doc = mupdf.Document.openDocument(bytes, "application/pdf");
    if (!doc.isPDF()) {
      return {
        valid: false,
        code: "invalid_header",
        message: "Tệp này không phải tài liệu PDF hợp lệ.",
      };
    }

    if (doc.needsPassword()) {
      return {
        valid: false,
        code: "encrypted",
        message: "Tệp PDF đang được bảo vệ bằng mật khẩu. Vui lòng gỡ mật khẩu trước khi tải lên.",
      };
    }

    const pageCount = doc.countPages();
    if (pageCount <= 0) {
      // Phân biệt PDF hỏng nặng (MuPDF repair về 0 trang) với PDF rỗng hợp lệ
      await PDFDocument.load(bytes, { ignoreEncryption: false });
      return { valid: false, code: "no_pages", message: "Tệp PDF không có trang nào." };
    }
    if (pageCount > MAX_PDF_PAGES) {
      return {
        valid: false,
        code: "too_many_pages",
        message: `Tệp PDF có ${pageCount} trang (tối đa cho phép ${MAX_PDF_PAGES} trang mỗi bài hát).`,
      };
    }

    const pages: { widthPt: number; heightPt: number }[] = [];
    for (let i = 0; i < pageCount; i += 1) {
      const page = doc.loadPage(i);
      try {
        const [x0, y0, x1, y1] = page.getBounds();
        const widthPt = Math.abs(x1 - x0);
        const heightPt = Math.abs(y1 - y0);
        if (!Number.isFinite(widthPt) || !Number.isFinite(heightPt) || widthPt < 10 || heightPt < 10) {
          return {
            valid: false,
            code: "corrupted",
            message: `Trang ${i + 1} của tệp PDF bị lỗi kích thước hoặc không thể hiển thị.`,
          };
        }
        pages.push({ widthPt, heightPt });
      } finally {
        page.destroy();
      }
    }

    // Kiểm tra chéo thêm bằng pdf-lib (bắt lỗi cấu trúc/mã hóa nếu có)
    if (!hasPdfEofMarker(bytes)) {
      await PDFDocument.load(bytes, { ignoreEncryption: false });
    }

    return {
      valid: true,
      pageCount,
      originalBytes: bytes.byteLength,
      maxBudgetBytes: pageCount * PDF_TARGET_BYTES_PER_PAGE,
      pages,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : "";
    if (msg.includes("encrypt") || msg.includes("password")) {
      return {
        valid: false,
        code: "encrypted",
        message: "Tệp PDF bị khóa mật khẩu hoặc mã hóa không hỗ trợ. Vui lòng gỡ khóa trước khi tải lên.",
      };
    }
    return {
      valid: false,
      code: "corrupted",
      message: "Không thể đọc được tệp PDF này (có thể tệp bị hỏng). Vui lòng kiểm tra lại tệp.",
    };
  } finally {
    doc?.destroy();
  }
}

/**
 * Phát hiện trang nhạc đen trắng / xám (tờ nhạc phổ thông) bằng lấy mẫu pixel nhanh:
 * nếu >= 98% pixel có sai lệch R/G/B <= 18 thì mã hóa Grayscale giúp giảm ~35-45% dung lượng mà giữ nét 300 PPI.
 */
function isNearGrayscaleRgb(pixels: Uint8ClampedArray, width: number, height: number): boolean {
  const totalPixels = width * height;
  if (totalPixels === 0) return true;

  const sampleStep = Math.max(1, Math.floor(totalPixels / 12000));
  let sampled = 0;
  let colored = 0;

  for (let p = 0; p < totalPixels; p += sampleStep) {
    const idx = p * 3;
    const r = pixels[idx];
    const g = pixels[idx + 1];
    const b = pixels[idx + 2];
    const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
    sampled += 1;
    if (maxDiff > 18) {
      colored += 1;
    }
  }

  return sampled === 0 || colored / sampled < 0.02;
}

/** Tính kích thước mục tiêu (pixel) theo PPI và trần A4 300 PPI (2480 × 3508 px). */
function computePageTargetScale(widthPt: number, heightPt: number, targetPpi: number): number {
  const baseScale = targetPpi / 72;
  const isLandscape = widthPt > heightPt;
  const maxW = isLandscape ? PDF_MAX_A4_HEIGHT_PX : PDF_MAX_A4_WIDTH_PX;
  const maxH = isLandscape ? PDF_MAX_A4_WIDTH_PX : PDF_MAX_A4_HEIGHT_PX;

  const maxScaleW = maxW / widthPt;
  const maxScaleH = maxH / heightPt;
  return Math.min(baseScale, maxScaleW, maxScaleH);
}

async function encodeRenderedPageToJpeg(
  rgbBuffer: Buffer,
  width: number,
  height: number,
  grayscale: boolean,
  quality: number,
  scaleFactor = 1,
): Promise<Buffer> {
  let pipeline = sharp(rgbBuffer, { raw: { width, height, channels: 3 } });

  if (scaleFactor < 0.995) {
    const nextW = Math.max(120, Math.round(width * scaleFactor));
    const nextH = Math.max(120, Math.round(height * scaleFactor));
    pipeline = pipeline.resize({ width: nextW, height: nextH, fit: "inside", kernel: sharp.kernel.lanczos3 });
  }

  if (grayscale) {
    // Chuẩn hóa nhẹ độ tương phản cho tờ nhạc scan đen trắng để khuông nhạc sắc nét hơn
    pipeline = pipeline.grayscale().normalise({ lower: 1, upper: 99 });
  }

  return pipeline
    .jpeg({
      quality,
      mozjpeg: true,
      progressive: false,
      chromaSubsampling: grayscale ? "4:4:4" : "4:2:0",
    })
    .toBuffer();
}

async function assembleJpegsToPdf(
  pages: { widthPt: number; heightPt: number; jpeg: Buffer }[],
): Promise<Buffer> {
  const outDoc = await PDFDocument.create();
  for (const item of pages) {
    const embedded = await outDoc.embedJpg(item.jpeg);
    const pdfPage = outDoc.addPage([item.widthPt, item.heightPt]);
    pdfPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: item.widthPt,
      height: item.heightPt,
    });
  }
  const saved = await outDoc.save({ useObjectStreams: true });
  return Buffer.from(saved);
}

/**
 * Xác thực & nén PDF bản nhạc theo hướng bảo toàn vector & giới hạn bộ nhớ chặt chẽ:
 * 1) Kiểm tra toàn diện PDF có khả dụng không (`validatePdfBuffer`).
 * 2) Thử nén không mất dữ liệu (`useObjectStreams`). Nếu <= trần mềm (350 KB/trang) và <= trần cứng (8 MB)
 *    thì GIỮ NGUYÊN 100% vector để nốt nhạc, lời và dấu hóa luôn sắc nét tuyệt đối khi xem & in.
 * 3) Nếu vượt ngưỡng: xử lý tuần tự từng trang (tối đa 1 buffer RGB trong RAM tại một thời điểm,
 *    hủy ngay `pixmap` sau khi mã hóa JPEG) với sàn tối thiểu 200 PPI (không làm mờ nốt nhạc).
 */
export async function compressPdfForStorage(input: Buffer | Uint8Array): Promise<PdfCompressionResult> {
  const validation = await validatePdfBuffer(input);
  if (!validation.valid) {
    throw new Error(validation.message);
  }

  const originalBuf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  const sourceSha256 = createHash("sha256").update(originalBuf).digest("hex");
  const { pageCount, maxBudgetBytes, pages: pageDims } = validation;
  const softCapBytes = Math.min(PDF_HARD_MAX_OUTPUT_BYTES, pageCount * PDF_SOFT_CAP_BYTES_PER_PAGE);
  const hardMaxBytes = PDF_HARD_MAX_OUTPUT_BYTES;

  // Bước 1: Nén không mất dữ liệu (object streams) — bảo toàn 100% vector
  let losslessBuf = originalBuf;
  let usedRepack = false;
  let pdfClass: PdfContentClass = "vector";
  try {
    const parsed = await PDFDocument.load(originalBuf, { ignoreEncryption: false });
    parsed.setTitle("");
    parsed.setAuthor("");
    parsed.setSubject("");
    parsed.setKeywords([]);
    parsed.setProducer("Pptmass PDF Optimizer");
    const repacked = Buffer.from(await parsed.save({ useObjectStreams: true }));
    if (repacked.byteLength < originalBuf.byteLength) {
      losslessBuf = repacked;
      usedRepack = true;
    }
  } catch {
    // Nếu pdf-lib không repack được một số PDF cũ, chuyển sang bước tối ưu trang scan nếu vượt ngưỡng
  }

  // Phát hiện nhanh phân loại nội dung PDF (vector vs scan vs mixed) mà không giữ RGB lâu trong RAM
  const classifyDoc = mupdf.Document.openDocument(originalBuf, "application/pdf");
  let vectorPages = 0;
  let scannedPages = 0;
  let colorPages = 0;
  try {
    for (let i = 0; i < pageCount; i += 1) {
      const page = classifyDoc.loadPage(i);
      try {
        const text = page.toStructuredText("").asText().trim();
        const hasVectorText = text.length > 20;
        if (hasVectorText) {
          vectorPages += 1;
        } else {
          scannedPages += 1;
          const thumb = page.toPixmap(mupdf.Matrix.scale(0.35, 0.35), mupdf.ColorSpace.DeviceRGB, false);
          try {
            const isGray = isNearGrayscaleRgb(thumb.getPixels(), thumb.getWidth(), thumb.getHeight());
            if (!isGray) colorPages += 1;
          } finally {
            thumb.destroy();
          }
        }
      } finally {
        page.destroy();
      }
    }
  } finally {
    classifyDoc.destroy();
  }

  if (scannedPages === 0) {
    pdfClass = "vector";
  } else if (vectorPages === 0) {
    pdfClass = colorPages > 0 ? "scanned-color" : "scanned-grayscale";
  } else {
    pdfClass = "mixed";
  }

  const finalize = (
    buffer: Buffer,
    strategy: PdfCompressionResult["strategy"],
    appliedPpi: number,
    appliedQuality: number | undefined,
    peakMemoryEstimateBytes: number,
  ): PdfCompressionResult => {
    const compressedBytes = buffer.byteLength;
    return {
      buffer,
      pageCount,
      originalBytes: originalBuf.byteLength,
      compressedBytes,
      maxBudgetBytes,
      softCapBytes,
      hardMaxBytes,
      pdfClass,
      strategy,
      appliedPpi,
      appliedQuality,
      withinBudget: compressedBytes <= maxBudgetBytes,
      withinSoftCap: compressedBytes <= softCapBytes,
      withinHardLimit: compressedBytes <= hardMaxBytes,
      sha256: createHash("sha256").update(buffer).digest("hex"),
      sourceSha256,
      peakMemoryEstimateBytes,
    };
  };

  // Bảo toàn 100% vector khi PDF nằm trong ngân sách mục tiêu (180 KB/trang) hoặc là PDF vector <= trần mềm (350 KB/trang)
  if (
    losslessBuf.byteLength <= maxBudgetBytes ||
    (pdfClass === "vector" && losslessBuf.byteLength <= softCapBytes && losslessBuf.byteLength <= hardMaxBytes)
  ) {
    return finalize(
      losslessBuf,
      usedRepack ? "lossless-repack" : "original",
      PDF_TARGET_PPI,
      undefined,
      losslessBuf.byteLength,
    );
  }

  // Bước 2: Tối ưu tuần tự từng trang với giới hạn bộ nhớ chặt chẽ (chỉ 1 buffer RGB trong RAM tại 1 thời điểm)
  // và TUÂN THỦ SÀN 200 PPI để giữ nguyên độ sắc nét của nốt nhạc, dấu hóa, dấu luyến.
  const attempts: { ppi: number; quality: number }[] = [
    { ppi: 300, quality: 78 },
    { ppi: 300, quality: 62 },
    { ppi: 250, quality: 66 },
    { ppi: 250, quality: 52 },
    { ppi: 200, quality: 62 },
    { ppi: 200, quality: 48 },
    { ppi: PDF_MIN_RASTER_PPI, quality: 42 },
  ];

  let bestResult: { buffer: Buffer; ppi: number; quality: number } | null = null;
  let peakMemoryEstimateBytes = originalBuf.byteLength;

  const doc = mupdf.Document.openDocument(originalBuf, "application/pdf");
  try {
    for (const attempt of attempts) {
      const encodedPages: { widthPt: number; heightPt: number; jpeg: Buffer }[] = [];

      for (let i = 0; i < pageCount; i += 1) {
        const page = doc.loadPage(i);
        try {
          const { widthPt, heightPt } = pageDims[i];
          const scale = computePageTargetScale(widthPt, heightPt, attempt.ppi);
          const pixmap = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false);
          let jpeg: Buffer;
          try {
            const widthPx = pixmap.getWidth();
            const heightPx = pixmap.getHeight();
            const pixels = pixmap.getPixels();
            const grayscale = isNearGrayscaleRgb(pixels, widthPx, heightPx);
            const rgbCopy = Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength);
            peakMemoryEstimateBytes = Math.max(peakMemoryEstimateBytes, rgbCopy.byteLength);
            jpeg = await encodeRenderedPageToJpeg(Buffer.from(rgbCopy), widthPx, heightPx, grayscale, attempt.quality, 1);
          } finally {
            pixmap.destroy();
          }
          encodedPages.push({ widthPt, heightPt, jpeg });
        } finally {
          page.destroy();
        }
      }

      const candidatePdf = await assembleJpegsToPdf(encodedPages);
      if (!bestResult || candidatePdf.byteLength < bestResult.buffer.byteLength) {
        bestResult = { buffer: candidatePdf, ppi: attempt.ppi, quality: attempt.quality };
      }

      // Đạt ngân sách mục tiêu (180 KB/trang) hoặc trần mềm (350 KB/trang) thì dừng sớm, giữ chất lượng cao nhất
      if (candidatePdf.byteLength <= maxBudgetBytes) {
        return finalize(
          candidatePdf,
          attempt.ppi === PDF_TARGET_PPI ? "raster-300ppi" : "raster-adaptive",
          attempt.ppi,
          attempt.quality,
          peakMemoryEstimateBytes,
        );
      }
      if (candidatePdf.byteLength <= softCapBytes && attempt.ppi <= 250) {
        return finalize(
          candidatePdf,
          "raster-adaptive",
          attempt.ppi,
          attempt.quality,
          peakMemoryEstimateBytes,
        );
      }
    }
  } finally {
    doc.destroy();
  }

  // Chọn bản nhỏ nhất nhưng bảo đảm không làm xấu bản vector nếu lossless đã nằm trong trần cứng
  const candidateBest = bestResult;
  const useLossless =
    !candidateBest ||
    losslessBuf.byteLength <= candidateBest.buffer.byteLength ||
    (pdfClass === "vector" && losslessBuf.byteLength <= hardMaxBytes);

  if (useLossless) {
    return finalize(losslessBuf, "lossless-repack", PDF_TARGET_PPI, undefined, peakMemoryEstimateBytes);
  }

  return finalize(
    candidateBest.buffer,
    "raster-adaptive",
    candidateBest.ppi,
    candidateBest.quality,
    peakMemoryEstimateBytes,
  );
}

const VNI_LOOKUP: Record<string, string> = {
  // 3 ký tự (nguyên âm có mũ/móc + dấu)
  aâù: "ấ", aâø: "ầ", aâû: "ẩ", aâõ: "ẫ", aâï: "ậ",
  AÂÙ: "Ấ", AÂØ: "Ầ", AÂÛ: "Ẩ", AÂÕ: "Ẫ", AÂÏ: "Ậ",
  aêù: "ắ", aêø: "ằ", aêû: "ẳ", aêõ: "ẵ", aêï: "ặ",
  AÊÙ: "Ắ", AÊØ: "Ằ", AÊÛ: "Ẳ", AÊÕ: "Ẵ", AÊÏ: "Ặ",
  eâù: "ế", eâø: "ề", eâû: "ể", eâõ: "ễ", eâï: "ệ",
  EÂÙ: "Ế", EÂØ: "Ề", EÂÛ: "Ể", EÂÕ: "Ễ", EÂÏ: "Ệ",
  oâù: "ố", oâø: "ồ", oâû: "ổ", oâõ: "ỗ", oâï: "ộ",
  OÂÙ: "Ố", OÂØ: "Ồ", OÂÛ: "Ổ", OÂÕ: "Ỗ", OÂÏ: "Ộ",
  // 2 ký tự
  aá: "ấ", aà: "ầ", aå: "ẩ", aã: "ẫ", aä: "ậ",
  AÁ: "Ấ", AÀ: "Ầ", AÅ: "Ẩ", AÃ: "Ẫ", AÄ: "Ậ",
  aé: "ắ", aè: "ằ", aü: "ẳ", aë: "ặ", aâ: "â", aê: "ă",
  AÉ: "Ắ", AÈ: "Ằ", AÜ: "Ẳ", AË: "Ặ", AÂ: "Â", AÊ: "Ă",
  aù: "á", aø: "à", aû: "ả", aõ: "ã", aï: "ạ",
  AÙ: "Á", AØ: "À", AÛ: "Ả", AÕ: "Ã", AÏ: "Ạ",
  eá: "ế", eà: "ề", eå: "ể", eã: "ễ", eä: "ệ", eâ: "ê",
  EÁ: "Ế", EÀ: "Ề", EÅ: "Ể", EÃ: "Ễ", EÄ: "Ệ", EÂ: "Ê",
  eù: "é", eø: "è", eû: "ẻ", eõ: "ẽ", eï: "ẹ",
  EÙ: "É", EØ: "È", EÛ: "Ẻ", EÕ: "Ẽ", EÏ: "Ẹ",
  oá: "ố", oà: "ồ", oå: "ổ", oã: "ỗ", oä: "ộ", oâ: "ô",
  OÁ: "Ố", OÀ: "Ồ", OÅ: "Ổ", OÃ: "Ỗ", OÄ: "Ộ", OÂ: "Ô",
  où: "ó", oø: "ò", oû: "ỏ", oõ: "õ", oï: "ọ",
  OÙ: "Ó", OØ: "Ò", OÛ: "Ỏ", OÕ: "Õ", OÏ: "Ọ",
  ôù: "ớ", ôø: "ờ", ôû: "ở", ôõ: "ỡ", ôï: "ợ",
  ÔÙ: "Ớ", ÔØ: "Ờ", ÔÛ: "Ở", ÔÕ: "Ỡ", ÔÏ: "Ợ",
  uù: "ú", uø: "ù", uû: "ủ", uõ: "ũ", uï: "ụ",
  UÙ: "Ú", UØ: "Ù", UÛ: "Ủ", UÕ: "Ũ", UÏ: "Ụ",
  öù: "ứ", öø: "ừ", öû: "ử", öõ: "ữ", öï: "ự",
  ÖÙ: "Ứ", ÖØ: "Ừ", ÖÛ: "Ử", ÖÕ: "Ữ", ÖÏ: "Ự",
  yù: "ý", yø: "ỳ", yû: "ỷ", yõ: "ỹ",
  YÙ: "Ý", YØ: "Ỳ", YÛ: "Ỷ", YÕ: "Ỹ",
  // 1 ký tự (chỉ chạy 1 lượt nên không ghi đè kết quả đã chuyển!)
  æ: "ỉ", ó: "ĩ", ò: "ị", Æ: "Ỉ", Ó: "Ĩ", Ò: "Ị",
  î: "ỵ", Î: "Ỵ",
  ô: "ơ", Ô: "Ơ", ö: "ư", Ö: "Ư",
  ñ: "đ", Ñ: "Đ",
};

const VNI_SINGLE_PASS_RE = new RegExp(
  Object.keys(VNI_LOOKUP)
    .sort((a, b) => b.length - a.length)
    .map((key) => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"),
  "g",
);

/** Tự động nhận diện và chuyển bảng mã VNI-Windows (rất phổ biến trong tờ nhạc Finale/Encore) sang Unicode một lượt duy nhất. */
function maybeConvertVniToUnicode(text: string): string {
  // Nếu đã có ký tự tiếng Việt Unicode đặc trưng (ơ, ư, ă, đ, ế, ệ...) thì giữ nguyên
  if (/[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(text)) {
    return text;
  }
  const looksLikeVni = /[ñÑöÖ]|[aeouyAEOUY][ùøûõïÙØÛÕÏ]|[aeoAEO][âáàåãäÂÁÀÅÃÄ]|a[êéèëü]/.test(text);
  if (!looksLikeVni) return text;
  return text.replace(VNI_SINGLE_PASS_RE, (match) => VNI_LOOKUP[match] ?? match);
}

const PURE_CHORD_TOKEN_RE =
  /^[A-G](?:#|b)?(?:maj|min|dim|aug|sus|add|m)?\d*(?:\([^)]+\))?(?:\/[A-G](?:#|b)?)?$/;

const INLINE_COMPLEX_CHORD_RE =
  /(?:^|\s)[A-G](?:#|b)(?:maj|min|dim|aug|sus|add|m)?\d*(?:\([^)]+\))?(?:\/[A-G](?:#|b)?)?(?=\s|$)|(?:^|\s)[A-G](?:maj|min|dim|aug|sus|add|m)\d*(?:\([^)]+\))?(?:\/[A-G](?:#|b)?)?(?=\s|$)|(?:^|\s)[A-G]\d+(?:\([^)]+\))?(?:\/[A-G](?:#|b)?)?(?=\s|$)/g;

/** Kiểm tra một dòng có phải chỉ toàn ký hiệu hợp âm nhạc (VD: `C Em Am G G7`, `F`, `D7 G Am7 Dm Ddim7`). */
export function isChordOnlyLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  return tokens.every((token) => PURE_CHORD_TOKEN_RE.test(token));
}

/** Loại bỏ các ký hiệu hợp âm phức bị dính lẫn vào giữa dòng lời (VD: `F#m7(b5)`, `Am7`, `Ddim7`). */
export function stripInlineChordsFromLine(line: string): string {
  return line.replace(INLINE_COMPLEX_CHORD_RE, " ").replace(/\s+/g, " ").trim();
}

export type OrderedLyricRow = {
  y: number;
  text: string;
};

const VERSE_START_RE = /^1\s*[.)\-:]/;

function startsWithVerseOne(cluster: OrderedLyricRow[]): boolean {
  return cluster.length > 0 && VERSE_START_RE.test(cluster[0].text.trim());
}

/**
 * Ghép các dòng song song (Dòng 1, Dòng 2, ..., Dòng N) qua danh sách các khối cùng số dòng.
 * VD: 4 hệ khuông × 3 dòng -> 3 phiên khúc hoàn chỉnh, nối liền mạch từng câu.
 */
function mergeParallelStanzaClusters(clusters: OrderedLyricRow[][]): string[] {
  if (clusters.length === 0) return [];
  const lineCount = clusters[0].length;
  const merged: string[] = [];
  for (let lineIdx = 0; lineIdx < lineCount; lineIdx += 1) {
    const pieces = clusters
      .map((cluster) => cluster[lineIdx]?.text.trim() ?? "")
      .filter(Boolean);
    merged.push(pieces.join(" ").replace(/\s+/g, " ").trim());
  }
  return merged;
}

/**
 * Gom các dòng đã sắp xếp theo tọa độ `y` thành từng khối lời (cluster) theo khoảng cách dọc `Δy <= 18pt`.
 * Tự động nhận diện:
 * 1. Bản hợp xướng 2 bè song song (2 khối đầu đều đánh số `1.` và cùng số dòng lặp xen kẽ): tách riêng Bè chính (khối lẻ) và ghép sẵn từng phiên khúc.
 * 2. Nhiều phiên khúc xếp chồng trong 1 bè (các khối liên tiếp cùng số dòng >= 2 bắt đầu từ `1.`): ghép sẵn Dòng 1, Dòng 2, ... qua các hệ khuông.
 */
export function formatStructuredLyricBlocks(rows: OrderedLyricRow[]): string {
  const cleanedRows: OrderedLyricRow[] = [];
  for (const row of rows) {
    if (isChordOnlyLine(row.text)) continue;
    const stripped = stripInlineChordsFromLine(row.text);
    if (!stripped) continue;
    cleanedRows.push({ y: row.y, text: stripped });
  }

  if (cleanedRows.length === 0) return "";

  const clusters: OrderedLyricRow[][] = [];
  for (const row of cleanedRows) {
    const lastCluster = clusters[clusters.length - 1];
    const lastRow = lastCluster?.[lastCluster.length - 1];
    if (lastCluster && lastRow && row.y - lastRow.y <= 18) {
      lastCluster.push(row);
    } else {
      clusters.push([row]);
    }
  }

  const headerClusters: OrderedLyricRow[][] = [];
  const lyricClusters: OrderedLyricRow[][] = [];

  for (const cluster of clusters) {
    const startY = cluster[0].y;
    const isLikelyHeader =
      lyricClusters.length === 0 &&
      startY < 145 &&
      !cluster.some((r) => /^(?:1\.|2\.|3\.|đk|dk)/i.test(r.text));
    if (isLikelyHeader) {
      headerClusters.push(cluster);
    } else {
      lyricClusters.push(cluster);
    }
  }

  const output: string[] = [];
  for (const cluster of headerClusters) {
    const startY = cluster[0].y;
    const endY = cluster[cluster.length - 1].y;
    output.push(`[Thông tin đầu trang | y=${startY}..${endY}]`);
    for (const r of cluster) {
      output.push(`  ${r.text}`);
    }
  }

  // Trường hợp 1: Bản hợp xướng 2 bè song song lặp xen kẽ (Khối 0 & Khối 1 cùng bắt đầu bằng "1.", cùng số dòng, tổng số khối chẵn >= 4)
  const isAlternatingTwoVoiceChoral =
    lyricClusters.length >= 4 &&
    lyricClusters.length % 2 === 0 &&
    startsWithVerseOne(lyricClusters[0]) &&
    startsWithVerseOne(lyricClusters[1]) &&
    lyricClusters.every((c) => c.length === lyricClusters[0].length);

  if (isAlternatingTwoVoiceChoral) {
    const mainVoiceClusters = lyricClusters.filter((_, idx) => idx % 2 === 0);
    const mergedMain = mergeParallelStanzaClusters(mainVoiceClusters);
    output.push(
      `[Khối lời Bè chính đã ghép sẵn theo từng phiên khúc | ${mergedMain.length} phiên khúc | đã tách bỏ bè phụ họa]`,
    );
    mergedMain.forEach((stanza, idx) => {
      output.push(`  Phiên khúc ${idx + 1}: ${stanza}`);
    });
    return output.join("\n");
  }

  // Trường hợp 2: Thông thường (có thể có ĐK 1 dòng xen kẽ các đoạn phiên khúc N dòng song song)
  let blockIndex = 0;
  let i = 0;
  while (i < lyricClusters.length) {
    const current = lyricClusters[i];

    // Nếu gặp khối có >= 2 dòng bắt đầu bằng "1." và các khối tiếp theo cùng số dòng -> ghép sẵn thành các phiên khúc hoàn chỉnh
    if (current.length >= 2 && startsWithVerseOne(current)) {
      const group: OrderedLyricRow[][] = [current];
      let j = i + 1;
      while (
        j < lyricClusters.length &&
        lyricClusters[j].length === current.length &&
        !startsWithVerseOne(lyricClusters[j])
      ) {
        group.push(lyricClusters[j]);
        j += 1;
      }

      if (group.length >= 2) {
        blockIndex += 1;
        const merged = mergeParallelStanzaClusters(group);
        output.push(`[Khối ${blockIndex} | Đã ghép sẵn ${merged.length} phiên khúc song song]`);
        merged.forEach((stanza, idx) => {
          output.push(`  Phiên khúc ${idx + 1}: ${stanza}`);
        });
        i = j;
        continue;
      }
    }

    blockIndex += 1;
    const startY = current[0].y;
    const endY = current[current.length - 1].y;
    output.push(`[Khối ${blockIndex} | y=${startY}..${endY} | ${current.length} dòng]`);
    current.forEach((r, idx) => {
      output.push(`  Dòng ${idx + 1}: ${r.text}`);
    });
    i += 1;
  }

  return output.join("\n");
}

/** Trích xuất các dòng lời theo đúng tọa độ dọc `y` từ trang PDF vector (loại bỏ ký hiệu nốt nhạc PUA và hợp âm). */
function extractOrderedLyricLinesFromPage(page: mupdf.Page): string {
  try {
    const stext = JSON.parse(page.toStructuredText("preserve-whitespace").asJSON()) as {
      blocks?: Array<{ lines?: Array<{ bbox?: { x: number; y: number }; text?: string }> }>;
    };
    const items: Array<{ x: number; y: number; text: string }> = [];

    for (const block of stext.blocks ?? []) {
      for (const line of block.lines ?? []) {
        if (!line.bbox || typeof line.text !== "string") continue;
        // Xóa ký hiệu nốt nhạc trong vùng Private Use Area (U+E000..U+F8FF) và ký tự điều khiển
        const cleaned = line.text.replace(/[\uE000-\uF8FF\u0000-\u001F]/g, " ").replace(/\s+/g, " ").trim();
        if (!cleaned) continue;
        // Bỏ qua các ký hiệu nhạc thuần (nhịp, số chùm 3, dấu hóa)
        if (/^[&œ˙w~Œb#‚O3\d.,\s/\\|-]+$/.test(cleaned) && !/^\d+\.\s*/.test(cleaned)) continue;
        items.push({ x: Math.round(line.bbox.x), y: Math.round(line.bbox.y), text: cleaned });
      }
    }

    if (items.length === 0) return "";
    items.sort((a, b) => (Math.abs(a.y - b.y) <= 4 ? a.x - b.x : a.y - b.y));

    const rows: Array<{ y: number; parts: Array<{ x: number; text: string }> }> = [];
    for (const item of items) {
      const last = rows[rows.length - 1];
      if (last && Math.abs(last.y - item.y) <= 5) {
        last.parts.push({ x: item.x, text: item.text });
      } else {
        rows.push({ y: item.y, parts: [{ x: item.x, text: item.text }] });
      }
    }

    const orderedRows: OrderedLyricRow[] = rows
      .map((row) => {
        row.parts.sort((a, b) => a.x - b.x);
        const lineText = row.parts.map((p) => p.text).join(" ").replace(/\s+/g, " ").trim();
        return lineText ? { y: row.y, text: maybeConvertVniToUnicode(lineText) } : null;
      })
      .filter((row): row is OrderedLyricRow => row !== null);

    return formatStructuredLyricBlocks(orderedRows);
  } catch {
    return "";
  }
}

/**
 * Render tối đa `maxPages` trang đầu của tệp PDF thành ảnh JPEG base64 data URL (200 PPI sắc nét)
 * đồng thời trích xuất sẵn văn bản từng dòng theo tọa độ `y` (tự chuyển VNI → Unicode nếu là PDF vector)
 * để gửi cho Cloudflare Workers AI Vision đọc lời chính xác, chống bịa lời.
 */
export async function renderPdfPagesForAiVision(
  rawBuffer: Buffer | Uint8Array,
  options: { maxPages?: number; ppi?: number; quality?: number } = {},
): Promise<{ pageCount: number; analyzedPages: number; dataUrls: string[]; pageTexts: string[] }> {
  const maxPages = Math.max(1, Math.min(6, options.maxPages ?? 3));
  const ppi = options.ppi ?? 130;
  const quality = options.quality ?? 80;

  const originalBuf = Buffer.isBuffer(rawBuffer) ? rawBuffer : Buffer.from(rawBuffer);
  const validation = await validatePdfBuffer(originalBuf);
  if (!validation.valid) {
    throw new Error(validation.message);
  }

  const pagesToRender = Math.min(validation.pageCount, maxPages);
  const dataUrls: string[] = [];
  const pageTexts: string[] = [];

  const doc = mupdf.Document.openDocument(originalBuf, "application/pdf");
  try {
    for (let i = 0; i < pagesToRender; i += 1) {
      const page = doc.loadPage(i);
      try {
        pageTexts.push(extractOrderedLyricLinesFromPage(page));
        const { widthPt, heightPt } = validation.pages[i];
        const scale = Math.min(ppi / 72, 1120 / Math.max(1, widthPt), 1580 / Math.max(1, heightPt));
        const pixmap = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false);
        try {
          const widthPx = pixmap.getWidth();
          const heightPx = pixmap.getHeight();
          const rgbCopy = Buffer.from(pixmap.getPixels());
          const jpegBuf = await sharp(rgbCopy, { raw: { width: widthPx, height: heightPx, channels: 3 } })
            .jpeg({ quality, mozjpeg: true })
            .toBuffer();
          dataUrls.push(`data:image/jpeg;base64,${jpegBuf.toString("base64")}`);
        } finally {
          pixmap.destroy();
        }
      } finally {
        page.destroy();
      }
    }
  } finally {
    doc.destroy();
  }

  return {
    pageCount: validation.pageCount,
    analyzedPages: pagesToRender,
    dataUrls,
    pageTexts,
  };
}
