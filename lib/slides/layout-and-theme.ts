import type { CSSProperties } from "react";

import type {
  CustomSlideTheme,
  ImageFitMode,
  MassSection,
  MassThemeId,
  SlideAspectRatio,
  SlideBackgroundImage,
  SlideFontFamily,
  SlideImageItem,
  SlidePadding,
  SlideTextAlign,
  SlideTransitionConfig,
  TextStyle,
} from "@/lib/pptmass-types";

export const PPTX_FONT_FACE = "Arial";
export const SLIDE_FONT_FAMILY = "Arial, Helvetica, sans-serif";
export const SLIDE_DPI = 96;

export const MIN_SLIDE_PADDING_PX = 0;
export const MAX_SLIDE_PADDING_X_PX = 240;
export const MAX_SLIDE_PADDING_Y_PX = 180;

/** Vùng đệm mặc định (24px ngang = 0.25", 20px dọc ≈ 0.2"). */
export const DEFAULT_SLIDE_PADDING: SlidePadding = {
  top: 20,
  bottom: 20,
  left: 24,
  right: 24,
};

export const SLIDE_PADDING_PRESETS: Array<{
  id: string;
  label: string;
  description: string;
  padding: SlidePadding;
}> = [
  {
    id: "compact",
    label: "Sát viền",
    description: "Tối đa diện tích chữ",
    padding: { top: 8, bottom: 8, left: 12, right: 12 },
  },
  {
    id: "default",
    label: "Mặc định",
    description: "Cân đối chuẩn máy chiếu",
    padding: { top: 20, bottom: 20, left: 24, right: 24 },
  },
  {
    id: "comfortable",
    label: "Thoáng",
    description: "Lề rộng dễ nhìn từ xa",
    padding: { top: 44, bottom: 44, left: 56, right: 56 },
  },
  {
    id: "spacious",
    label: "Rộng rãi",
    description: "Tránh lẹm viền màn chiếu",
    padding: { top: 72, bottom: 72, left: 96, right: 96 },
  },
];

/** Chuẩn hóa vùng đệm slide về khoảng an toàn (px) theo từng chiều ngang/dọc. */
export function normalizeSlidePadding(padding?: Partial<SlidePadding> | null): SlidePadding {
  if (!padding || typeof padding !== "object") {
    return { ...DEFAULT_SLIDE_PADDING };
  }
  const clamp = (val: unknown, fallback: number, max: number) => {
    if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
    return Math.min(max, Math.max(MIN_SLIDE_PADDING_PX, Math.round(val)));
  };
  return {
    top: clamp(padding.top, DEFAULT_SLIDE_PADDING.top, MAX_SLIDE_PADDING_Y_PX),
    bottom: clamp(padding.bottom, DEFAULT_SLIDE_PADDING.bottom, MAX_SLIDE_PADDING_Y_PX),
    left: clamp(padding.left, DEFAULT_SLIDE_PADDING.left, MAX_SLIDE_PADDING_X_PX),
    right: clamp(padding.right, DEFAULT_SLIDE_PADDING.right, MAX_SLIDE_PADDING_X_PX),
  };
}

/** Kiểm tra xem vùng đệm truyền vào có trùng khớp vùng đệm mặc định hay không. */
export function isDefaultSlidePadding(padding?: Partial<SlidePadding> | null): boolean {
  if (!padding) return true;
  const norm = normalizeSlidePadding(padding);
  return (
    norm.top === DEFAULT_SLIDE_PADDING.top &&
    norm.bottom === DEFAULT_SLIDE_PADDING.bottom &&
    norm.left === DEFAULT_SLIDE_PADDING.left &&
    norm.right === DEFAULT_SLIDE_PADDING.right
  );
}

/** Chuẩn hóa tỉ lệ khung hình slide về `"4:3"` hoặc `"16:9"`. */
export function normalizeAspectRatio(value?: unknown): SlideAspectRatio {
  return value === "4:3" ? "4:3" : "16:9";
}

