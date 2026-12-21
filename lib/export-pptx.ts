import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import sharp from "sharp";

import { isObjectPathOwnedByUser } from "@/lib/account";
import { slugifyVi } from "@/lib/format";
import { extractLibraryImageIdFromUrl } from "@/lib/library-images";
import {
  downloadFromR2Storage,
  extractR2ObjectPathFromUrl,
  getR2StorageConfig,
} from "@/lib/r2-storage";
import { fetchStoredAsset } from "@/lib/safe-stored-asset";
import { createClient } from "@/lib/supabase/server";
import { getSlideImagePosition } from "@/lib/slide-image-layout";
import type {
  CustomSlideTheme,
  ImageFitMode,
  Mass,
  MassThemeId,
  SlideBackgroundImage,
  SlideTransitionConfig,
  Song,
} from "@/lib/pptmass-types";
import { injectPptxTransitionXml } from "@/lib/slide-transitions";
import {
  DEFAULT_CUSTOM_THEME,
  PPTX_FONT_FACE,
  SLIDE_DPI,
  buildSectionSlides,
  getSlideDimensions,
  getSlideFontOption,
  getSlideLayoutBoxes,
  getSlideTypography,
  getTitleTypography,
  normalizeHexColor,
  resolveEffectiveSectionTheme,
} from "@/lib/slide-utils";

type PptxThemeColors = {
  bgSolid: string;
  bgGradientSvg?: (width: number, height: number) => string;
  titleHex: string;
  bodyHex: string;
  mutedHex: string;
};

