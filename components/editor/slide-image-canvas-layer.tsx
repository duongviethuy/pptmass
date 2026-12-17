"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import type { SlideImageItem } from "@/lib/pptmass-types";
import {
  fitSlideImagePositionToRatio,
  getSlideImagePosition,
  resizeSlideImageProportionally,
  type SlideImagePosition,
  type SlideImageResizeCorner,
} from "@/lib/slide-image-layout";
import { cn } from "@/lib/utils";

const RESIZE_CORNERS: {
  corner: SlideImageResizeCorner;
  className: string;
  label: string;
}[] = [
  { corner: "nw", className: "-top-1.5 -left-1.5 cursor-nwse-resize", label: "Đổi kích thước từ góc trên trái" },
  { corner: "ne", className: "-top-1.5 -right-1.5 cursor-nesw-resize", label: "Đổi kích thước từ góc trên phải" },
  { corner: "sw", className: "-bottom-1.5 -left-1.5 cursor-nesw-resize", label: "Đổi kích thước từ góc dưới trái" },
  { corner: "se", className: "-right-1.5 -bottom-1.5 cursor-nwse-resize", label: "Đổi kích thước từ góc dưới phải" },
];

/**
 * Ảnh nội tuyến ở tọa độ tương đối của slide.
 * Khung chọn luôn tự khớp đúng kích thước thật theo tỉ lệ gốc của ảnh; kéo bất kỳ góc nào đều giữ nguyên tỉ lệ, không bóp méo.
 */
