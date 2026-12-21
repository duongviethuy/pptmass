"use client";

import { CheckSquare, FolderInput, Star, Trash2, X } from "lucide-react";

import { cn } from "@/lib/utils";

type BulkSelectionBarProps = {
  selectedCount: number;
  selectableVisibleCount: number;
  foldersReady: boolean;
  isRunningBulk: boolean;
  allSelectedAreFavorites: boolean;
  onSelectAll: () => void;
  onOpenMove: () => void;
  onToggleFavorite: (nextFavorite: boolean) => void;
  onOpenDelete: () => void;
  onClearSelection: () => void;
};

/** Thanh thao tác nổi ở cạnh dưới khi người dùng chọn một hoặc nhiều hình ảnh trong thư viện. */
export function BulkSelectionBar({
  selectedCount,
  selectableVisibleCount,
  foldersReady,
  isRunningBulk,
  allSelectedAreFavorites,
  onSelectAll,
  onOpenMove,
  onToggleFavorite,
  onOpenDelete,
  onClearSelection,
}: BulkSelectionBarProps) {
  if (selectedCount === 0) return null;

  return (
    <div
      role="region"
      aria-label="Thao tác hàng loạt cho ảnh đã chọn"
      className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-xl backdrop-blur-sm sm:bottom-5"
      style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))" }}
    >
      <div className="flex items-center gap-3 text-xs">
        <span className="font-bold text-slate-900">
          Đã chọn {selectedCount}
          {selectableVisibleCount > 0 ? ` / ${selectableVisibleCount}` : ""} ảnh
        </span>
        {selectableVisibleCount > selectedCount && (
          <button
            type="button"
            onClick={onSelectAll}
            className="inline-flex items-center gap-1 font-semibold text-violet-700 hover:underline"
          >
            <CheckSquare className="size-3.5" /> Chọn tất cả
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {foldersReady && (
          <button
            type="button"
            disabled={isRunningBulk}
            onClick={onOpenMove}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <FolderInput className="size-3.5" /> Di chuyển
          </button>
        )}

        <button
          type="button"
          disabled={isRunningBulk}
          onClick={() => onToggleFavorite(!allSelectedAreFavorites)}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Star
            className={cn("size-3.5", allSelectedAreFavorites ? "fill-amber-400 text-amber-500" : "text-amber-500")}
          />
          {allSelectedAreFavorites ? "Bỏ yêu thích" : "Yêu thích"}
        </button>

        <button
          type="button"
          disabled={isRunningBulk}
          onClick={onOpenDelete}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
        >
          <Trash2 className="size-3.5" /> Xóa
        </button>

        <button
          type="button"
          onClick={onClearSelection}
          aria-label="Bỏ chọn tất cả"
          className="inline-flex size-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
