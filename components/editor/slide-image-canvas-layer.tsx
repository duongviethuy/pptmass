"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

import type { SlideImageItem } from "@/lib/pptmass-types";
import { getSlideImagePosition } from "@/lib/slide-image-layout";
import { cn } from "@/lib/utils";

/** Ảnh nội tuyến ở tọa độ tương đối của slide; trong editor có thể kéo, chọn và đổi kích thước trực tiếp. */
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
  const [previewPositions, setPreviewPositions] = useState<Record<string, NonNullable<SlideImageItem["position"]>>>({});
  const gestureRef = useRef<{
    pointerId: number;
    imageId: string;
    mode: "move" | "resize";
    startX: number;
    startY: number;
    position: NonNullable<SlideImageItem["position"]>;
    currentPosition: NonNullable<SlideImageItem["position"]>;
    moved: boolean;
  } | null>(null);

  const imageItems = images ?? [];
  if (imageItems.length === 0) return null;

  function handlePointerDown(event: ReactPointerEvent<HTMLElement>, image: SlideImageItem, index: number, mode: "move" | "resize") {
    if (!editable || !onChange || !layerRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const position = previewPositions[image.id] ?? getSlideImagePosition(image, index, imageItems.length);
    gestureRef.current = {
      pointerId: event.pointerId,
      imageId: image.id,
      mode,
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
        : {
            ...gesture.position,
            width: Math.min(100 - gesture.position.x, Math.max(4, gesture.position.width + dx)),
            height: Math.min(100 - gesture.position.y, Math.max(4, gesture.position.height + dy)),
          };
    gesture.currentPosition = position;
    gesture.moved = Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05;
    setPreviewPositions((current) => ({ ...current, [gesture.imageId]: position }));
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.moved) {
      onChange?.(imageItems.map((image) => (image.id === gesture.imageId ? { ...image, position: gesture.currentPosition } : image)));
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
        const position = previewPositions[image.id] ?? getSlideImagePosition(image, index, imageItems.length);
        const selected = editable && selectedImageId === image.id;
        return (
          <div
            key={image.id}
            role={editable ? "group" : undefined}
            aria-label={editable ? `Ảnh ${index + 1}, kéo để di chuyển` : undefined}
            tabIndex={editable ? 0 : undefined}
            onPointerDown={(event) => handlePointerDown(event, image, index, "move")}
            onClick={() => editable && setSelectedImageId(image.id)}
            onKeyDown={(event) => {
              if (!editable) return;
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
              selected && "z-30 rounded-sm outline-2 outline-dashed outline-violet-500 outline-offset-2",
            )}
            style={{ left: `${position.x}%`, top: `${position.y}%`, width: `${position.width}%`, height: `${position.height}%` }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image.url}
              alt={image.caption ?? `Ảnh ${index + 1} trong slide`}
              draggable={false}
              className={cn(
                "h-full w-full rounded-lg object-center shadow-sm",
                image.fit === "contain" ? "object-contain" : "object-cover",
              )}
            />
            {selected && (
              <>
                <span className="pointer-events-none absolute -top-5 left-0 rounded bg-violet-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                  Kéo ảnh · Shift + phím mũi tên để di chuyển nhanh hơn
                </span>
                <button
                  type="button"
                  aria-label="Đổi kích thước ảnh"
                  title="Kéo để đổi kích thước"
                  onPointerDown={(event) => handlePointerDown(event, image, index, "resize")}
                  className="absolute -right-1.5 -bottom-1.5 size-3.5 cursor-nwse-resize rounded-sm border-2 border-white bg-violet-600 shadow"
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
