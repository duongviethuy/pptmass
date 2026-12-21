"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { BookmarkCheck, BookmarkPlus, Check, Copy, GripVertical, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { DEFAULT_IMAGE_TITLES, IMAGE_CATEGORY_LABELS, SECTION_META } from "@/components/editor/section-meta";
import type { MassSection } from "@/lib/pptmass-types";
import { cn } from "@/lib/utils";

function resolveSectionTabTitle(section: MassSection): string {
  if (section.kind === "image" && (section.imageCategory ?? "cover") === "cover") {
    const trimmed = section.title.trim();
    if (!trimmed || DEFAULT_IMAGE_TITLES.has(trimmed)) {
      return "ẢNH BÌA LỄ";
    }
  }
  return section.title;
}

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
  onRename,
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
  onRename?: (nextTitle: string) => void;
  onInsertAfter?: () => void;
  onDuplicate: () => void;
  onSave: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
    disabled: readOnly,
  });
  const rowRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const unmountTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const [actionsAnchor, setActionsAnchor] = useState<{ left: number; top: number } | null>(null);
  const [isActionsVisible, setIsActionsVisible] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const meta = SECTION_META[section.kind];
  const Icon = meta.icon;
  const displayTitle = resolveSectionTabTitle(section);

  function startRenaming() {
    if (readOnly || !onRename) return;
    closeActionsImmediately();
    setDraftTitle(displayTitle);
    setIsRenaming(true);
  }

  function commitRename() {
    if (!isRenaming) return;
    const trimmed = draftTitle.trim();
    setIsRenaming(false);
    if (trimmed && trimmed !== section.title) {
      onRename?.(trimmed);
    }
  }

  function cancelRename() {
    setIsRenaming(false);
    setDraftTitle("");
  }

  const clearTimers = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (unmountTimerRef.current !== null) {
      window.clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const closeActionsImmediately = () => {
    clearTimers();
    setIsActionsVisible(false);
    setActionsAnchor(null);
  };

  const openActions = () => {
    if (readOnly || isDragging || anyDragging || isRenaming) return;
    clearTimers();
    const rect = rowRef.current?.getBoundingClientRect();
    if (!rect) return;
    setActionsAnchor({ left: rect.right + 6, top: rect.top + rect.height / 2 });
    rafRef.current = window.requestAnimationFrame(() => {
      setIsActionsVisible(true);
      rafRef.current = null;
    });
  };

  const scheduleCloseActions = () => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setIsActionsVisible(false);
      closeTimerRef.current = null;
      unmountTimerRef.current = window.setTimeout(() => {
        setActionsAnchor(null);
        unmountTimerRef.current = null;
      }, 150);
    }, 80);
  };

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, []);

  const showFloatingActions = !readOnly && !isDragging && !anyDragging && !isRenaming && Boolean(actionsAnchor);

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
        ref={rowRef}
        onMouseEnter={openActions}
        onMouseLeave={scheduleCloseActions}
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

        {isRenaming ? (
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", meta.color)}>
              <Icon className="size-3.5" />
            </span>
            <input
              autoFocus
              value={draftTitle}
              onChange={(event) => setDraftTitle(event.target.value)}
              onBlur={commitRename}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitRename();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  cancelRename();
                }
              }}
              aria-label="Đổi tên mục"
              className="h-7 min-w-0 flex-1 rounded-lg border border-violet-400 bg-white px-2 text-xs font-bold text-slate-900 outline-none ring-2 ring-violet-100"
            />
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={commitRename}
              aria-label="Lưu tên mục"
              title="Lưu tên mục"
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-violet-600 text-white hover:bg-violet-700"
            >
              <Check className="size-3.5" />
            </button>
          </div>
        ) : (
          <button type="button" onClick={onSelect} onFocus={openActions} className="flex min-w-0 flex-1 items-center gap-2 text-left">
            <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-105", meta.color)}>
              <Icon className="size-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-bold text-slate-800">{displayTitle}</span>
              <span className="block truncate text-[11px] text-slate-400">
                {section.kind === "image" ? IMAGE_CATEGORY_LABELS[section.imageCategory ?? "cover"] : meta.label} · {slideCount} slide
              </span>
            </span>
          </button>
        )}

        {!readOnly && !isRenaming && onRename && !isSaving && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              startRenaming();
            }}
            aria-label={`Đổi tên ${displayTitle}`}
            title="Đổi tên mục"
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-violet-100/80 hover:text-violet-700"
          >
            <Pencil className="size-3.5" />
          </button>
        )}

        {!readOnly && isSaving && (
          <span className="shrink-0 p-1 text-sky-600" aria-label="Đang lưu mẫu">
            <Loader2 className="size-3.5 animate-spin" />
          </span>
        )}
      </div>

      {showFloatingActions &&
        actionsAnchor &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onMouseEnter={() => {
              clearTimers();
              setIsActionsVisible(true);
            }}
            onMouseLeave={scheduleCloseActions}
            style={{
              left: actionsAnchor.left,
              top: actionsAnchor.top,
              transform: "translateY(-50%)",
            }}
            className="fixed z-50"
          >
            {/* Cầu nối hover vô hình nối liền từ mép phải tab sang cụm nút */}
            <span aria-hidden className="absolute inset-y-0 -left-2.5 w-2.5" />
            <div
              className={cn(
                "flex items-center gap-0.5 rounded-xl border border-slate-200/90 bg-white p-1 shadow-lg shadow-slate-900/10 transition-[opacity,transform] duration-150 ease-out",
                isActionsVisible ? "translate-x-0 scale-100 opacity-100" : "-translate-x-1.5 scale-95 opacity-0",
              )}
            >
              <button
                type="button"
                onClick={() => {
                  closeActionsImmediately();
                  onDuplicate();
                }}
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-violet-50 hover:text-violet-700"
                aria-label={`Nhân đôi ${displayTitle}`}
                title="Nhân đôi mục này"
              >
                <Copy className="size-3.5" />
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => {
                  closeActionsImmediately();
                  onSave();
                }}
                className={cn(
                  "rounded-lg p-1.5 transition-colors disabled:opacity-50",
                  isSaved
                    ? "text-emerald-600 hover:bg-emerald-50"
                    : "text-slate-500 hover:bg-sky-50 hover:text-sky-700",
                )}
                aria-label={`Lưu mẫu ${displayTitle}`}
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
                  onClick={() => {
                    closeActionsImmediately();
                    onDelete();
                  }}
                  className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`Xóa ${displayTitle}`}
                  title="Xóa mục này"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          </div>,
          document.body,
        )}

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
        <span className="block truncate text-xs font-bold text-slate-900">{resolveSectionTabTitle(section)}</span>
        <span className="block text-[11px] text-slate-400">
          {section.kind === "image" ? IMAGE_CATEGORY_LABELS[section.imageCategory ?? "cover"] : meta.label} · {slideCount} slide
        </span>
      </span>
    </div>
  );
}
