"use client";

import { useEffect } from "react";

import {
  DEFAULT_FAVORITE_COLOR,
  applyFavoriteColorToDocument,
  getActiveClientFavoriteColor,
  normalizeFavoriteColor,
} from "@/lib/theme-colors";

/** Đồng bộ màu yêu thích của tài khoản đang đăng nhập lên biến CSS toàn cục (`:root`) ngay trên trình duyệt. */
export function UserThemeClientSync({
  favoriteColor,
  userId,
}: {
  favoriteColor?: string | null;
  userId?: string | null;
}) {
  const normalized = normalizeFavoriteColor(favoriteColor);

  useEffect(() => {
    if (!userId) {
      applyFavoriteColorToDocument(DEFAULT_FAVORITE_COLOR, false);
      return;
    }

    // Nếu người dùng vừa đổi màu trong phiên hiện tại, giữ nguyên màu mới nhất tránh bị RSC prefetch cũ ghi đè
    const activeClientColor = getActiveClientFavoriteColor(userId);
    const effectiveColor = activeClientColor ?? normalized;
    applyFavoriteColorToDocument(effectiveColor, true, userId);
  }, [normalized, userId]);

  return null;
}
