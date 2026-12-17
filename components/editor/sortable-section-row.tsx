"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { BookmarkCheck, BookmarkPlus, Copy, GripVertical, Loader2, Plus, Trash2 } from "lucide-react";

import { IMAGE_CATEGORY_LABELS, SECTION_META } from "@/components/editor/section-meta";
import type { MassSection } from "@/lib/pptmass-types";
import { cn } from "@/lib/utils";

export function SortableSectionRow({
  section,
  slideCount,
  selected,
  readOnly,
  canDelete,
  isSaved,
  isSaving,
  anyDragging = false,
  onSelect,
  onInsertAfter,
  onDuplicate,
  onSave,
  onDelete,
}: {
  section: MassSection;
  slideCount: number;
  selected: boolean;
  readOnly: boolean;
  canDelete: boolean;
  isSaved: boolean;
  isSaving: boolean;
  anyDragging?: boolean;
  onSelect: () => void;
  onInsertAfter?: () => void;
  onDuplicate: () => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
    disabled: readOnly,
  });
  const meta = SECTION_META[section.kind];
  const Icon = meta.icon;

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        transition: isDragging ? "none" : transform ? transition : undefined,
      }}
      className="group relative will-change-transform"
    >
      <div
        className={cn(
          "flex w-full items-center gap-1.5 rounded-xl border px-2 py-2 transition-all duration-200 ease-out",
          isDragging
            ? "border-dashed border-violet-300 bg-violet-50/40 opacity-35"
            : selected
              ? "border-violet-300 bg-violet-50 shadow-xs"
              : "border-slate-200/70 bg-white group-hover:border-slate-300 group-hover:bg-slate-50/70",
        )}
      >
        {!readOnly && (
          <span
            className="cursor-grab touch-none rounded p-0.5 text-slate-300 transition-colors duration-150 group-hover:text-slate-500 active:cursor-grabbing"
            {...attributes}
            {...listeners}
            aria-label="Kéo để thay đổi thứ tự"
          >
            <GripVertical className="size-4" />
          </span>
        )}

        <button type="button" onClick={onSelect} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105", meta.color)}>
            <Icon className="size-3.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-bold text-slate-800">{section.title}</span>
            <span className="block truncate text-[11px] text-slate-400">
              {section.kind === "image" ? IMAGE_CATEGORY_LABELS[section.imageCategory ?? "cover"] : meta.label} · {slideCount} slide
            </span>
          </span>
        </button>

        {!readOnly && (
          <div
            className={cn(
              "flex shrink-0 items-center gap-0.5 overflow-hidden transition-all duration-200 ease-out",
              isSaving
                ? "max-w-28 opacity-100"
                : "max-w-0 opacity-0 group-hover:max-w-28 group-hover:opacity-100 focus-within:max-w-28 focus-within:opacity-100",
            )}
          >
            <button
              type="button"
              onClick={onDuplicate}
              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-violet-100/70 hover:text-violet-700"
              aria-label={`Nhân đôi ${section.title}`}
              title="Nhân đôi mục này"
            >
              <Copy className="size-3.5" />
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={onSave}
              className={cn(
                "rounded-md p-1 transition-colors disabled:opacity-50",
                isSaved
                  ? "text-emerald-600 hover:bg-emerald-50"
                  : "text-slate-400 hover:bg-sky-50 hover:text-sky-700",
              )}
              aria-label={`Lưu mẫu ${section.title}`}
              title={isSaved ? "Cập nhật mẫu đã lưu" : "Lưu làm mẫu dùng lại"}
            >
              {isSaving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : isSaved ? (
                <BookmarkCheck className="size-3.5" />
              ) : (
                <BookmarkPlus className="size-3.5" />
              )}
            </button>

            {canDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                aria-label={`Xóa ${section.title}`}
                title="Xóa mục này"
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Khe chèn slide mới mở ra mượt mà ngay phía dưới khi hover */}
      {!readOnly && !isDragging && !anyDragging && onInsertAfter && (
        <div className="pointer-events-none grid grid-rows-[0fr] opacity-0 transition-[grid-template-rows,opacity] duration-150 ease-out group-hover:pointer-events-auto group-hover:grid-rows-[1fr] group-hover:opacity-100 group-hover:delay-100 focus-within:pointer-events-auto focus-within:grid-rows-[1fr] focus-within:opacity-100">
          <div className="overflow-hidden">
            <div className="pt-1.5">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onInsertAfter();
                }}
                title={`Chèn slide mới ngay dưới "${section.title}"`}
                aria-label={`Chèn slide mới ngay dưới ${section.title}`}
                className="flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-violet-300/90 bg-violet-50/60 py-1.5 text-[11px] font-bold text-violet-700 transition-colors duration-150 hover:border-violet-400 hover:bg-violet-100/80 hover:text-violet-800 active:scale-[0.99]"
              >
                <Plus className="size-3.5 stroke-[2.5]" />
                <span>Chèn</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function SectionRowOverlay({ section, slideCount }: { section: MassSection; slideCount: number }) {
  const meta = SECTION_META[section.kind];
  const Icon = meta.icon;

  return (
    <div className="flex w-full scale-[1.02] cursor-grabbing items-center gap-2 rounded-xl border border-violet-400 bg-white px-2.5 py-2 shadow-xl shadow-violet-200/60 ring-2 ring-violet-400/40">
      <GripVertical className="size-4 text-violet-500" />
      <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", meta.color)}>
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-bold text-slate-900">{section.title}</span>
        <span className="block text-[11px] text-slate-400">
          {section.kind === "image" ? IMAGE_CATEGORY_LABELS[section.imageCategory ?? "cover"] : meta.label} · {slideCount} slide
        </span>
      </span>
    </div>
  );
}
