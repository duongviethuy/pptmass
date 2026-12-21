import type { CSSProperties } from "react";

import type {
  SlideTransitionConfig,
  SlideTransitionDirection,
  SlideTransitionType,
} from "@/lib/pptmass-types";

export const TRANSITION_MIN_DURATION_MS = 200;
export const TRANSITION_MAX_DURATION_MS = 2000;
export const TRANSITION_DEFAULT_DURATION_MS = 500;

export const TRANSITION_MIN_DELAY_MS = 0;
export const TRANSITION_MAX_DELAY_MS = 3000;
export const TRANSITION_DEFAULT_DELAY_MS = 0;

export const DEFAULT_SLIDE_TRANSITION: SlideTransitionConfig = {
  type: "none",
  durationMs: TRANSITION_DEFAULT_DURATION_MS,
  delayMs: TRANSITION_DEFAULT_DELAY_MS,
  direction: "left",
};

export const SLIDE_TRANSITION_OPTIONS: Array<{
  value: SlideTransitionType;
  label: string;
  description: string;
}> = [
  { value: "none", label: "Không có", description: "Chuyển tức thì" },
  { value: "fade", label: "Mờ dần", description: "Êm dịu, trang trọng" },
  { value: "push", label: "Đẩy nhẹ", description: "Trượt mượt theo hướng" },
  { value: "zoom", label: "Thu phóng", description: "Phóng nhẹ vào giữa" },
];

export const SLIDE_TRANSITION_DIRECTIONS: Array<{
  value: SlideTransitionDirection;
  label: string;
  pptxDir: "l" | "r" | "u" | "d";
}> = [
  { value: "left", label: "Sang trái", pptxDir: "l" },
  { value: "right", label: "Sang phải", pptxDir: "r" },
  { value: "up", label: "Lên trên", pptxDir: "u" },
  { value: "down", label: "Xuống dưới", pptxDir: "d" },
];

const VALID_TYPES = new Set<SlideTransitionType>(["none", "fade", "push", "zoom"]);
const VALID_DIRECTIONS = new Set<SlideTransitionDirection>(["left", "right", "up", "down"]);

export function clampTransitionDurationMs(value: number): number {
  if (!Number.isFinite(value)) return TRANSITION_DEFAULT_DURATION_MS;
  const rounded = Math.round(value / 50) * 50;
  return Math.min(TRANSITION_MAX_DURATION_MS, Math.max(TRANSITION_MIN_DURATION_MS, rounded));
}

export function clampTransitionDelayMs(value: number): number {
  if (!Number.isFinite(value)) return TRANSITION_DEFAULT_DELAY_MS;
  const rounded = Math.round(value / 50) * 50;
  return Math.min(TRANSITION_MAX_DELAY_MS, Math.max(TRANSITION_MIN_DELAY_MS, rounded));
}

/**
 * Chuẩn hóa cấu hình hiệu ứng trước khi lưu vào DB hoặc gửi xuất PPTX.
 * Trả về `undefined` khi hiệu ứng là `"none"` để giữ payload gọn nhẹ và tương thích bài cũ.
 */
export function normalizeSlideTransition(
  input: Partial<SlideTransitionConfig> | null | undefined,
): SlideTransitionConfig | undefined {
  if (!input || typeof input !== "object") return undefined;
  const type: SlideTransitionType =
    typeof input.type === "string" && VALID_TYPES.has(input.type as SlideTransitionType)
      ? (input.type as SlideTransitionType)
      : "none";
  if (type === "none") return undefined;

  const durationMs = clampTransitionDurationMs(
    typeof input.durationMs === "number" ? input.durationMs : TRANSITION_DEFAULT_DURATION_MS,
  );
  const delayMs = clampTransitionDelayMs(
    typeof input.delayMs === "number" ? input.delayMs : TRANSITION_DEFAULT_DELAY_MS,
  );

  if (type === "push") {
    const direction: SlideTransitionDirection =
      typeof input.direction === "string" && VALID_DIRECTIONS.has(input.direction as SlideTransitionDirection)
        ? (input.direction as SlideTransitionDirection)
        : "left";
    return { type, durationMs, delayMs, direction };
  }

  return { type, durationMs, delayMs };
}

/** Luôn trả về cấu hình đầy đủ (có fallback mặc định) để bind thẳng vào UI control. */
export function resolveEffectiveSlideTransition(
  input: Partial<SlideTransitionConfig> | null | undefined,
): SlideTransitionConfig {
  const normalized = normalizeSlideTransition(input);
  if (!normalized) {
    return { ...DEFAULT_SLIDE_TRANSITION };
  }
  return {
    type: normalized.type,
    durationMs: normalized.durationMs,
    delayMs: normalized.delayMs,
    direction: normalized.direction ?? "left",
  };
}

