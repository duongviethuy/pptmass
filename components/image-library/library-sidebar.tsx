"use client";

import {
  Clock,
  FolderKanban,
  Globe,
  HardDrive,
  Star,
  X,
} from "lucide-react";

import type {
  LibraryViewId,
  SelectedFolderScope,
} from "@/components/image-library/library-types";
import { cn } from "@/lib/utils";

const PRIMARY_SPACES: Array<{ id: LibraryViewId; label: string; icon: typeof HardDrive }> = [
  { id: "all", label: "Tất cả", icon: FolderKanban },
  { id: "mine", label: "Kho của tôi", icon: HardDrive },
  { id: "public", label: "Kho công khai", icon: Globe },
];

const QUICK_VIEWS: Array<{ id: LibraryViewId; label: string; icon: typeof Clock }> = [
  { id: "recent", label: "Gần đây", icon: Clock },
  { id: "favorites", label: "Yêu thích", icon: Star },
];

/**
 * Thanh điều hướng danh mục có đệm trắng đồng bộ toàn hệ thống PPTMass:
 * - Chia rõ 2 nhóm hợp lý theo mô hình thư mục + ảnh:
 *   1. Không gian lưu trữ: Tất cả, Kho của tôi, Kho công khai.
 *   2. Truy cập nhanh: Gần đây, Yêu thích.
 * - Dạng drawer trên mobile.
 */
export function LibrarySidebar({
  activeView,
  onSelectView,
  selectedFolder,
  onSelectFolder,
  viewCounts,
  mobileOpen,
  onCloseMobile,
}: {
  activeView: LibraryViewId;
  onSelectView: (view: LibraryViewId) => void;
  selectedFolder: SelectedFolderScope;
  onSelectFolder: (folder: SelectedFolderScope) => void;
  viewCounts: Record<LibraryViewId, number>;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const renderList = (items: Array<{ id: LibraryViewId; label: string; icon: typeof HardDrive }>) => (
    <div className="space-y-1">
      {items.map((view) => {
        const Icon = view.icon;
        const active = activeView === view.id && selectedFolder === "all";
        const count = viewCounts[view.id];

        return (
          <button
            key={view.id}
            type="button"
            aria-current={active ? "page" : undefined}
            onClick={() => {
              onSelectView(view.id);
              onSelectFolder("all");
              onCloseMobile();
            }}
            className={cn(
              "flex min-h-10 w-full items-center justify-between gap-2.5 rounded-xl px-3 text-left text-[13px] font-medium transition",
              active
                ? "bg-violet-50 font-semibold text-violet-800 ring-1 ring-violet-200/80"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Icon
                className={cn(
                  "size-[18px] shrink-0",
                  active
                    ? "text-violet-700"
                    : view.id === "favorites"
                      ? "text-amber-500"
                      : "text-slate-400",
                )}
              />
              <span className="truncate">{view.label}</span>
            </span>
            <span
              className={cn(
                "shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                active ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-500",
              )}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );

  const navContent = (
    <nav aria-label="Danh mục kho hình ảnh" className="space-y-4">
      <div>
        <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Kho lưu trữ
        </p>
        {renderList(PRIMARY_SPACES)}
      </div>

      <div className="border-t border-slate-100 pt-3.5">
        <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Truy cập nhanh
        </p>
        {renderList(QUICK_VIEWS)}
      </div>
    </nav>
  );

  return (
    <>
      {/* Desktop Card Sidebar (đệm trắng đồng bộ) */}
      <aside className="hidden w-56 shrink-0 lg:block">
        <div className="sticky top-20 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
          {navContent}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Danh mục kho hình ảnh"
          className="animate-modal-backdrop fixed inset-0 z-50 flex bg-slate-950/45 backdrop-blur-2xs lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="flex h-full w-72 max-w-[84vw] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3.5">
              <span className="text-sm font-bold text-slate-900">Danh mục</span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Đóng danh mục"
                className="inline-flex size-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3.5">{navContent}</div>
          </div>
        </div>
      )}
    </>
  );
}
