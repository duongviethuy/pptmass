"use client";

import { Film, Maximize2, Music2, PanelRight, ZoomIn, ZoomOut } from "lucide-react";
import type { ReactNode } from "react";

import { SECTION_META } from "@/components/editor/section-meta";
import type { MassSection } from "@/lib/pptmass-types";
import { cn } from "@/lib/utils";

type StudioStageToolbarProps = {
  section: MassSection;
  workspaceMode: boolean;
  focusMode: boolean;
  readOnly: boolean;
  headerSlot?: ReactNode;
  editableSlideCount: number;
  safeSlideIdx: number;
  canvasZoom: number;
  showFilmstrip: boolean;
  hideInspector: boolean;
  onOpenInsertSong: () => void;
  onZoomChange: (updater: (z: number) => number) => void;
  onResetZoom: () => void;
  onToggleFilmstrip: () => void;
  onToggleInspector?: () => void;
};

/** Thanh công cụ phía trên vùng canvas giữa: thông tin mục, chèn lời bài hát, thu phóng và ẩn/hiện dải slide. */
export function StudioStageToolbar({
  section,
  workspaceMode,
  focusMode,
  readOnly,
  headerSlot,
  editableSlideCount,
  safeSlideIdx,
  canvasZoom,
  showFilmstrip,
  hideInspector,
  onOpenInsertSong,
  onZoomChange,
  onResetZoom,
  onToggleFilmstrip,
  onToggleInspector,
}: StudioStageToolbarProps) {
  const defaultSectionMeta = SECTION_META[section.kind];
  const DefaultSectionIcon = defaultSectionMeta.icon;
  const fallbackSlideCount = section.kind === "image" ? 1 : editableSlideCount;

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-between gap-2",
        workspaceMode
          ? "min-h-10 flex-nowrap border-b border-slate-200/80 bg-white/90 px-2.5 py-1.5 backdrop-blur-xs sm:h-11 sm:px-3.5 sm:py-0"
          : "flex-wrap gap-2.5",
      )}
    >
      {headerSlot ? (
        <div className="min-w-0 flex-1">{headerSlot}</div>
      ) : (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
              defaultSectionMeta.color,
            )}
          >
            <DefaultSectionIcon className="size-3.5" /> {defaultSectionMeta.label}
          </span>
          <h2 className="truncate text-sm font-bold text-slate-900">
            {section.title || "Chưa đặt tiêu đề"}
          </h2>
          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
            {section.kind === "image"
              ? "Ảnh toàn màn"
              : editableSlideCount === 0
                ? "0 slide"
                : `Slide ${safeSlideIdx + 1}/${fallbackSlideCount}`}
          </span>
        </div>
      )}

      {workspaceMode && (
        <div className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-slate-600">
          {!readOnly && (section.kind === "text" || section.kind === "prayer") && (
            <>
              <button
                type="button"
                onClick={onOpenInsertSong}
                title="Chọn bài hát và sắp xếp thứ tự hát để chèn vào slide"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2 text-[11px] font-bold whitespace-nowrap text-violet-700 transition hover:bg-violet-100 sm:mr-1 sm:px-2.5"
              >
                <Music2 className="size-3.5 shrink-0" />
                <span className="sm:hidden">Bài hát</span>
                <span className="hidden sm:inline">Chèn nội dung bài hát</span>
              </button>
              <span className="mr-0.5 hidden h-4 w-px bg-slate-200 md:inline-block" aria-hidden />
            </>
          )}
          <button
            type="button"
            onClick={() => onZoomChange((z) => Math.max(60, z - 10))}
            aria-label="Thu nhỏ khung slide"
            title="Thu nhỏ"
            className="hidden size-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-violet-700 md:inline-flex"
          >
            <ZoomOut className="size-3.5" />
          </button>
          <span className="hidden w-9 text-center tabular-nums md:inline-block">{canvasZoom}%</span>
          <button
            type="button"
            onClick={() => onZoomChange((z) => Math.min(140, z + 10))}
            aria-label="Phóng to khung slide"
            title="Phóng to"
            className="hidden size-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-violet-700 md:inline-flex"
          >
            <ZoomIn className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={onResetZoom}
            title="Vừa khung làm việc"
            className={cn(
              "hidden h-7 items-center gap-1 rounded-lg px-2 transition md:inline-flex",
              canvasZoom === 100
                ? "bg-violet-50 text-violet-700"
                : "text-slate-600 hover:bg-violet-50 hover:text-violet-700",
            )}
          >
            <Maximize2 className="size-3" /> Vừa khung
          </button>
          <button
            type="button"
            onClick={onToggleFilmstrip}
            title={showFilmstrip ? "Thu gọn dải slide để mở rộng khung soạn" : "Hiện dải slide bên dưới"}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-lg border px-2 transition sm:ml-1",
              showFilmstrip
                ? "border-violet-200 bg-violet-50 text-violet-700"
                : "border-slate-200 bg-white text-slate-600 hover:border-violet-300 hover:text-violet-700",
            )}
          >
            <Film className="size-3.5 shrink-0" />
            <span className="hidden sm:inline">{showFilmstrip ? "Ẩn dải slide" : "Hiện dải slide"}</span>
          </button>
          {!focusMode && onToggleInspector && (
            <button
              type="button"
              onClick={onToggleInspector}
              title={hideInspector ? "Hiện bảng tùy chỉnh" : "Ẩn bảng tùy chỉnh"}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-slate-600 transition hover:bg-violet-50 hover:text-violet-700"
            >
              <PanelRight className="size-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
