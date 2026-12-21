import { buildDynamicFaviconDataUrl } from "@/lib/brand-logo-svg";

export type AccentShadeKey =
  | "50"
  | "100"
  | "200"
  | "300"
  | "400"
  | "500"
  | "600"
  | "700"
  | "800"
  | "900"
  | "950";

export type AccentPalette = Record<AccentShadeKey, string>;

export type FavoriteColorPreset = {
  id: string;
  label: string;
  swatchHex: string;
  palette: AccentPalette;
};

export const DEFAULT_FAVORITE_COLOR = "violet";
export const FAVORITE_COLOR_COOKIE_NAME = "pptmass_theme";

type ActiveThemeWindow = Window & {
  __pptmassActiveTheme?: {
    userId: string | null;
    color: string;
    updatedAt: number;
  };
};

export const FAVORITE_COLOR_PRESETS: FavoriteColorPreset[] = [
  {
    id: "violet",
    label: "Tím (Mặc định)",
    swatchHex: "#7c3aed",
    palette: {
      "50": "#f5f3ff",
      "100": "#ede9fe",
      "200": "#ddd6fe",
      "300": "#c4b5fd",
      "400": "#a78bfa",
      "500": "#8b5cf6",
      "600": "#7c3aed",
      "700": "#6d28d9",
      "800": "#5b21b6",
      "900": "#4c1d95",
      "950": "#2b1648",
    },
  },
  {
    id: "indigo",
    label: "Xanh chàm",
    swatchHex: "#4f46e5",
    palette: {
      "50": "#eef2ff",
      "100": "#e0e7ff",
      "200": "#c7d2fe",
      "300": "#a5b4fc",
      "400": "#818cf8",
      "500": "#6366f1",
      "600": "#4f46e5",
      "700": "#4338ca",
      "800": "#3730a3",
      "900": "#312e81",
      "950": "#1e1b4b",
    },
  },
  {
    id: "blue",
    label: "Xanh dương",
    swatchHex: "#2563eb",
    palette: {
      "50": "#eff6ff",
      "100": "#dbeafe",
      "200": "#bfdbfe",
      "300": "#93c5fd",
      "400": "#60a5fa",
      "500": "#3b82f6",
      "600": "#2563eb",
      "700": "#1d4ed8",
      "800": "#1e40af",
      "900": "#1e3a8a",
      "950": "#172554",
    },
  },
  {
    id: "sky",
    label: "Xanh da trời",
    swatchHex: "#0284c7",
    palette: {
      "50": "#f0f9ff",
      "100": "#e0f2fe",
      "200": "#bae6fd",
      "300": "#7dd3fc",
      "400": "#38bdf8",
      "500": "#0ea5e9",
      "600": "#0284c7",
      "700": "#0369a1",
      "800": "#075985",
      "900": "#0c4a6e",
      "950": "#082f49",
    },
  },
  {
    id: "teal",
    label: "Xanh cổ vịt",
    swatchHex: "#0d9488",
    palette: {
      "50": "#f0fdfa",
      "100": "#ccfbf1",
      "200": "#99f6e4",
      "300": "#5eead4",
      "400": "#2dd4bf",
      "500": "#14b8a6",
      "600": "#0d9488",
      "700": "#0f766e",
      "800": "#115e59",
      "900": "#134e4a",
      "950": "#042f2e",
    },
  },
  {
    id: "emerald",
    label: "Xanh lục bảo",
    swatchHex: "#059669",
    palette: {
      "50": "#ecfdf5",
      "100": "#d1fae5",
      "200": "#a7f3d0",
      "300": "#6ee7b7",
      "400": "#34d399",
      "500": "#10b981",
      "600": "#059669",
      "700": "#047857",
      "800": "#065f46",
      "900": "#064e3b",
      "950": "#022c22",
    },
  },
  {
    id: "amber",
    label: "Vàng hổ phách",
    swatchHex: "#d97706",
    palette: {
      "50": "#fffbeb",
      "100": "#fef3c7",
      "200": "#fde68a",
      "300": "#fcd34d",
      "400": "#fbbf24",
      "500": "#f59e0b",
      "600": "#d97706",
      "700": "#b45309",
      "800": "#92400e",
      "900": "#78350f",
      "950": "#451a03",
    },
  },
  {
    id: "orange",
    label: "Cam ấm",
    swatchHex: "#ea580c",
    palette: {
      "50": "#fff7ed",
      "100": "#ffedd5",
      "200": "#fed7aa",
      "300": "#fdba74",
      "400": "#fb923c",
      "500": "#f97316",
      "600": "#ea580c",
      "700": "#c2410c",
      "800": "#9a3412",
      "900": "#7c2d12",
      "950": "#431407",
    },
  },
  {
    id: "rose",
    label: "Đỏ hồng",
    swatchHex: "#e11d48",
    palette: {
      "50": "#fff1f2",
      "100": "#ffe4e6",
      "200": "#fecdd3",
      "300": "#fda4af",
      "400": "#fb7185",
      "500": "#f43f5e",
      "600": "#e11d48",
      "700": "#be123c",
      "800": "#9f1239",
      "900": "#881337",
      "950": "#4c0519",
    },
  },
  {
    id: "pink",
    label: "Hồng sen",
    swatchHex: "#db2777",
    palette: {
      "50": "#fdf2f8",
      "100": "#fce7f3",
      "200": "#fbcfe8",
      "300": "#f9a8d4",
      "400": "#f472b6",
      "500": "#ec4899",
      "600": "#db2777",
      "700": "#be185d",
      "800": "#9d174d",
      "900": "#831843",
      "950": "#500724",
    },
  },
];

