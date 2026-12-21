import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { buildDynamicFaviconSvg } from "@/lib/brand-logo-svg";
import {
  DEFAULT_FAVORITE_COLOR,
  FAVORITE_COLOR_COOKIE_NAME,
  isValidFavoriteColor,
  normalizeFavoriteColor,
  parseFavoriteColorCookie,
  resolveAccentPalette,
} from "@/lib/theme-colors";

/** Trả về favicon SVG động theo màu chủ đạo (ưu tiên tham số `?c=`, fallback về cookie `pptmass_theme` và màu mặc định). */
export async function GET(request: NextRequest) {
  const queryColor = request.nextUrl.searchParams.get("c");
  const hasExplicitColor = isValidFavoriteColor(queryColor);

  let effectiveColor = DEFAULT_FAVORITE_COLOR;
  if (hasExplicitColor) {
    effectiveColor = normalizeFavoriteColor(queryColor);
  } else {
    const cookieStore = await cookies();
    const parsed = parseFavoriteColorCookie(cookieStore.get(FAVORITE_COLOR_COOKIE_NAME)?.value);
    if (parsed) {
      effectiveColor = parsed;
    }
  }

  const palette = resolveAccentPalette(effectiveColor);
  const svg = buildDynamicFaviconSvg(palette["700"], palette["300"]);

  return new NextResponse(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": hasExplicitColor
        ? "public, max-age=86400, immutable"
        : "private, no-store, max-age=0",
    },
  });
}
