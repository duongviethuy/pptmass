"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Mở cửa sổ màn hình chiếu cho cộng đoàn (dùng chung cho MassEditor và PresenterConsole). */
export function openAudienceWindow(sessionId: string): Window | null {
  if (typeof window === "undefined") return null;
  return window.open(
    `/present?session=${encodeURIComponent(sessionId)}`,
    "pptmass-audience-screen",
    "popup=yes,width=1280,height=720,menubar=no,toolbar=no,location=no,status=no",
  );
}

/** Tự động ẩn thanh điều khiển và con trỏ chuột sau khoảng thời gian không thao tác (mặc định 2.2s). */
export function useIdleAutoHide(delayMs = 2200) {
  const [showChrome, setShowChrome] = useState(true);
  const timerRef = useRef<number | null>(null);

  const revealChrome = useCallback(() => {
    setShowChrome(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setShowChrome(false), delayMs);
  }, [delayMs]);

  useEffect(() => {
    timerRef.current = window.setTimeout(() => setShowChrome(false), delayMs);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [delayMs]);

  return { showChrome, revealChrome };
}
