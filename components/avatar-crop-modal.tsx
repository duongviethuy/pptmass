"use client";

/* eslint-disable @next/next/no-img-element -- local Object URL preview for client-side avatar cropping. */
import { Check, Loader2, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  AVATAR_CROP_MAX_ZOOM,
  AVATAR_CROP_MIN_ZOOM,
  clampAvatarCropOffset,
  clampAvatarZoom,
  computeAvatarDisplayedSize,
  renderCroppedAvatarFile,
} from "@/lib/avatar-crop";
import { cn } from "@/lib/utils";

type AvatarCropModalProps = {
  file: File;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void;
};

const CROP_SIZE_PX = 248;

/**
 * Modal cắt ảnh đại diện tỉ lệ 1:1 (khung vuông):
 * - Kéo thả trực tiếp bằng chuột hoặc chạm cảm ứng để căn chỉnh vị trí.
 * - Phóng to / thu nhỏ bằng thanh trượt, nút +/- hoặc cuộn chuột (giữ nguyên tâm).
 * - Xuất tệp JPEG 512×512 gọn nhẹ trước khi đưa vào trạng thái chờ lưu.
 */
export function AvatarCropModal({ file, onCancel, onConfirm }: AvatarCropModalProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
  } | null>(null);

  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ offsetX: 0, offsetY: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const nextUrl = URL.createObjectURL(file);
    queueMicrotask(() => {
      if (!active) return;
      setObjectUrl(nextUrl);
      setNaturalSize(null);
      setZoom(1);
      setOffset({ offsetX: 0, offsetY: 0 });
      setLoadError(null);
    });
    return () => {
      active = false;
      URL.revokeObjectURL(nextUrl);
    };
  }, [file]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isApplying) {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isApplying, onCancel]);

  const displayedSize = useMemo(() => {
    if (!naturalSize) return null;
    return computeAvatarDisplayedSize(naturalSize.width, naturalSize.height, CROP_SIZE_PX, zoom);
  }, [naturalSize, zoom]);

  const applyZoom = useCallback(
    (nextZoomRaw: number) => {
      const nextZoom = clampAvatarZoom(nextZoomRaw);
      setZoom((prevZoom) => {
        if (naturalSize && prevZoom > 0 && nextZoom !== prevZoom) {
          const ratio = nextZoom / prevZoom;
          setOffset((prevOffset) =>
            clampAvatarCropOffset(
              prevOffset.offsetX * ratio,
              prevOffset.offsetY * ratio,
              naturalSize.width,
              naturalSize.height,
              CROP_SIZE_PX,
              nextZoom,
            ),
          );
        }
        return nextZoom;
      });
    },
    [naturalSize],
  );

  const handleReset = () => {
    setZoom(1);
    setOffset({ offsetX: 0, offsetY: 0 });
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize || isApplying) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originOffsetX: offset.offsetX,
      originOffsetY: offset.offsetY,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !naturalSize) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setOffset(
      clampAvatarCropOffset(
        drag.originOffsetX + dx,
        drag.originOffsetY + dy,
        naturalSize.width,
        naturalSize.height,
        CROP_SIZE_PX,
        zoom,
      ),
    );
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragStateRef.current = null;
    setIsDragging(false);
  };

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!naturalSize || isApplying) return;
    event.preventDefault();
    const delta = -event.deltaY * 0.0015;
    applyZoom(zoom + delta);
  };

  const handleConfirm = async () => {
    const image = imageRef.current;
    if (!image || !naturalSize || isApplying) return;
    setIsApplying(true);
    setLoadError(null);
    try {
      const croppedFile = await renderCroppedAvatarFile(image, {
        cropSize: CROP_SIZE_PX,
        zoom,
        offsetX: offset.offsetX,
        offsetY: offset.offsetY,
      });
      onConfirm(croppedFile);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Không thể cắt ảnh đại diện.");
      setIsApplying(false);
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-crop-title"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isApplying) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div>
            <h3 id="avatar-crop-title" className="text-sm font-bold text-slate-900">
              Cắt ảnh đại diện
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Kéo ảnh để căn chỉnh, cuộn hoặc trượt để phóng to.
            </p>
          </div>
          <button
            type="button"
            disabled={isApplying}
            onClick={onCancel}
            aria-label="Đóng"
            className="inline-flex size-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Vùng cắt ảnh tương tác */}
        <div className="p-5">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onWheel={handleWheel}
            className={cn(
              "relative mx-auto flex h-[304px] w-full touch-none items-center justify-center overflow-hidden rounded-xl bg-slate-900 select-none",
              naturalSize ? (isDragging ? "cursor-grabbing" : "cursor-grab") : "cursor-default",
            )}
          >
            {objectUrl && (
              <img
                ref={imageRef}
                src={objectUrl}
                alt="Xem trước ảnh đại diện"
                draggable={false}
                onLoad={(event) => {
                  const img = event.currentTarget;
                  const width = img.naturalWidth || img.width;
                  const height = img.naturalHeight || img.height;
                  if (width > 0 && height > 0) {
                    setNaturalSize({ width, height });
                    setZoom(1);
                    setOffset({ offsetX: 0, offsetY: 0 });
                    setLoadError(null);
                  } else {
                    setLoadError("Không thể đọc kích thước ảnh này.");
                  }
                }}
                onError={() => {
                  setLoadError("Không thể mở tệp ảnh này. Vui lòng chọn ảnh khác.");
                }}
                style={
                  displayedSize
                    ? {
                        width: `${displayedSize.width}px`,
                        height: `${displayedSize.height}px`,
                        transform: `translate(${offset.offsetX}px, ${offset.offsetY}px)`,
                      }
                    : { opacity: 0 }
                }
                className="pointer-events-none max-w-none shrink-0"
              />
            )}

            {/* Mặt nạ vuông 1:1 + lưới căn chỉnh khi kéo */}
            <div
              aria-hidden
              style={{ width: `${CROP_SIZE_PX}px`, height: `${CROP_SIZE_PX}px` }}
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl ring-2 ring-white/95 shadow-[0_0_0_9999px_rgba(15,23,42,0.58)]"
            >
              <div
                className={cn(
                  "grid size-full grid-cols-3 grid-rows-3 transition-opacity duration-150",
                  isDragging ? "opacity-100" : "opacity-0",
                )}
              >
                <span className="border-r border-b border-white/30" />
                <span className="border-r border-b border-white/30" />
                <span className="border-b border-white/30" />
                <span className="border-r border-b border-white/30" />
                <span className="border-r border-b border-white/30" />
                <span className="border-b border-white/30" />
                <span className="border-r border-white/30" />
                <span className="border-r border-white/30" />
                <span />
              </div>
            </div>

            {!naturalSize && !loadError && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 text-white">
                <Loader2 className="size-5 animate-spin" />
              </div>
            )}
          </div>

          {/* Thanh trượt Zoom + Đặt lại */}
          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="button"
              disabled={!naturalSize || zoom <= AVATAR_CROP_MIN_ZOOM || isApplying}
              onClick={() => applyZoom(zoom - 0.15)}
              aria-label="Thu nhỏ"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40"
            >
              <ZoomOut className="size-4" />
            </button>

            <input
              type="range"
              min={AVATAR_CROP_MIN_ZOOM}
              max={AVATAR_CROP_MAX_ZOOM}
              step={0.01}
              value={zoom}
              disabled={!naturalSize || isApplying}
              aria-label="Mức phóng to ảnh đại diện"
              onChange={(event) => applyZoom(Number(event.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-violet-600 disabled:cursor-not-allowed"
            />

            <button
              type="button"
              disabled={!naturalSize || zoom >= AVATAR_CROP_MAX_ZOOM || isApplying}
              onClick={() => applyZoom(zoom + 0.15)}
              aria-label="Phóng to"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40"
            >
              <ZoomIn className="size-4" />
            </button>

            <span className="w-11 text-right text-xs font-semibold tabular-nums text-slate-500">
              {Math.round(zoom * 100)}%
            </span>

            <button
              type="button"
              disabled={!naturalSize || (zoom === 1 && offset.offsetX === 0 && offset.offsetY === 0) || isApplying}
              onClick={handleReset}
              title="Đặt lại vị trí và thu phóng"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 disabled:opacity-40"
            >
              <RotateCcw className="size-3.5" />
            </button>
          </div>

          {loadError && (
            <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {loadError}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            disabled={isApplying}
            onClick={onCancel}
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={!naturalSize || isApplying}
            onClick={() => void handleConfirm()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-violet-700 disabled:opacity-50"
          >
            {isApplying ? (
              <>
                <Loader2 className="size-3.5 animate-spin" /> Đang xử lý...
              </>
            ) : (
              <>
                <Check className="size-3.5" /> Áp dụng ảnh
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