/** Tìm preset vùng đệm khớp hoàn toàn với giá trị hiện tại (nếu có). */
export function findSlidePaddingPreset(padding?: Partial<SlidePadding> | null) {
  const norm = normalizeSlidePadding(padding);
  return SLIDE_PADDING_PRESETS.find(
    (preset) =>
      norm.top === preset.padding.top &&
      norm.bottom === preset.padding.bottom &&
      norm.left === preset.padding.left &&
      norm.right === preset.padding.right,
  );
}

/** Xác định giao diện hiệu lực cho một section (section Hình ảnh luôn tách biệt trên nền trắng `pure-white`). */
export function resolveEffectiveSectionTheme(
  section: MassSection,
  fallbackThemeId: MassThemeId,
  fallbackCustomTheme?: CustomSlideTheme,
): { themeId: MassThemeId; customTheme?: CustomSlideTheme } {
  if (section.kind === "image") {
    return { themeId: "pure-white", customTheme: undefined };
  }
  const themeId: MassThemeId = section.themeId ?? fallbackThemeId;
  const customTheme: CustomSlideTheme | undefined =
    themeId === "custom"
      ? { ...(section.customTheme ?? fallbackCustomTheme ?? DEFAULT_CUSTOM_THEME) }
      : section.themeId
        ? (section.customTheme ?? fallbackCustomTheme)
        : fallbackCustomTheme;
  return { themeId, customTheme };
}

/** Ưu tiên vùng đệm chung của bài trình chiếu, sau đó đến vùng đệm riêng của section rồi mặc định. */
export function resolveSectionSlidePadding(
  section?: MassSection | null,
  massPadding?: Partial<SlidePadding> | null,
): SlidePadding {
  if (massPadding) return normalizeSlidePadding(massPadding);
  if (section && section.kind !== "image" && section.style?.slidePadding) {
    return normalizeSlidePadding(section.style.slidePadding);
  }
  return { ...DEFAULT_SLIDE_PADDING };
}

export type SlideBoxIn = {
  x: number;
  y: number;
  w: number;
  h: number;
};

/** Kích thước chuẩn của PowerPoint: LAYOUT_WIDE (13.333" x 7.5" = 1280x720px) và LAYOUT_4x3 (10" x 7.5" = 960x720px). */
export function getSlideDimensions(aspectRatio: SlideAspectRatio) {
  if (aspectRatio === "4:3") {
    return { widthIn: 10, heightIn: 7.5, widthPx: 960, heightPx: 720 };
  }
  return { widthIn: 13.333, heightIn: 7.5, widthPx: 1280, heightPx: 720 };
}

/** Tọa độ hộp Tiêu đề và Nội dung tính theo inch — dùng chung 1:1 giữa xem trước web và file .pptx. */
export function getSlideLayoutBoxes(
  aspectRatio: SlideAspectRatio,
  hasHeading: boolean,
  hasBody: boolean,
  padding?: Partial<SlidePadding> | null,
): { headingBox?: SlideBoxIn; bodyBox?: SlideBoxIn; safeAreaBox: SlideBoxIn } {
  const { widthIn, heightIn } = getSlideDimensions(aspectRatio);
  const normPad = normalizeSlidePadding(padding);
  const isDefaultPad = isDefaultSlidePadding(normPad);

  const leftIn = isDefaultPad ? 0.25 : Number((normPad.left / SLIDE_DPI).toFixed(3));
  const rightIn = isDefaultPad ? 0.25 : Number((normPad.right / SLIDE_DPI).toFixed(3));
  const topIn = isDefaultPad ? 0.2 : Number((normPad.top / SLIDE_DPI).toFixed(3));
  const bottomIn = isDefaultPad ? 0.2 : Number((normPad.bottom / SLIDE_DPI).toFixed(3));

  const contentW = Number(Math.max(2, widthIn - leftIn - rightIn).toFixed(3));
  const availH = Number(Math.max(1.5, heightIn - topIn - bottomIn).toFixed(3));
  const safeAreaBox: SlideBoxIn = { x: leftIn, y: topIn, w: contentW, h: availH };

  if (hasHeading && hasBody) {
    const headingH = Number(Math.min(1.05, Math.max(0.65, availH * 0.22)).toFixed(3));
    const gap = 0.12;
    const bodyY = Number((topIn + headingH + gap).toFixed(3));
    const bodyH = Number(Math.max(0.8, heightIn - bodyY - bottomIn).toFixed(3));
    return {
      headingBox: { x: leftIn, y: topIn, w: contentW, h: headingH },
      bodyBox: { x: leftIn, y: bodyY, w: contentW, h: bodyH },
      safeAreaBox,
    };
  }

  if (hasHeading) {
    return {
      headingBox: { x: leftIn, y: topIn, w: contentW, h: availH },
      safeAreaBox,
    };
  }

  return {
    bodyBox: { x: leftIn, y: topIn, w: contentW, h: availH },
    safeAreaBox,
  };
}

