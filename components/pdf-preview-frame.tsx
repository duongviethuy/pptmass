"use client";

/* eslint-disable @next/next/no-img-element -- rendered PDF pages served from authenticated /api/song-pdf-pages endpoint. */
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { cn } from "@/lib/utils";

function extractSongIdFromPdfSrc(src: string): string | null {
  try {
    const parsed = new URL(src, typeof window !== "undefined" ? window.location.origin : "http://localhost");
    if (parsed.pathname === "/api/download-song-pdf") {
      return parsed.searchParams.get("id")?.trim() || null;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Khung xem trước PDF sạch đẹp, đồng bộ giao diện sáng của PPTMass:
 * - Với PDF bài hát từ server (`/api/download-song-pdf?id=...`): dùng `/api/song-pdf-pages` render từng trang PNG sắc nét
 *   trên nền sáng (không có viền đen/scrollbar mặc định của Chrome PDF viewer, không bị IDM chặn), kèm thanh điều khiển
 *   chuyển trang, phóng to/thu nhỏ, xoay và xem toàn màn hình.
 * - Với tệp `blob:` cục bộ (khi mới chọn ở form tải lên): hiển thị trực tiếp trong `<iframe>`.
 */
export function PdfPreviewFrame({
  src,
  title,
  hashParams = "toolbar=0&navpanes=0&view=FitH",
  className,
  onResolvedUrlChange,
  fullscreen: controlledFullscreen,
  onFullscreenChange,
}: {
  src: string;
  title: string;
  hashParams?: string;
  className?: string;
  onResolvedUrlChange?: (blobUrl: string | null) => void;
  fullscreen?: boolean;
  onFullscreenChange?: (open: boolean) => void;
}) {
  const isAlreadyBlob = src.startsWith("blob:");
  const songId = useMemo(() => (isAlreadyBlob ? null : extractSongIdFromPdfSrc(src)), [src, isAlreadyBlob]);

  const [reloadTick, setReloadTick] = useState(0);
  const [infoState, setInfoState] = useState<{
    key: string;
    pageCount: number | null;
    error: string | null;
  }>({ key: "", pageCount: null, error: null });
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [internalFullscreen, setInternalFullscreen] = useState(false);

  const fullscreen = controlledFullscreen ?? internalFullscreen;
  const setFullscreen = (open: boolean) => {
    setInternalFullscreen(open);
    onFullscreenChange?.(open);
  };

  // Fallback state khi không phải URL /api/download-song-pdf
  const [blobState, setBlobState] = useState<{
    key: string;
    blobUrl: string | null;
    error: string | null;
  }>({ key: "", blobUrl: null, error: null });

  const requestKey = `${src}#${reloadTick}`;

  // Tải thông tin số trang cho custom MuPDF viewer
  useEffect(() => {
    if (!songId) return;
    const controller = new AbortController();
    let cancelled = false;

    onResolvedUrlChange?.(`/api/download-song-pdf?id=${encodeURIComponent(songId)}&inline=1`);

    void (async () => {
      try {
        const res = await fetch(`/api/song-pdf-pages?id=${encodeURIComponent(songId)}&info=1`, {
          signal: controller.signal,
          credentials: "same-origin",
        });
        const payload = (await res.json().catch(() => null)) as { pageCount?: number; error?: string } | null;
        if (!res.ok || !payload?.pageCount) {
          throw new Error(payload?.error ?? "Không thể tải thông tin bản nhạc PDF.");
        }
        if (cancelled) return;
        setInfoState({ key: requestKey, pageCount: payload.pageCount, error: null });
        setCurrentPage(1);
        setZoom(100);
        setRotation(0);
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        setInfoState({
          key: requestKey,
          pageCount: null,
          error: err instanceof Error ? err.message : "Không thể tải bản nhạc PDF.",
        });
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [songId, requestKey, onResolvedUrlChange]);

  // Fallback Blob URL cho tệp ngoài /api/download-song-pdf
  useEffect(() => {
    if (isAlreadyBlob) {
      onResolvedUrlChange?.(src);
      return;
    }
    if (songId) return;

    const controller = new AbortController();
    let createdObjectUrl: string | null = null;
    let cancelled = false;

    void (async () => {
      try {
        const response = await fetch(src, { signal: controller.signal, credentials: "same-origin" });
        if (!response.ok) throw new Error("Không thể tải bản nhạc PDF để xem trước.");
        const buffer = await response.arrayBuffer();
        if (cancelled) return;
        createdObjectUrl = URL.createObjectURL(new Blob([buffer], { type: "application/pdf" }));
        setBlobState({ key: requestKey, blobUrl: createdObjectUrl, error: null });
        onResolvedUrlChange?.(createdObjectUrl);
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        setBlobState({
          key: requestKey,
          blobUrl: null,
          error: err instanceof Error ? err.message : "Không thể tải bản nhạc PDF.",
        });
        onResolvedUrlChange?.(null);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (createdObjectUrl) URL.revokeObjectURL(createdObjectUrl);
    };
  }, [src, isAlreadyBlob, songId, requestKey, onResolvedUrlChange]);

  // Phím Escape đóng chế độ toàn màn hình
  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setInternalFullscreen(false);
        onFullscreenChange?.(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [fullscreen, onFullscreenChange]);

  // 1) Custom MuPDF Viewer (nền sáng, không viền đen Chrome)
  if (songId) {
    const activePageCount = infoState.key === requestKey ? infoState.pageCount : null;
    const activeError = infoState.key === requestKey ? infoState.error : null;

    if (activeError) {
      return (
        <div className={cn("flex flex-col items-center justify-center gap-2 bg-slate-50 p-6 text-center", className)}>
          <AlertCircle className="size-6 text-rose-500" />
          <p className="max-w-xs text-xs font-semibold text-slate-700">{activeError}</p>
          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            <RotateCcw className="size-3.5" /> Thử tải lại
          </button>
        </div>
      );
    }

    if (!activePageCount) {
      return (
        <div className={cn("flex flex-col items-center justify-center gap-2 bg-slate-50 p-6 text-slate-500", className)}>
          <Loader2 className="size-5 animate-spin text-violet-600" />
          <span className="text-xs font-medium">Đang tải bản nhạc PDF...</span>
        </div>
      );
    }

    const safePage = Math.min(activePageCount, Math.max(1, currentPage));
    const pageUrl = `/api/song-pdf-pages?id=${encodeURIComponent(songId)}&page=${safePage}`;
    const downloadUrl = `/api/download-song-pdf?id=${encodeURIComponent(songId)}`;

    const renderViewerToolbar = (isFullscreenMode: boolean) => (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-2.5 py-1.5 text-xs">
        {/* Page controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            aria-label="Trang trước"
            className="inline-flex size-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:shadow-2xs disabled:opacity-35"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-[44px] text-center text-[11px] font-semibold tabular-nums text-slate-700">
            {safePage} / {activePageCount}
          </span>
          <button
            type="button"
            disabled={safePage >= activePageCount}
            onClick={() => setCurrentPage((p) => Math.min(activePageCount, p + 1))}
            aria-label="Trang sau"
            className="inline-flex size-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:shadow-2xs disabled:opacity-35"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>

        {/* Zoom + Rotate + Fullscreen */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={zoom <= 60}
            onClick={() => setZoom((z) => Math.max(60, z - 20))}
            aria-label="Thu nhỏ"
            className="inline-flex size-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:shadow-2xs disabled:opacity-35"
          >
            <ZoomOut className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(100)}
            title="Đặt lại 100%"
            className="min-w-[42px] rounded-lg px-1 py-0.5 text-center text-[11px] font-semibold tabular-nums text-slate-600 hover:bg-white"
          >
            {zoom}%
          </button>
          <button
            type="button"
            disabled={zoom >= 220}
            onClick={() => setZoom((z) => Math.min(220, z + 20))}
            aria-label="Phóng to"
            className="inline-flex size-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:shadow-2xs disabled:opacity-35"
          >
            <ZoomIn className="size-3.5" />
          </button>

          <span className="mx-0.5 h-4 w-px bg-slate-200" />

          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            aria-label="Xoay 90 độ"
            title="Xoay 90 độ"
            className="inline-flex size-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:shadow-2xs"
          >
            <RotateCw className="size-3.5" />
          </button>

          {isFullscreenMode ? (
            <>
              <a
                href={downloadUrl}
                className="ml-1 inline-flex h-7 items-center gap-1 rounded-lg bg-violet-700 px-2.5 text-[11px] font-semibold text-white transition hover:bg-violet-800"
              >
                <Download className="size-3" /> Tải về
              </a>
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                aria-label="Đóng toàn màn hình"
                className="ml-0.5 inline-flex size-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:shadow-2xs"
              >
                <X className="size-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label="Xem toàn màn hình"
              title="Xem toàn màn hình"
              className="inline-flex size-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-white hover:shadow-2xs"
            >
              <Maximize2 className="size-3.5" />
            </button>
          )}
        </div>
      </div>
    );

    const renderPageCanvas = (isFullscreenMode: boolean) => (
      <div
        className={cn(
          "overflow-auto bg-slate-100/70 p-3 sm:p-4",
          isFullscreenMode ? "flex-1" : "flex-1",
        )}
      >
        <div
          className="mx-auto flex justify-center"
          style={{ width: zoom === 100 ? "100%" : `${zoom}%` }}
        >
          <img
            src={pageUrl}
            alt={`${title} - Trang ${safePage}`}
            style={rotation ? { transform: `rotate(${rotation}deg)` } : undefined}
            className="block h-auto w-full max-w-none rounded-lg border border-slate-200/80 bg-white shadow-sm transition-transform duration-200"
          />
        </div>
      </div>
    );

    return (
      <>
        <div className={cn("flex flex-col overflow-hidden bg-white", className)}>
          {renderViewerToolbar(false)}
          {renderPageCanvas(false)}
        </div>

        {/* Fullscreen Lightbox trong app */}
        {fullscreen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="animate-modal-backdrop fixed inset-0 z-[120] flex flex-col bg-slate-950/60 p-3 backdrop-blur-xs sm:p-6"
            onClick={(e) => {
              if (e.target === e.currentTarget) setFullscreen(false);
            }}
          >
            <div className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-2.5">
                <span className="truncate text-xs font-bold text-slate-900">{title}</span>
              </div>
              {renderViewerToolbar(true)}
              {renderPageCanvas(true)}
            </div>
          </div>
        )}
      </>
    );
  }

  // 2) Fallback cho tệp PDF local (blob:)
  const activeBlobUrl = isAlreadyBlob ? src : blobState.key === requestKey ? blobState.blobUrl : null;
  const activeError = isAlreadyBlob ? null : blobState.key === requestKey ? blobState.error : null;

  if (activeError) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 bg-slate-50 p-6 text-center", className)}>
        <AlertCircle className="size-6 text-rose-500" />
        <p className="max-w-xs text-xs font-semibold text-slate-700">{activeError}</p>
        <button
          type="button"
          onClick={() => setReloadTick((n) => n + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
        >
          <RotateCcw className="size-3.5" /> Thử tải lại
        </button>
      </div>
    );
  }

  if (!activeBlobUrl) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 bg-slate-50 p-6 text-slate-500", className)}>
        <Loader2 className="size-5 animate-spin text-violet-600" />
        <span className="text-xs font-medium">Đang tải bản nhạc PDF...</span>
      </div>
    );
  }

  return (
    <iframe
      key={activeBlobUrl}
      src={hashParams ? `${activeBlobUrl}#${hashParams}` : activeBlobUrl}
      title={title}
      className={cn("w-full border-0 bg-white", className)}
    />
  );
}