/** Định dạng số mili-giây sang nhãn giây gọn đẹp (VD: `500` → `"0.5s"`). */
export function formatTransitionSeconds(ms: number): string {
  const sec = ms / 1000;
  return `${sec.toFixed(1)}s`;
}

/** Lấy nhãn tiếng Việt ngắn gọn của hiệu ứng (dùng trên summary tab Thiết kế). */
export function getSlideTransitionLabel(input: Partial<SlideTransitionConfig> | null | undefined): string {
  const resolved = resolveEffectiveSlideTransition(input);
  const found = SLIDE_TRANSITION_OPTIONS.find((item) => item.value === resolved.type);
  if (!found || resolved.type === "none") return "Không có";
  return `${found.label} · ${formatTransitionSeconds(resolved.durationMs)}`;
}

/**
 * Trả về class CSS animation và inline style tương ứng cho hiệu ứng chuyển slide trên trình chiếu web & xem thử editor.
 */
export function getSlideTransitionAnimationProps(
  input: Partial<SlideTransitionConfig> | null | undefined,
): { className: string; style?: CSSProperties } {
  const normalized = normalizeSlideTransition(input);
  if (!normalized) return { className: "" };

  let className = "";
  if (normalized.type === "fade") {
    className = "slide-transition-fade";
  } else if (normalized.type === "zoom") {
    className = "slide-transition-zoom";
  } else if (normalized.type === "push") {
    const dir = normalized.direction ?? "left";
    className = `slide-transition-push-${dir}`;
  }

  return {
    className,
    style: {
      animationDuration: `${normalized.durationMs}ms`,
      animationDelay: `${normalized.delayMs}ms`,
      animationFillMode: "both",
      animationTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
    },
  };
}

/**
 * Tạo thẻ `<p:transition>` chuẩn OpenXML (PowerPoint 2010–365) cho 1 slide.
 * - `spd` đảm bảo tương thích ngược với PowerPoint cũ.
 * - `p14:dur` đặt chính xác thời lượng theo mili-giây trên PowerPoint hiện đại.
 */
export function buildPptxTransitionXml(input: Partial<SlideTransitionConfig> | null | undefined): string | null {
  const normalized = normalizeSlideTransition(input);
  if (!normalized) return null;

  const spd: "fast" | "med" | "slow" =
    normalized.durationMs <= 400 ? "fast" : normalized.durationMs <= 900 ? "med" : "slow";

  let inner = "";
  if (normalized.type === "fade") {
    inner = "<p:fade/>";
  } else if (normalized.type === "zoom") {
    inner = '<p:zoom dir="in"/>';
  } else if (normalized.type === "push") {
    const dirMeta = SLIDE_TRANSITION_DIRECTIONS.find((d) => d.value === (normalized.direction ?? "left"));
    inner = `<p:push dir="${dirMeta?.pptxDir ?? "l"}"/>`;
  }

  if (!inner) return null;

  return `<p:transition xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" spd="${spd}" p14:dur="${normalized.durationMs}" advClick="1">${inner}</p:transition>`;
}

/**
 * Chèn thẻ `<p:transition>` vào đúng vị trí theo lược đồ OpenXML `CT_Slide`
 * (ngay trước `<p:timing>`, `<p:extLst>`, hoặc `</p:sld>`).
 */
export function injectPptxTransitionXml(
  slideXml: string,
  input: Partial<SlideTransitionConfig> | null | undefined,
): string {
  const transitionXml = buildPptxTransitionXml(input);
  if (!transitionXml) return slideXml;

  // Xóa thẻ <p:transition> cũ nếu có để tránh trùng lặp
  const withoutOld = slideXml.replace(/<p:transition\b[^>]*>[\s\S]*?<\/p:transition>|<p:transition\b[^>]*\/>/g, "");

  if (withoutOld.includes("<p:timing")) {
    return withoutOld.replace("<p:timing", `${transitionXml}<p:timing`);
  }
  if (withoutOld.includes("<p:extLst")) {
    return withoutOld.replace("<p:extLst", `${transitionXml}<p:extLst`);
  }
  if (withoutOld.includes("</p:sld>")) {
    return withoutOld.replace("</p:sld>", `${transitionXml}</p:sld>`);
  }
  return withoutOld;
}
