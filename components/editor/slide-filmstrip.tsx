"use client";

import {
  DndContext,
  DragOverlay,
  closestCenter,
  type DragEndEvent,
  type DragStartEvent,
  type SensorDescriptor,
  type SensorOptions,
} from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy } from "@dnd-kit/sortable";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  GripVertical,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { MouseEvent, PointerEvent as ReactPointerEvent, ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";

import { SlideScaledFrame, SortableSlideThumbnail } from "@/components/editor/slide-canvas";
import type { EditableSlideItem, MassSection, SlideAspectRatio, Song } from "@/lib/pptmass-types";
import type { getSlideDimensions, resolveSlideTheme } from "@/lib/slide-utils";
import { cn } from "@/lib/utils";

type SlideFilmstripProps = {
  section: MassSection;
  workspaceMode: boolean;
  readOnly: boolean;
  aspectRatio: SlideAspectRatio;
  dims: ReturnType<typeof getSlideDimensions>;
  resolvedTheme: ReturnType<typeof resolveSlideTheme>;
  editableSlides: EditableSlideItem[];
  safeSlideIdx: number;
  selectedOrderedIds: string[];
  selectedIdSet: ReadonlySet<string>;
  hasMultiSelection: boolean;
  clipboardFeedback: string | null;
  canScrollThumbLeft: boolean;
  canScrollThumbRight: boolean;
  thumbTrackRef: RefObject<HTMLDivElement | null>;
  thumbSensors: SensorDescriptor<SensorOptions>[];
  draggingSlideId: string | null;
  draggingSlide?: EditableSlideItem;
  draggingSlideIdx: number;
  draggingClusterIds: string[];
  draggingClusterSet: ReadonlySet<string>;
  marqueeBox: { left: number; top: number; width: number; height: number } | null;
  linkedSong?: Song;
  renderSlideContent: (slideItem: EditableSlideItem, idx: number) => ReactNode;
  onRegisterThumbEl: (id: string, el: HTMLDivElement | null) => void;
  onScrollThumbTrack: (direction: -1 | 1) => void;
  onThumbTrackPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onThumbDragStart: (event: DragStartEvent) => void;
  onThumbDragEnd: (event: DragEndEvent) => void;
  onThumbDragCancel: () => void;
  onThumbnailClick: (idx: number, event: MouseEvent<HTMLElement>) => void;
  onDuplicateSlideAt: (idx: number) => void;
  onRemoveSlideAt: (idx: number) => void;
  onDuplicateSelectedSlides: () => void;
  onRemoveSelectedSlides: () => void;
  onClearMultiSelection: () => void;
  onAddBlankSlide: () => void;
  onRequestClearAllSlides: () => void;
  onAppendSongPartSlides: (partId: string) => void;
  onApplyRepeatChorusSlides: () => void;
};

/** Dải hình thu nhỏ phía dưới viewport: xem trước, chọn nhiều bằng click/kéo khung, kéo thả đổi thứ tự và chèn nhanh lời bài hát. */
export function SlideFilmstrip({
  section,
  workspaceMode,
  readOnly,
  aspectRatio,
  dims,
  resolvedTheme,
  editableSlides,
  safeSlideIdx,
  selectedOrderedIds,
  selectedIdSet,
  hasMultiSelection,
  clipboardFeedback,
  canScrollThumbLeft,
  canScrollThumbRight,
  thumbTrackRef,
  thumbSensors,
  draggingSlideId,
  draggingSlide,
  draggingSlideIdx,
  draggingClusterIds,
  draggingClusterSet,
  marqueeBox,
  linkedSong,
  renderSlideContent,
  onRegisterThumbEl,
  onScrollThumbTrack,
  onThumbTrackPointerDown,
  onThumbDragStart,
  onThumbDragEnd,
  onThumbDragCancel,
  onThumbnailClick,
  onDuplicateSlideAt,
  onRemoveSlideAt,
  onDuplicateSelectedSlides,
  onRemoveSelectedSlides,
  onClearMultiSelection,
  onAddBlankSlide,
  onRequestClearAllSlides,
  onAppendSongPartSlides,
  onApplyRepeatChorusSlides,
}: SlideFilmstripProps) {
  if (section.kind === "image") {
    return (
      <div
        className={cn(
          "flex min-w-0 shrink-0 flex-col bg-white",
          workspaceMode
            ? "h-[192px] border-t border-slate-200/90 px-3 py-2"
            : "rounded-2xl border border-slate-200/90 p-3.5 shadow-2xs",
        )}
      >
        <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-800">Slide ảnh (1 / 1)</span>
            <span className="hidden text-[11px] text-slate-400 sm:inline">
              Ảnh toàn màn hình · Kéo thả hoặc Ctrl+V ảnh trực tiếp vào khung xem trước
            </span>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center gap-2 overflow-x-auto pb-1">
          <div className="relative flex w-[136px] shrink-0 flex-col overflow-hidden rounded-xl border-2 border-violet-600 bg-slate-50 shadow-xs">
            <div className="relative aspect-video w-full overflow-hidden bg-slate-100">
              {section.imageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={section.imageUrl}
                  alt={section.title || "Ảnh toàn màn hình"}
                  className="size-full object-cover"
                />
              ) : (
                <div className="flex size-full items-center justify-center text-slate-300">
                  <ImageIcon className="size-6" />
                </div>
              )}
              <span className="absolute top-1 left-1 rounded bg-violet-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                1
              </span>
            </div>
            <div className="truncate bg-white px-2 py-1 text-[10px] font-semibold text-slate-700">
              {section.title || "Ảnh toàn màn"}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex min-w-0 shrink-0 flex-col bg-white",
        workspaceMode
          ? "h-[192px] border-t border-slate-200/90 px-3 py-2"
          : "rounded-2xl border border-slate-200/90 p-3.5 shadow-2xs",
      )}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-800">
            {editableSlides.length === 0
              ? "Chưa có slide nào"
              : `Slide ${safeSlideIdx + 1} / ${editableSlides.length}`}
          </span>
          {clipboardFeedback && (
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              {clipboardFeedback}
            </span>
          )}
          {!readOnly && hasMultiSelection ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-700">
                Đang chọn {selectedOrderedIds.length} slide
              </span>
              <button
                type="button"
                onClick={onDuplicateSelectedSlides}
                title="Nhân đôi các slide đang chọn"
                className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-white px-2 py-0.5 text-[11px] font-bold text-violet-700 transition hover:bg-violet-50"
              >
                <Copy className="size-3" /> Nhân đôi
              </button>
              <button
                type="button"
                onClick={onRemoveSelectedSlides}
                title="Xóa các slide đang chọn"
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-bold text-rose-600 transition hover:bg-rose-50"
              >
                <Trash2 className="size-3" /> Xóa ({selectedOrderedIds.length})
              </button>
              <button
                type="button"
                onClick={onClearMultiSelection}
                title="Bỏ chọn nhiều slide (Esc)"
                className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100"
              >
                <X className="size-3" /> Bỏ chọn
              </button>
            </div>
          ) : !readOnly && editableSlides.length > 0 && !clipboardFeedback ? (
            <span className="hidden text-[11px] text-slate-400 sm:inline">
              Bấm để sửa slide · Kéo thả để đổi thứ tự
            </span>
          ) : null}
        </div>

        {!readOnly && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onAddBlankSlide}
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-violet-300 bg-violet-50/70 px-2.5 py-1 text-[11px] font-bold text-violet-700 transition hover:bg-violet-100/80"
            >
              <Plus className="size-3" /> Thêm slide
            </button>
            {editableSlides.length > 0 && (
              <>
                <span className="h-4 w-px bg-slate-200" aria-hidden />
                <button
                  type="button"
                  onClick={onRequestClearAllSlides}
                  title="Xóa toàn bộ slide trong mục này"
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="size-3" /> Xóa tất cả
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {editableSlides.length === 0 ? (
        <div className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-center text-xs text-slate-400">
          {section.kind === "song"
            ? "Chưa có slide nào — hãy chọn phần lời bên dưới hoặc bấm “+ Thêm slide”."
            : "Chưa có slide nào — hãy bấm “+ Thêm slide” để bắt đầu."}
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canScrollThumbLeft}
            onClick={() => onScrollThumbTrack(-1)}
            aria-label="Trượt danh sách slide sang trái"
            title="Trượt sang trái"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronLeft className="size-4" />
          </button>

          <div className="relative min-w-0 flex-1 overflow-hidden">
            <DndContext
              sensors={thumbSensors}
              collisionDetection={closestCenter}
              onDragStart={onThumbDragStart}
              onDragEnd={onThumbDragEnd}
              onDragCancel={onThumbDragCancel}
            >
              <SortableContext
                items={editableSlides.map((s) => s.id)}
                strategy={horizontalListSortingStrategy}
              >
                <div
                  ref={thumbTrackRef}
                  onPointerDown={onThumbTrackPointerDown}
                  className="relative flex gap-2.5 overflow-x-auto px-1 py-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {editableSlides.map((slideItem, idx) => (
                    <SortableSlideThumbnail
                      key={slideItem.id}
                      slideId={slideItem.id}
                      index={idx}
                      totalSlides={editableSlides.length}
                      aspectRatio={aspectRatio}
                      isActive={idx === safeSlideIdx}
                      isSelected={selectedIdSet.has(slideItem.id)}
                      isMultiSelected={hasMultiSelection && selectedIdSet.has(slideItem.id)}
                      isInDraggedCluster={Boolean(draggingSlideId && draggingClusterSet.has(slideItem.id))}
                      canRemove={true}
                      readOnly={readOnly}
                      onRegisterEl={onRegisterThumbEl}
                      onSelect={(event) => onThumbnailClick(idx, event)}
                      onDuplicate={() => onDuplicateSlideAt(idx)}
                      onRemove={() => onRemoveSlideAt(idx)}
                    >
                      <SlideScaledFrame
                        aspectRatio={aspectRatio}
                        dims={dims}
                        resolvedTheme={resolvedTheme}
                        backgroundImage={slideItem.backgroundImage}
                        initialWidthPx={aspectRatio === "4:3" ? 80 : 102}
                        className="rounded-[4px] border border-slate-200/80"
                      >
                        {renderSlideContent(slideItem, idx)}
                      </SlideScaledFrame>
                    </SortableSlideThumbnail>
                  ))}
                </div>
              </SortableContext>

              {marqueeBox && (
                <div
                  aria-hidden
                  style={{
                    left: marqueeBox.left,
                    top: marqueeBox.top,
                    width: marqueeBox.width,
                    height: marqueeBox.height,
                  }}
                  className="pointer-events-none absolute z-30 rounded-[4px] border border-violet-500 bg-violet-500/15"
                />
              )}

              {typeof document !== "undefined" &&
                createPortal(
                  <DragOverlay dropAnimation={null}>
                    {draggingSlide && draggingSlideIdx >= 0 ? (
                      <div className="relative">
                        {draggingClusterIds.length > 2 && (
                          <div
                            aria-hidden
                            className={cn(
                              aspectRatio === "4:3" ? "w-[88px]" : "w-[112px]",
                              "pointer-events-none absolute inset-0 translate-x-2 translate-y-2 rotate-2 rounded-[8px] border border-violet-300 bg-violet-50/90 shadow-md",
                            )}
                          />
                        )}
                        {draggingClusterIds.length > 1 && (
                          <div
                            aria-hidden
                            className={cn(
                              aspectRatio === "4:3" ? "w-[88px]" : "w-[112px]",
                              "pointer-events-none absolute inset-0 translate-x-1 translate-y-1 rotate-1 rounded-[8px] border border-violet-400 bg-white shadow-md",
                            )}
                          />
                        )}
                        <div
                          className={cn(
                            aspectRatio === "4:3" ? "w-[88px]" : "w-[112px]",
                            "relative rounded-[8px] border-2 border-violet-500 bg-white p-1 shadow-xl",
                          )}
                        >
                          <div className="mb-1 flex items-center justify-between gap-1 px-0.5">
                            <div className="inline-flex items-center gap-0.5">
                              <GripVertical className="size-3 text-violet-500" />
                              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-[4px] bg-violet-600 px-1 text-[10px] font-extrabold text-white">
                                {draggingSlideIdx + 1}
                              </span>
                            </div>
                            {draggingClusterIds.length > 1 && (
                              <span className="inline-flex h-4 items-center rounded-full bg-violet-600 px-1.5 text-[9px] font-extrabold text-white shadow-xs">
                                {draggingClusterIds.length} slide
                              </span>
                            )}
                          </div>
                          <SlideScaledFrame
                            aspectRatio={aspectRatio}
                            dims={dims}
                            resolvedTheme={resolvedTheme}
                            backgroundImage={draggingSlide.backgroundImage}
                            initialWidthPx={aspectRatio === "4:3" ? 80 : 102}
                            className="rounded-[4px] border border-slate-200/80"
                          >
                            {renderSlideContent(draggingSlide, draggingSlideIdx)}
                          </SlideScaledFrame>
                        </div>
                      </div>
                    ) : null}
                  </DragOverlay>,
                  document.body,
                )}
            </DndContext>
          </div>

          <button
            type="button"
            disabled={!canScrollThumbRight}
            onClick={() => onScrollThumbTrack(1)}
            aria-label="Trượt danh sách slide sang phải"
            title="Trượt sang phải"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}

      {/* Chèn thêm lời từ bài hát & Lặp Điệp khúc */}
      {section.kind === "song" && linkedSong && !readOnly && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-0.5 text-[11px] font-bold text-slate-400">Chèn thêm lời:</span>
            {linkedSong.parts.map((part) => (
              <button
                key={part.id}
                type="button"
                onClick={() => onAppendSongPartSlides(part.id)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition",
                  part.kind === "chorus"
                    ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700",
                )}
              >
                <Plus className="size-3" /> {part.label}
              </button>
            ))}
          </div>

          {linkedSong.parts.length > 1 && (
            <button
              type="button"
              onClick={onApplyRepeatChorusSlides}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700 transition hover:bg-violet-100"
              title="Tự động chèn Điệp khúc xen kẽ sau mỗi Phiên khúc"
            >
              <Sparkles className="size-3" /> Lặp Điệp khúc
            </button>
          )}
        </div>
      )}
    </div>
  );
}