const PRESET_MAP = new Map<string, FavoriteColorPreset>(
  FAVORITE_COLOR_PRESETS.map((preset) => [preset.id, preset]),
);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidFavoriteColor(value: string | undefined | null): boolean {
  if (!value) return false;
  const trimmed = value.trim().toLowerCase();
  return PRESET_MAP.has(trimmed) || HEX_COLOR_RE.test(trimmed);
}

export function normalizeFavoriteColor(value?: string | null): string {
  if (!value) return DEFAULT_FAVORITE_COLOR;
  const trimmed = value.trim().toLowerCase();
  if (PRESET_MAP.has(trimmed)) return trimmed;
  if (HEX_COLOR_RE.test(trimmed)) return trimmed;
  if (/^[0-9a-f]{6}$/i.test(trimmed)) return `#${trimmed}`;
  return DEFAULT_FAVORITE_COLOR;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const clean = hex.replace(/^#/, "");
  const r = (Number.parseInt(clean.slice(0, 2), 16) || 0) / 255;
  const g = (Number.parseInt(clean.slice(2, 4), 16) || 0) / 255;
  const b = (Number.parseInt(clean.slice(4, 6), 16) || 0) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function hslToHex(h: number, s: number, l: number): string {
  const sNorm = Math.min(100, Math.max(0, s)) / 100;
  const lNorm = Math.min(100, Math.max(0, l)) / 100;
  const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lNorm - c / 2;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (h >= 0 && h < 60) {
    rPrime = c;
    gPrime = x;
  } else if (h >= 60 && h < 120) {
    rPrime = x;
    gPrime = c;
  } else if (h >= 120 && h < 180) {
    gPrime = c;
    bPrime = x;
  } else if (h >= 180 && h < 240) {
    gPrime = x;
    bPrime = c;
  } else if (h >= 240 && h < 300) {
    rPrime = x;
    bPrime = c;
  } else {
    rPrime = c;
    bPrime = x;
  }

  const toHex = (val: number) =>
    Math.min(255, Math.max(0, Math.round((val + m) * 255)))
      .toString(16)
      .padStart(2, "0");

  return `#${toHex(rPrime)}${toHex(gPrime)}${toHex(bPrime)}`;
}

/** Sinh dải màu 50–950 hài hòa từ một mã màu #HEX bất kỳ do người dùng tự chọn. */
function buildCustomHexPalette(hex: string): AccentPalette {
  const { h, s } = hexToHsl(hex);
  const sat = Math.max(22, s);
  return {
    "50": hslToHex(h, Math.min(100, sat + 10), 97),
    "100": hslToHex(h, Math.min(100, sat + 8), 93),
    "200": hslToHex(h, Math.min(96, sat + 5), 86),
    "300": hslToHex(h, Math.min(92, sat + 2), 75),
    "400": hslToHex(h, sat, 63),
    "500": hslToHex(h, sat, 53),
    "600": hex,
    "700": hslToHex(h, Math.min(95, sat + 4), 39),
    "800": hslToHex(h, Math.min(92, sat + 4), 32),
    "900": hslToHex(h, Math.min(90, sat + 4), 25),
    "950": hslToHex(h, Math.min(88, sat + 6), 16),
  };
}

export function resolveAccentPalette(color?: string | null): AccentPalette {
  const normalized = normalizeFavoriteColor(color);
  const preset = PRESET_MAP.get(normalized);
  if (preset) return preset.palette;
  if (HEX_COLOR_RE.test(normalized)) {
    const matchedByHex = FAVORITE_COLOR_PRESETS.find((item) => item.swatchHex.toLowerCase() === normalized);
    if (matchedByHex) return matchedByHex.palette;
    return buildCustomHexPalette(normalized);
  }
  return FAVORITE_COLOR_PRESETS[0].palette;
}

export function getFavoriteColorSwatchHex(color?: string | null): string {
  const normalized = normalizeFavoriteColor(color);
  const preset = PRESET_MAP.get(normalized);
  if (preset) return preset.swatchHex;
  if (HEX_COLOR_RE.test(normalized)) return normalized;
  return FAVORITE_COLOR_PRESETS[0].swatchHex;
}

export function getFavoriteColorLabel(color?: string | null): string {
  const normalized = normalizeFavoriteColor(color);
  const preset = PRESET_MAP.get(normalized);
  if (preset) return preset.label;
  if (HEX_COLOR_RE.test(normalized)) return `Tùy chỉnh (${normalized.toUpperCase()})`;
  return FAVORITE_COLOR_PRESETS[0].label;
}

export function parseFavoriteColorCookie(
  cookieValue: string | undefined | null,
  userId?: string | null,
): string | null {
  if (!cookieValue) return null;
  let decoded = cookieValue.trim();
  try {
    decoded = decodeURIComponent(decoded).trim();
  } catch {
    // ignore malformed URI encoding
  }
  if (!decoded) return null;

  if (decoded.includes(":")) {
    const colonIdx = decoded.indexOf(":");
    const cookieUserId = decoded.slice(0, colonIdx).trim();
    const rawColor = decoded.slice(colonIdx + 1).trim();
    if (userId && cookieUserId && cookieUserId !== userId) {
      return null;
    }
    return isValidFavoriteColor(rawColor) ? normalizeFavoriteColor(rawColor) : null;
  }

  return isValidFavoriteColor(decoded) ? normalizeFavoriteColor(decoded) : null;
}

function buildAccentCssEntries(palette: AccentPalette): Array<[string, string]> {
  const entries: Array<[string, string]> = [];
  for (const [shade, hex] of Object.entries(palette) as Array<[AccentShadeKey, string]>) {
    entries.push([`--accent-${shade}`, hex]);
    entries.push([`--color-violet-${shade}`, hex]);
    entries.push([`--color-purple-${shade}`, hex]);
  }
  entries.push(
    ["--primary", palette["700"]],
    ["--secondary", palette["50"]],
    ["--secondary-foreground", palette["950"]],
    ["--accent", palette["100"]],
    ["--accent-foreground", palette["800"]],
    ["--ring", palette["400"]],
    ["--sidebar-primary", palette["700"]],
    ["--sidebar-accent", palette["100"]],
    ["--sidebar-accent-foreground", palette["800"]],
    ["--sidebar-ring", palette["400"]],
  );
  return entries;
}

export function buildAccentStyleText(color?: string | null): string {
  const palette = resolveAccentPalette(color);
  return buildAccentCssEntries(palette)
    .map(([name, value]) => `${name}:${value};`)
    .join("");
}

export function getActiveClientFavoriteColor(userId?: string | null): string | null {
  if (typeof window === "undefined") return null;
  const active = (window as ActiveThemeWindow).__pptmassActiveTheme;
  if (!active) return null;
  if (userId && active.userId && active.userId !== userId) return null;
  return isValidFavoriteColor(active.color) ? normalizeFavoriteColor(active.color) : null;
}

/** Áp dụng ngay lập tức bộ biến CSS màu yêu thích lên `document.documentElement` và thẻ `<style id="pptmass-user-accent">`. */
export function applyFavoriteColorToDocument(
  color?: string | null,
  persistLocal = true,
  userId?: string | null,
): void {
  if (typeof document === "undefined") return;
  const normalized = normalizeFavoriteColor(color);
  const palette = resolveAccentPalette(normalized);
  const entries = buildAccentCssEntries(palette);
  const root = document.documentElement;

  for (const [name, value] of entries) {
    root.style.setProperty(name, value);
  }

  const styleEl = document.getElementById("pptmass-user-accent");
  if (styleEl) {
    styleEl.textContent = `:root,:host{${entries.map(([name, value]) => `${name}:${value};`).join("")}}`;
  }

  if (persistLocal && typeof window !== "undefined") {
    const effectiveUserId =
      userId ?? (window as ActiveThemeWindow).__pptmassActiveTheme?.userId ?? null;
    (window as ActiveThemeWindow).__pptmassActiveTheme = {
      userId: effectiveUserId,
      color: normalized,
      updatedAt: Date.now(),
    };
    try {
      const cookieVal = effectiveUserId ? `${effectiveUserId}:${normalized}` : normalized;
      document.cookie = `${FAVORITE_COLOR_COOKIE_NAME}=${encodeURIComponent(cookieVal)}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // ignore cookie errors
    }
  }

  // Đồng bộ luôn favicon trên tab trình duyệt theo đúng màu chủ đạo hiện tại.
  // Tạo mới node `#pptmass-dynamic-favicon` để Chrome/Edge ép vẽ lại icon tab ngay lập tức.
  const faviconHref = buildDynamicFaviconDataUrl(palette["700"], palette["300"]);
  const prevDynamic = document.getElementById("pptmass-dynamic-favicon");
  if (prevDynamic) {
    prevDynamic.remove();
  }
  const existingIcons = document.querySelectorAll<HTMLLinkElement>(
    'link[rel="icon"], link[rel="shortcut icon"]',
  );
  for (const link of existingIcons) {
    link.type = "image/svg+xml";
    link.href = faviconHref;
  }
  const dynamicLink = document.createElement("link");
  dynamicLink.id = "pptmass-dynamic-favicon";
  dynamicLink.rel = "icon";
  dynamicLink.type = "image/svg+xml";
  dynamicLink.href = faviconHref;
  document.head.appendChild(dynamicLink);
}