export function SlideImageCanvasLayer({
  images,
  editable = false,
  onChange,
}: {
  images?: SlideImageItem[];
  editable?: boolean;
  onChange?: (images: SlideImageItem[]) => void;
}) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [slideRatio, setSlideRatio] = useState(16 / 9);
  const [naturalRatios, setNaturalRatios] = useState<Record<string, number>>({});
  const [previewPositions, setPreviewPositions] = useState<Record<string, SlideImagePosition>>({});
  const gestureRef = useRef<{
    pointerId: number;
    imageId: string;
    mode: "move" | "resize";
    corner?: SlideImageResizeCorner;
    startX: number;
    startY: number;
    position: SlideImagePosition;
    currentPosition: SlideImagePosition;
    moved: boolean;
  } | null>(null);

  const imageItems = images ?? [];

  useEffect(() => {
    const el = layerRef.current;
    if (!el) return;
    const syncRatio = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const next = rect.width / rect.height;
        setSlideRatio((prev) => (Math.abs(prev - next) < 0.001 ? prev : next));
      }
    };
    syncRatio();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncRatio);
    observer.observe(el);
    return () => observer.disconnect();
  }, [imageItems.length]);

  useEffect(() => {
    if (!editable || !selectedImageId) return;
    const handleWindowPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target || !layerRef.current?.contains(target)) {
        setSelectedImageId(null);
      }
    };
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          activeEl.tagName === "SELECT" ||
          activeEl.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      setSelectedImageId(null);
      onChange?.((images ?? []).filter((item) => item.id !== selectedImageId));
    };
    window.addEventListener("pointerdown", handleWindowPointerDown);
    window.addEventListener("keydown", handleWindowKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handleWindowPointerDown);
      window.removeEventListener("keydown", handleWindowKeyDown);
    };
  }, [editable, selectedImageId, images, onChange]);

  const recordNaturalRatio = useCallback((imageId: string, img: HTMLImageElement | null) => {
    if (!img || !img.naturalWidth || !img.naturalHeight) return;
    const ratio = img.naturalWidth / img.naturalHeight;
    setNaturalRatios((current) => {
      const existing = current[imageId];
      if (existing && Math.abs(existing - ratio) < 0.0005) return current;
      return { ...current, [imageId]: ratio };
    });
  }, []);

  if (imageItems.length === 0) return null;

  function resolveFittedPosition(image: SlideImageItem, index: number): SlideImagePosition {
    const raw = previewPositions[image.id] ?? getSlideImagePosition(image, index, imageItems.length);
    const naturalRatio = naturalRatios[image.id];
    if (!naturalRatio) return raw;
    return fitSlideImagePositionToRatio(raw, naturalRatio, slideRatio);
  }

  function handlePointerDown(
    event: ReactPointerEvent<HTMLElement>,
    image: SlideImageItem,
    index: number,
    mode: "move" | "resize",
    corner?: SlideImageResizeCorner,
  ) {
    if (!editable || !onChange || !layerRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = layerRef.current.getBoundingClientRect();
    const liveSlideRatio = rect.width > 0 && rect.height > 0 ? rect.width / rect.height : slideRatio;
    const rawPosition = previewPositions[image.id] ?? getSlideImagePosition(image, index, imageItems.length);
    const naturalRatio = naturalRatios[image.id];
    const position = naturalRatio
      ? fitSlideImagePositionToRatio(rawPosition, naturalRatio, liveSlideRatio)
      : rawPosition;

    gestureRef.current = {
      pointerId: event.pointerId,
      imageId: image.id,
      mode,
      corner,
      startX: event.clientX,
      startY: event.clientY,
      position,
      currentPosition: position,
      moved: false,
    };
    setSelectedImageId(image.id);
    layerRef.current.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    const layer = layerRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId || !layer) return;
    const rect = layer.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dx = ((event.clientX - gesture.startX) / rect.width) * 100;
    const dy = ((event.clientY - gesture.startY) / rect.height) * 100;
    const position =
      gesture.mode === "move"
        ? {
            ...gesture.position,
            x: Math.min(100 - gesture.position.width, Math.max(0, gesture.position.x + dx)),
            y: Math.min(100 - gesture.position.height, Math.max(0, gesture.position.y + dy)),
          }
        : resizeSlideImageProportionally(gesture.position, gesture.corner ?? "se", dx, dy);
    gesture.currentPosition = position;
    gesture.moved = Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05;
    setPreviewPositions((current) => ({ ...current, [gesture.imageId]: position }));
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.moved) {
      onChange?.(
        imageItems.map((image) =>
          image.id === gesture.imageId ? { ...image, position: gesture.currentPosition } : image,
        ),
      );
    }
    gestureRef.current = null;
    setPreviewPositions((current) => {
      const next = { ...current };
      delete next[gesture.imageId];
      return next;
    });
  }

  return (
    <div
      ref={layerRef}
      className="pointer-events-none absolute inset-0 z-20"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      aria-label="Các ảnh trong slide"
    >
      {imageItems.map((image, index) => {
        const position = resolveFittedPosition(image, index);
        const selected = editable && selectedImageId === image.id;
        return (
          <div
            key={image.id}
            role={editable ? "group" : undefined}
            aria-label={editable ? `Ảnh ${index + 1}, kéo để di chuyển` : undefined}
            tabIndex={editable ? 0 : undefined}
            onPointerDown={(event) => handlePointerDown(event, image, index, "move")}
            onClick={(event) => {
              if (!editable) return;
              event.stopPropagation();
              setSelectedImageId(image.id);
            }}
            onKeyDown={(event) => {
              if (!editable) return;
              if (event.key === "Delete" || event.key === "Backspace") {
                event.preventDefault();
                event.stopPropagation();
                setSelectedImageId(null);
                onChange?.(imageItems.filter((item) => item.id !== image.id));
                return;
              }
              const step = event.shiftKey ? 2 : 0.5;
              const delta =
                event.key === "ArrowLeft" ? { x: -step, y: 0 } :
                event.key === "ArrowRight" ? { x: step, y: 0 } :
                event.key === "ArrowUp" ? { x: 0, y: -step } :
                event.key === "ArrowDown" ? { x: 0, y: step } : null;
              if (!delta) return;
              event.preventDefault();
              const nextPosition = {
                ...position,
                x: Math.min(100 - position.width, Math.max(0, position.x + delta.x)),
                y: Math.min(100 - position.height, Math.max(0, position.y + delta.y)),
              };
              onChange?.(imageItems.map((item) => (item.id === image.id ? { ...item, position: nextPosition } : item)));
            }}
            className={cn(
              "absolute touch-none select-none",
              editable ? "pointer-events-auto" : "pointer-events-none",
              editable && "cursor-move",
              selected && "z-30 outline-2 outline-dashed outline-violet-500 outline-offset-0",
            )}
            style={{ left: `${position.x}%`, top: `${position.y}%`, width: `${position.width}%`, height: `${position.height}%` }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={(el) => {
                if (el?.complete) recordNaturalRatio(image.id, el);
              }}
              src={image.url}
              alt={image.caption ?? `Ảnh ${index + 1} trong slide`}
              draggable={false}
              onLoad={(event) => recordNaturalRatio(image.id, event.currentTarget)}
              className="block h-full w-full object-contain object-center shadow-sm"
            />
            {selected && (
              <>
                {RESIZE_CORNERS.map(({ corner, className, label }) => (
                  <button
                    key={corner}
                    type="button"
                    aria-label={label}
                    title="Kéo để đổi kích thước theo đúng tỉ lệ ảnh"
                    onPointerDown={(event) => handlePointerDown(event, image, index, "resize", corner)}
                    className={cn(
                      "absolute size-3.5 rounded-full border-2 border-white bg-violet-600 shadow transition-transform hover:scale-115",
                      className,
                    )}
                  />
                ))}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