export type PresetThemeId = Exclude<MassThemeId, "custom">;

export type MassThemeConfig = {
  id: PresetThemeId;
  label: string;
  swatchClass: string;
  canvasClass: string;
  overlayClass: string;
  titleClass: string;
  bodyClass: string;
  mutedClass: string;
};

export const PRESET_THEMES: Record<PresetThemeId, MassThemeConfig> = {
  "pure-white": {
    id: "pure-white",
    label: "Nền Trắng (Mặc định)",
    swatchClass: "bg-white border border-slate-300",
    canvasClass: "bg-white text-slate-950 border border-slate-200",
    overlayClass: "",
    titleClass: "text-red-600",
    bodyClass: "text-slate-950",
    mutedClass: "text-slate-500",
  },
  "warm-light": {
    id: "warm-light",
    label: "Trắng Kem Trang Nhã",
    swatchClass: "bg-[#f8f3e9] border border-amber-300",
    canvasClass: "bg-[#fbf8f1] text-slate-900 border border-amber-200/70",
    overlayClass:
      "bg-[radial-gradient(circle_at_85%_10%,rgba(217,119,6,.12),transparent_42%),linear-gradient(140deg,#fdfbf6,#f3ead8)]",
    titleClass: "text-amber-800",
    bodyClass: "text-slate-900",
    mutedClass: "text-slate-500",
  },
  "lenten-violet": {
    id: "lenten-violet",
    label: "Tím Mùa Chay / Vọng",
    swatchClass: "bg-[#3f2459]",
    canvasClass: "bg-[#341d4b] text-white",
    overlayClass:
      "bg-[radial-gradient(circle_at_75%_0%,rgba(216,180,254,.28),transparent_40%),linear-gradient(130deg,#251338,#4d2a70_55%,#221133)]",
    titleClass: "text-amber-200",
    bodyClass: "text-white",
    mutedClass: "text-white/60",
  },
  "feast-red": {
    id: "feast-red",
    label: "Đỏ Lễ Trọng",
    swatchClass: "bg-[#6b1d28]",
    canvasClass: "bg-[#5a1620] text-white",
    overlayClass:
      "bg-[radial-gradient(circle_at_80%_0%,rgba(251,191,36,.32),transparent_38%),linear-gradient(130deg,#420e16,#7c212e_55%,#3c0d14)]",
    titleClass: "text-amber-200",
    bodyClass: "text-white",
    mutedClass: "text-white/60",
  },
};