/** Chuyển mã màu #HEX sang dạng 6 ký tự in hoa không có dấu # cho PptxGenJS. */
export function toPptxHex(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const normalized = normalizeHexColor(color, `#${fallback}`);
  return normalized.replace(/^#/, "").toUpperCase();
}

/** Tính tọa độ (x1, y1, x2, y2) theo phần trăm cho thẻ <linearGradient> từ góc độ CSS (0-360deg). */
function angleToSvgGradientCoords(angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const x1 = Math.round(50 - Math.cos(rad) * 50);
  const y1 = Math.round(50 - Math.sin(rad) * 50);
  const x2 = Math.round(50 + Math.cos(rad) * 50);
  const y2 = Math.round(50 + Math.sin(rad) * 50);
  return { x1: `${x1}%`, y1: `${y1}%`, x2: `${x2}%`, y2: `${y2}%` };
}

function resolvePptxTheme(themeId: MassThemeId, customTheme?: CustomSlideTheme): PptxThemeColors {
  if (themeId === "custom") {
    const custom = customTheme ?? DEFAULT_CUSTOM_THEME;
    const fromHex = normalizeHexColor(custom.colorFrom, DEFAULT_CUSTOM_THEME.colorFrom);
    const toHex = normalizeHexColor(custom.colorTo, DEFAULT_CUSTOM_THEME.colorTo);
    const isDarkText = custom.textColor === "dark";

    return {
      bgSolid: toPptxHex(fromHex, "F8FAFC"),
      bgGradientSvg:
        custom.mode === "gradient"
          ? (w, h) => {
              const coords = angleToSvgGradientCoords(custom.angle);
              return `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="${coords.x1}" y1="${coords.y1}" x2="${coords.x2}" y2="${coords.y2}"><stop offset="0%" stop-color="${fromHex}"/><stop offset="100%" stop-color="${toHex}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/></svg>`;
            }
          : undefined,
      titleHex: isDarkText ? "DC2626" : "FDE68A",
      bodyHex: isDarkText ? "0F172A" : "FFFFFF",
      mutedHex: isDarkText ? "475569" : "CBD5E1",
    };
  }

  switch (themeId) {
    case "warm-light":
      return {
        bgSolid: "FBF8F1",
        bgGradientSvg: (w, h) =>
          `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fdfbf6"/><stop offset="100%" stop-color="#f3ead8"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/></svg>`,
        titleHex: "92400E",
        bodyHex: "0F172A",
        mutedHex: "64748B",
      };
    case "lenten-violet":
      return {
        bgSolid: "341D4B",
        bgGradientSvg: (w, h) =>
          `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#251338"/><stop offset="55%" stop-color="#4d2a70"/><stop offset="100%" stop-color="#221133"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/></svg>`,
        titleHex: "FDE68A",
        bodyHex: "FFFFFF",
        mutedHex: "CBD5E1",
      };
    case "feast-red":
      return {
        bgSolid: "5A1620",
        bgGradientSvg: (w, h) =>
          `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#420e16"/><stop offset="55%" stop-color="#7c212e"/><stop offset="100%" stop-color="#3c0d14"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/></svg>`,
        titleHex: "FDE68A",
        bodyHex: "FFFFFF",
        mutedHex: "CBD5E1",
      };
    case "pure-white":
    default:
      return {
        bgSolid: "FFFFFF",
        titleHex: "DC2626",
        bodyHex: "0F172A",
        mutedHex: "64748B",
      };
  }
}

async function renderGradientDataUrl(svgBuilder: (w: number, h: number) => string, widthPx: number, heightPx: number): Promise<string | null> {
  try {
    const svg = svgBuilder(widthPx, heightPx);
    const pngBuffer = await sharp(Buffer.from(svg)).png({ compressionLevel: 8 }).toBuffer();
    return `image/png;base64,${pngBuffer.toString("base64")}`;
  } catch (error) {
    console.error("[export-pptx] Failed to rasterize gradient background:", error);
    return null;
  }
}

async function loadImageBuffer(imageUrl: string): Promise<Buffer | null> {
  if (imageUrl.startsWith("data:")) {
    const match = /^data:image\/(?:jpeg|png|webp|gif);base64,([A-Za-z0-9+/]*={0,2})$/i.exec(imageUrl);
    if (!match || Math.ceil((match[1].length * 3) / 4) > 15 * 1024 * 1024) return null;
    return Buffer.from(match[1], "base64");
  }

  // Hỗ trợ URL ảnh nội bộ có kiểm quyền (`/api/images/<id>`) kể cả khi tắt Public Access trên R2
  const libraryImageId = extractLibraryImageIdFromUrl(imageUrl);
  if (libraryImageId) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from("library_images")
        .select("object_path")
        .eq("id", libraryImageId)
        .maybeSingle();
      const objectPath = typeof data?.object_path === "string" ? data.object_path : null;
      if (!objectPath) return null;
      const downloadedR2 = await downloadFromR2Storage(objectPath);
      if (!downloadedR2 || downloadedR2.buffer.byteLength > 15 * 1024 * 1024) return null;
      return downloadedR2.buffer;
    } catch {
      return null;
    }
  }

  const downloaded = await fetchStoredAsset(
    imageUrl,
    {
      r2PublicBaseUrl: getR2StorageConfig()?.publicBaseUrl,
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim(),
    },
    {
      maxBytes: 15 * 1024 * 1024,
      allowedContentTypes: new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]),
    },
  );
  if (downloaded?.buffer) return downloaded.buffer;

  // Dự phòng cho URL R2 cũ thuộc chính người dùng sau khi tắt Public Access trên bucket R2
  const legacyObjectPath = extractR2ObjectPathFromUrl(imageUrl);
  if (legacyObjectPath) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user && isObjectPathOwnedByUser(legacyObjectPath, user.id)) {
        const downloadedR2 = await downloadFromR2Storage(legacyObjectPath);
        if (downloadedR2 && downloadedR2.buffer.byteLength <= 15 * 1024 * 1024) {
          return downloadedR2.buffer;
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace(/^#/, "");
  return {
    r: Number.parseInt(clean.slice(0, 2), 16) || 255,
    g: Number.parseInt(clean.slice(2, 4), 16) || 255,
    b: Number.parseInt(clean.slice(4, 6), 16) || 255,
  };
}

/**
 * Hòa trộn ảnh nền (có độ trong suốt `opacity` 0–100% và chế độ `cover`/`contain`) lên trên nền màu/gradient của slide
 * để file PowerPoint xuất ra giống hệt 100% bản xem trước trên web.
 */
async function renderCompositedBackgroundDataUrl(
  themeColors: PptxThemeColors,
  widthPx: number,
  heightPx: number,
  bgImage: SlideBackgroundImage,
): Promise<string | null> {
  try {
    const rawBuffer = await loadImageBuffer(bgImage.url);
    if (!rawBuffer) return null;

    const targetW = Math.round(widthPx * 1.5);
    const targetH = Math.round(heightPx * 1.5);
    const opacity = Math.min(1, Math.max(0, bgImage.opacity / 100));
    const fit = bgImage.fit ?? "cover";

    // Tạo lớp nền gốc (gradient hoặc màu đơn)
    const baseBuffer = themeColors.bgGradientSvg
      ? await sharp(Buffer.from(themeColors.bgGradientSvg(targetW, targetH)))
          .png()
          .toBuffer()
      : await sharp({
          create: {
            width: targetW,
            height: targetH,
            channels: 4,
            background: { ...hexToRgb(themeColors.bgSolid), alpha: 1 },
          },
        })
          .png()
          .toBuffer();

    if (opacity <= 0.005) {
      const jpeg = await sharp(baseBuffer).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
      return `image/jpeg;base64,${jpeg.toString("base64")}`;
    }

    // Resize ảnh nền đúng tỉ lệ + áp dụng độ trong suốt chính xác
    const resizedBg = sharp(rawBuffer, { limitInputPixels: 100_000_000 })
      .rotate()
      .resize(targetW, targetH, {
        fit,
        position: "centre",
        ...(fit === "contain" ? { background: { r: 0, g: 0, b: 0, alpha: 0 } } : {}),
      });

    const { data, info } = await resizedBg.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (opacity < 0.999) {
      for (let i = 3; i < data.length; i += 4) {
        data[i] = Math.round(data[i] * opacity);
      }
    }

    const overlayPng = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png()
      .toBuffer();

    const compositedJpeg = await sharp(baseBuffer)
      .composite([{ input: overlayPng, blend: "over" }])
      .jpeg({ quality: 90, mozjpeg: true })
      .toBuffer();

    return `image/jpeg;base64,${compositedJpeg.toString("base64")}`;
  } catch (error) {
    console.error("[export-pptx] Failed to composite slide background image:", error);
    return null;
  }
}

/** Chuẩn hóa ảnh data URL hoặc ảnh trong Cloudflare R2/Supabase allowlist theo tỉ lệ khung chiếu và giới hạn tài nguyên. */
async function prepareSlideImageDataUrl(
  imageUrl: string,
  widthPx: number,
  heightPx: number,
  fit: ImageFitMode,
): Promise<string | null> {
  try {
    const rawBuffer = await loadImageBuffer(imageUrl);
    if (!rawBuffer) return null;

    // Xuất ở độ phân giải Full HD (1920x1080 cho 16:9, 1440x1080 cho 4:3) để chiếu máy chiếu sắc nét
    const targetW = Math.round(widthPx * 1.5);
    const targetH = Math.round(heightPx * 1.5);
    const rotated = sharp(rawBuffer, { limitInputPixels: 100_000_000 }).rotate();

    if (fit === "contain") {
      const pngBuffer = await rotated
        .resize(targetW, targetH, {
          fit: "contain",
          position: "centre",
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png({ compressionLevel: 8 })
        .toBuffer();
      return `image/png;base64,${pngBuffer.toString("base64")}`;
    }

    const jpegBuffer = await rotated
      .resize(targetW, targetH, { fit: "cover", position: "centre" })
      .jpeg({ quality: 90, mozjpeg: true })
      .toBuffer();
    return `image/jpeg;base64,${jpegBuffer.toString("base64")}`;
  } catch (error) {
    console.error("[export-pptx] Failed to prepare slide image:", error);
    return null;
  }
}

function slugifyFileName(title: string, celebrationDate?: string): string {
  const base = slugifyVi(title.trim(), "thanh-le", 80);
  const datePart = celebrationDate?.trim() ? `-${celebrationDate.trim()}` : "";
  return `${base}${datePart}.pptx`;
}

/**
 * Hậu xử lý file `.pptx` sau khi PptxGenJS xuất:
 * 1. Khắc phục lỗi của pptxgenjs@4.0.0 chèn thừa `<a:pPr>` sau `</a:r>`.
 * 2. Chèn thẻ `<p:transition>` chuẩn OpenXML (PowerPoint 2010–365) vào từng slide tương ứng.
 */
async function postProcessPptxBuffer(
  buffer: Buffer,
  slideTransitions: Array<SlideTransitionConfig | undefined>,
): Promise<Buffer> {
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  let modified = false;

  for (const path of slidePaths) {
    const xml = await zip.file(path)?.async("string");
    if (!xml) continue;
    let nextXml = xml.replace(/<\/a:r>(?:<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>|<a:pPr\b[^>]*\/>)/g, "</a:r>");
    const match = path.match(/slide(\d+)\.xml$/);
    const slideNumber = match ? Number(match[1]) : 0;
    const transition = slideNumber > 0 ? slideTransitions[slideNumber - 1] : undefined;
    if (transition) {
      nextXml = injectPptxTransitionXml(nextXml, transition);
    }
    if (nextXml !== xml) {
      zip.file(path, nextXml);
      modified = true;
    }
  }

  if (!modified) return buffer;
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

/** Tạo file PowerPoint (.pptx) dạng Buffer trên server khớp 1:1 về tọa độ, font Arial, cỡ chữ (pt) và khoảng cách dòng (pt) với bản xem trước web. */
export async function generateMassPptxBuffer(mass: Mass, songs: Song[]): Promise<{ buffer: Buffer; fileName: string }> {
  const pptx = new PptxGenJS();
  const is4x3 = mass.aspectRatio === "4:3";
  const dims = getSlideDimensions(mass.aspectRatio);

  pptx.layout = is4x3 ? "LAYOUT_4x3" : "LAYOUT_WIDE";
  pptx.title = mass.title || "Thánh lễ";
  pptx.author = mass.createdByName || "Pptmass";
  pptx.company = "Pptmass";
  pptx.theme = { headFontFace: PPTX_FONT_FACE, bodyFontFace: PPTX_FONT_FACE };

  const songLookup = new Map<string, Song>(songs.map((song) => [song.id, song]));
  const defaultTitleTypo = getTitleTypography("large");
  const compositedBgCache = new Map<string, string | null>();
  const gradientCache = new Map<string, string | null>();
  const slideImageCache = new Map<string, string | null>();
  const slideTransitions: Array<SlideTransitionConfig | undefined> = [];

  const getGradientForTheme = async (tId: MassThemeId, cTheme: CustomSlideTheme | undefined, colors: PptxThemeColors) => {
    if (!colors.bgGradientSvg) return null;
    const key =
      tId === "custom"
        ? `custom|${cTheme?.mode ?? "gradient"}|${cTheme?.colorFrom ?? ""}|${cTheme?.colorTo ?? ""}|${cTheme?.angle ?? 135}`
        : tId;
    if (gradientCache.has(key)) return gradientCache.get(key) ?? null;
    const url = await renderGradientDataUrl(colors.bgGradientSvg, dims.widthPx, dims.heightPx);
    gradientCache.set(key, url);
    return url;
  };

  for (const section of mass.sections) {
    const linkedSong = section.kind === "song" ? songLookup.get(section.songId) : undefined;
    const previewSlides = buildSectionSlides(section, linkedSong, mass.aspectRatio, mass.slidePadding);
    const sectionStyle =
      section.kind === "song" || section.kind === "text" || section.kind === "prayer" ? section.style : undefined;
    const defaultBodyTypo = getSlideTypography(
      sectionStyle?.fontSize ?? "xlarge",
      sectionStyle?.fontSizePt,
      sectionStyle?.lineSpacingPt,
    );

    const { themeId: effThemeId, customTheme: effCustomTheme } = resolveEffectiveSectionTheme(
      section,
      mass.themeId,
      mass.customTheme,
    );
    const themeColors = resolvePptxTheme(effThemeId, effCustomTheme);
    const gradientDataUrl = await getGradientForTheme(effThemeId, effCustomTheme, themeColors);

    for (const item of previewSlides) {
      const slide = pptx.addSlide();
      slideTransitions.push(item.transition);

      if (item.backgroundImage?.url) {
        const cacheKey = `${effThemeId}|${effCustomTheme?.colorFrom ?? ""}|${effCustomTheme?.colorTo ?? ""}|${item.backgroundImage.url}|${item.backgroundImage.opacity}|${item.backgroundImage.fit ?? "cover"}`;
        let composited = compositedBgCache.get(cacheKey);
        if (composited === undefined) {
          composited = await renderCompositedBackgroundDataUrl(
            themeColors,
            dims.widthPx,
            dims.heightPx,
            item.backgroundImage,
          );
          compositedBgCache.set(cacheKey, composited);
        }
        slide.background = composited
          ? { data: composited }
          : gradientDataUrl
            ? { data: gradientDataUrl }
            : { color: themeColors.bgSolid };
      } else {
        slide.background = gradientDataUrl ? { data: gradientDataUrl } : { color: themeColors.bgSolid };
      }

      if (item.kind === "image") {
        if (section.kind === "image" && section.imageUrl) {
          const fit = section.imageFit ?? "cover";
          const imgCacheKey = `${section.imageUrl}|${dims.widthPx}x${dims.heightPx}|${fit}`;
          let preparedData = slideImageCache.get(imgCacheKey);
          if (preparedData === undefined) {
            preparedData = await prepareSlideImageDataUrl(section.imageUrl, dims.widthPx, dims.heightPx, fit);
            slideImageCache.set(imgCacheKey, preparedData);
          }
          if (preparedData) {
            slide.addImage({
              data: preparedData,
              x: 0,
              y: 0,
              w: dims.widthIn,
              h: dims.heightIn,
            });
            continue;
          }
        }
        if (item.heading) {
          const { headingBox } = getSlideLayoutBoxes(mass.aspectRatio, true, false, mass.slidePadding);
          if (headingBox) {
            slide.addText(item.heading, {
              ...headingBox,
              fontFace: PPTX_FONT_FACE,
              fontSize: 48,
              bold: true,
              color: themeColors.titleHex,
              align: "center",
              valign: "middle",
              margin: 0,
              paraSpaceBefore: 0,
              paraSpaceAfter: 0,
            });
          }
        }
        continue;
      }

      // Các loại slide nội dung: song, prayer, text — dùng chung getSlideLayoutBoxes + font + pt chính xác
      const headingText = item.heading?.trim();
      const bodyText = item.body?.trim();
      const bodyPrefix = item.bodyPrefix?.trim();
      const bodyAlign = item.bodyAlign ?? "justify";
      const headingFontFace = getSlideFontOption(item.headingFont).pptxFont;
      const bodyFontFace = getSlideFontOption(item.bodyFont).pptxFont;
      const inlineImages = item.images ?? [];
      const { headingBox, bodyBox } = getSlideLayoutBoxes(
        mass.aspectRatio,
        Boolean(headingText),
        Boolean(bodyText) || inlineImages.length > 0,
        mass.slidePadding,
      );

      const headingPt = item.headingPt ?? defaultTitleTypo.fontSizePt;
      const headingLinePt = item.headingLinePt ?? defaultTitleTypo.lineSpacingPt;
      const bodyPt = item.bodyPt ?? defaultBodyTypo.fontSizePt;
      const bodyLinePt = item.bodyLinePt ?? defaultBodyTypo.lineSpacingPt;
      const headingHex = toPptxHex(item.headingColor, themeColors.titleHex);
      const bodyHex = toPptxHex(item.bodyColor, themeColors.bodyHex);

      if (headingText && headingBox) {
        const subheadingText = item.subheading?.trim();
        if (subheadingText && !bodyText) {
          const subPt = Math.max(20, Math.round(headingPt * 0.65));
          const runs: PptxGenJS.TextProps[] = [
            {
              text: headingText.toUpperCase(),
              options: {
                fontFace: headingFontFace,
                fontSize: headingPt,
                bold: true,
                color: headingHex,
                breakLine: true,
              },
            },
            {
              text: subheadingText,
              options: {
                fontFace: headingFontFace,
                fontSize: subPt,
                bold: true,
                color: bodyHex,
              },
            },
          ];
          slide.addText(runs, {
            ...headingBox,
            align: item.headingAlign ?? "center",
            valign: "middle",
            margin: 0,
            paraSpaceBefore: 0,
            paraSpaceAfter: 12,
            lineSpacing: headingLinePt,
          });
        } else {
          slide.addText(headingText.toUpperCase(), {
            ...headingBox,
            fontFace: headingFontFace,
            fontSize: headingPt,
            bold: true,
            color: headingHex,
            align: item.headingAlign ?? "center",
            valign: "middle",
            margin: 0,
            paraSpaceBefore: 0,
            paraSpaceAfter: 0,
            lineSpacing: headingLinePt,
          });
        }
      }

      if (bodyText && bodyBox) {
        if (bodyPrefix) {
          const paragraphs = bodyText.split("\n");
          const runs: PptxGenJS.TextProps[] = [
            {
              text: `${bodyPrefix} `,
              options: {
                fontFace: bodyFontFace,
                fontSize: bodyPt,
                bold: true,
                color: headingHex,
              },
            },
            ...paragraphs.map((para, pIdx) => ({
              text: para,
              options: {
                fontFace: bodyFontFace,
                fontSize: bodyPt,
                bold: true,
                color: bodyHex,
                breakLine: pIdx < paragraphs.length - 1,
              },
            })),
          ];

          slide.addText(runs, {
            ...bodyBox,
            align: bodyAlign,
            valign: "middle",
            margin: 0,
            paraSpaceBefore: 0,
            paraSpaceAfter: 0,
            lineSpacing: bodyLinePt,
          });
        } else {
          slide.addText(bodyText, {
            ...bodyBox,
            fontFace: bodyFontFace,
            fontSize: bodyPt,
            bold: true,
            color: bodyHex,
            align: bodyAlign,
            valign: "middle",
            margin: 0,
            paraSpaceBefore: 0,
            paraSpaceAfter: 0,
            lineSpacing: bodyLinePt,
          });
        }
      }

      if (inlineImages.length > 0 && bodyBox) {
        for (let idx = 0; idx < inlineImages.length; idx += 1) {
          const image = inlineImages[idx];
          const fit = image.fit === "contain" ? "contain" : "cover";
          const position = getSlideImagePosition(image, idx, inlineImages.length);
          const imageX = (position.x / 100) * dims.widthIn;
          const imageY = (position.y / 100) * dims.heightIn;
          const imageWidthIn = (position.width / 100) * dims.widthIn;
          const imageHeightIn = (position.height / 100) * dims.heightIn;
          const imageKey = `${image.url}|${fit}|${imageWidthIn}|${imageHeightIn}`;
          let preparedData = slideImageCache.get(imageKey);
          if (preparedData === undefined) {
            preparedData = await prepareSlideImageDataUrl(
              image.url,
              imageWidthIn * SLIDE_DPI,
              imageHeightIn * SLIDE_DPI,
              fit,
            );
            slideImageCache.set(imageKey, preparedData);
          }
          if (preparedData) {
            slide.addImage({
              data: preparedData,
              x: imageX,
              y: imageY,
              w: imageWidthIn,
              h: imageHeightIn,
            });
          }
        }
      }
    }
  }

  const rawOutput = await pptx.write({ outputType: "nodebuffer" });
  const rawBuffer = Buffer.isBuffer(rawOutput) ? rawOutput : Buffer.from(rawOutput as ArrayBuffer);
  const buffer = await postProcessPptxBuffer(rawBuffer, slideTransitions);
  return {
    buffer,
    fileName: slugifyFileName(mass.title, mass.celebrationDate),
  };
}