export const DEFAULT_CUSTOM_THEME: CustomSlideTheme = {
  mode: "gradient",
  colorFrom: "#f8fafc",
  colorTo: "#e2e8f0",
  angle: 135,
  textColor: "dark",
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** Chuẩn hóa mã màu hex 6 ký tự (có tiền tố `#`), trả về `fallback` nếu không hợp lệ. */
export function normalizeHexColor(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (HEX_COLOR_RE.test(trimmed)) return trimmed;
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed}`;
  return fallback;
}

/** Tạo CSS background cho giao diện slide tùy chỉnh (đơn sắc hoặc chuyển sắc). */
export function getCustomThemeBackgroundStyle(custom: CustomSlideTheme): CSSProperties {
  const from = normalizeHexColor(custom.colorFrom, DEFAULT_CUSTOM_THEME.colorFrom);
  const to = normalizeHexColor(custom.colorTo, DEFAULT_CUSTOM_THEME.colorTo);
  if (custom.mode === "solid") {
    return { backgroundColor: from };
  }
  return { backgroundImage: `linear-gradient(${custom.angle}deg, ${from}, ${to})` };
}

/** Giải mã bộ lớp Tailwind và inline style từ `themeId` và `customTheme` của slide. */
export function resolveSlideTheme(themeId: MassThemeId, customTheme?: CustomSlideTheme) {
  if (themeId === "custom") {
    const custom = customTheme ?? DEFAULT_CUSTOM_THEME;
    const isDarkText = custom.textColor === "dark";
    return {
      canvasClass: isDarkText ? "text-slate-950 border border-slate-200/80" : "text-white",
      canvasStyle: getCustomThemeBackgroundStyle(custom),
      overlayClass: "",
      titleClass: isDarkText ? "text-red-600" : "text-amber-200",
      bodyClass: isDarkText ? "text-slate-950" : "text-white",
      mutedClass: isDarkText ? "text-slate-600" : "text-white/60",
    };
  }

  const preset = PRESET_THEMES[themeId] ?? PRESET_THEMES["pure-white"];
  return {
    canvasClass: preset.canvasClass,
    canvasStyle: undefined as CSSProperties | undefined,
    overlayClass: preset.overlayClass,
    titleClass: preset.titleClass,
    bodyClass: preset.bodyClass,
    mutedClass: preset.mutedClass,
  };
}

export const SLIDE_FONT_OPTIONS: {
  value: SlideFontFamily;
  label: string;
  cssFont: string;
  pptxFont: string;
  widthScale: number;
}[] = [
  { value: "Arial", label: "Arial (Mặc định)", cssFont: "Arial, Helvetica, sans-serif", pptxFont: "Arial", widthScale: 1 },
  {
    value: "Times New Roman",
    label: "Times New Roman",
    cssFont: '"Times New Roman", Times, serif',
    pptxFont: "Times New Roman",
    widthScale: 0.9,
  },
  {
    value: "Calibri",
    label: "Calibri",
    cssFont: 'Calibri, "Segoe UI", sans-serif',
    pptxFont: "Calibri",
    widthScale: 0.87,
  },
  { value: "Georgia", label: "Georgia", cssFont: "Georgia, serif", pptxFont: "Georgia", widthScale: 1.12 },
  { value: "Tahoma", label: "Tahoma", cssFont: "Tahoma, Geneva, sans-serif", pptxFont: "Tahoma", widthScale: 1.04 },
  { value: "Verdana", label: "Verdana", cssFont: "Verdana, Geneva, sans-serif", pptxFont: "Verdana", widthScale: 1.16 },
];

/** Tra cứu cấu hình phông chữ slide theo tên, mặc định trả về Arial. */
export function getSlideFontOption(font?: SlideFontFamily) {
  return SLIDE_FONT_OPTIONS.find((item) => item.value === font) ?? SLIDE_FONT_OPTIONS[0];
}

export const MIN_SLIDE_FONT_PT = 28;
export const MAX_SLIDE_FONT_PT = 140;
export const MIN_TITLE_FONT_PT = 20;
export const MAX_TITLE_FONT_PT = 140;

export function clampSlideFontPt(pt: number): number {
  if (!Number.isFinite(pt)) return 85;
  return Math.min(MAX_SLIDE_FONT_PT, Math.max(MIN_SLIDE_FONT_PT, Math.round(pt)));
}

export function clampTitleFontPt(pt: number): number {
  if (!Number.isFinite(pt)) return 70;
  return Math.min(MAX_TITLE_FONT_PT, Math.max(MIN_TITLE_FONT_PT, Math.round(pt)));
}

export function clampLineSpacingPt(pt: number, fontSizePt: number): number {
  const minPt = Math.max(16, Math.round(fontSizePt * 0.85));
  const maxPt = Math.round(fontSizePt * 2.5);
  if (!Number.isFinite(pt)) return fontSizePt === 85 ? 105 : Math.round(fontSizePt * 1.24);
  return Math.min(maxPt, Math.max(minPt, Math.round(pt)));
}

/** Cỡ chữ & khoảng cách dòng tính bằng Point (pt) chuẩn dùng đồng bộ cho cả web (1280x720 / 960x720) và PowerPoint. */
export function getSlideTypography(
  fontSize: TextStyle["fontSize"],
  customFontSizePt?: number,
  customLineSpacingPt?: number,
): { fontSizePt: number; lineSpacingPt: number } {
  let fontSizePt = 85;
  let defaultLinePt = 105;
  if (typeof customFontSizePt === "number" && Number.isFinite(customFontSizePt)) {
    fontSizePt = clampSlideFontPt(customFontSizePt);
    defaultLinePt = fontSizePt === 85 ? 105 : Math.round(fontSizePt * 1.2);
  } else if (fontSize === "medium") {
    fontSizePt = 44;
    defaultLinePt = 54;
  } else if (fontSize === "large") {
    fontSizePt = 56;
    defaultLinePt = 68;
  }
  const lineSpacingPt =
    typeof customLineSpacingPt === "number" && Number.isFinite(customLineSpacingPt)
      ? clampLineSpacingPt(customLineSpacingPt, fontSizePt)
      : defaultLinePt;
  return { fontSizePt, lineSpacingPt };
}

/** Cỡ chữ tiêu đề tính bằng Point (pt) chuẩn dùng đồng bộ cho cả web và PowerPoint. */
export function getTitleTypography(
  fontSize: TextStyle["fontSize"],
  customFontSizePt?: number,
  customLineSpacingPt?: number,
): { fontSizePt: number; lineSpacingPt: number } {
  let fontSizePt = 42;
  let defaultLinePt = 50;
  if (typeof customFontSizePt === "number" && Number.isFinite(customFontSizePt)) {
    fontSizePt = clampTitleFontPt(customFontSizePt);
    defaultLinePt = Math.round(fontSizePt * 1.18);
  } else if (fontSize === "medium") {
    fontSizePt = 34;
    defaultLinePt = 42;
  } else if (fontSize === "xlarge") {
    fontSizePt = 52;
    defaultLinePt = 62;
  }
  const lineSpacingPt =
    typeof customLineSpacingPt === "number" && Number.isFinite(customLineSpacingPt)
      ? clampLineSpacingPt(customLineSpacingPt, fontSizePt)
      : defaultLinePt;
  return { fontSizePt, lineSpacingPt };
}

export type SlidePreviewItem = {
  id: string;
  kind: MassSection["kind"];
  heading?: string;
  headingFont?: SlideFontFamily;
  headingPt?: number;
  headingLinePt?: number;
  headingColor?: string;
  headingAlign?: SlideTextAlign;
  subheading?: string;
  bodyPrefix?: string;
  body?: string;
  bodyFont?: SlideFontFamily;
  bodyPt?: number;
  bodyLinePt?: number;
  bodyColor?: string;
  bodyAlign?: SlideTextAlign;
  backgroundImage?: SlideBackgroundImage;
  images?: SlideImageItem[];
  imageUrl?: string;
  imageFit?: ImageFitMode;
  transition?: SlideTransitionConfig;
  partLabel?: string;
  emptyHint?: string;
};
