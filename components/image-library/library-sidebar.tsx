"use client";

import {
  Clock,
  FolderPlus,
  Globe,
  Images,
  Star,
  Upload,
  User,
  X,
} from "lucide-react";

import type {
  LibraryViewId,
  SelectedFolderScope,
} from "@/components/image-library/library-types";
import { cn } from "@/lib/utils";

/**
 * Sidebar điều hướng gọn gàng phong cách Google Drive:
 * - Cụm nút tạo nhanh (+ Thư mục mới / Tải ảnh lên) ở đầu cột trái.
 * - Các bộ sưu tập chính (Tất cả, Ảnh của tôi, Ảnh công khai, Gần đây, Yêu thích).
 * - Toàn bộ thư mục được hiển thị & kéo-thả trực tiếp trong vùng xem chính bên phải.
 */
export function LibrarySidebar({
  activeView,
  onSelectView,
  selectedFolder,
  onSelectFolder,
  foldersReady,
  canCreateFolderHere,
  viewCounts,
  onRequestCreateFolder,
  onOpenUpload,
  mobileOpen,
  onCloseMobile,
}: {
  activeView: LibraryViewId;
  onSelectView: (view: LibraryViewId) => void;
  selectedFolder: SelectedFolderScope;
  onSelectFolder: (folder: SelectedFolderScope) => void;
  foldersReady: boolean;
  canCreateFolderHere: boolean;
  viewCounts: Record<LibraryViewId, number>;
  onRequestCreateFolder: () => void;
  onOpenUpload: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const views: Array<{ id: LibraryViewId; label: string; icon: typeof Images }> = [
    { id: "all", label: "Tất cả tài nguyên", icon: Images },
    { id: "mine", label: "Ảnh của tôi", icon: User },
    { id: "public", label: "Ảnh công khai", icon: Globe },
    { id: "recent", label: "Tải lên gần đây", icon: Clock },
    { id: "favorites", label: "Yêu thích", icon: Star },
  ];

  const sidebarBody = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3.5 lg:hidden">
        <span className="text-sm font-extrabold text-slate-900">Kho hình ảnh</span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Đóng danh mục"
          className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
        {/* Quick Actions (Google Drive style) */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              onOpenUpload();
              onCloseMobile();
            }}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-3 text-xs font-bold text-white shadow-xs transition hover:bg-violet-800"
          >
            <Upload className="size-4" /> Tải ảnh lên
          </button>

          {foldersReady && canCreateFolderHere && (
            <button
              type="button"
              onClick={() => {
                onRequestCreateFolder();
                onCloseMobile();
              }}
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50/60 hover:text-violet-800"
            >
              <FolderPlus className="size-3.5 text-amber-500" /> Thư mục mới
            </button>
          )}
        </div>

        {/* Collections */}
        <div className="border-t border-slate-100 pt-3">
          <p className="mb-1.5 px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            Bộ sưu tập
          </p>
          <div className="space-y-0.5">
            {views.map((view) => {
              const Icon = view.icon;
              const active = activeView === view.id && selectedFolder === "all";
              return (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => {
                    onSelectView(view.id);
                    onSelectFolder("all");
                    onCloseMobile();
                  }}
                  className={cn(
                    "flex h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs font-semibold transition",
                    active
                      ? "bg-violet-50 text-violet-800 ring-1 ring-violet-200/80"
                      : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        active ? "text-violet-700" : view.id === "favorites" ? "text-amber-500" : "text-slate-400",
                      )}
                    />
                    <span>{view.label}</span>
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                      active ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-500",
                    )}
                  >
                    {viewCounts[view.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-56 shrink-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs lg:block">
        {sidebarBody}
      </aside>

      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Danh mục kho ảnh"
          className="fixed inset-0 z-50 flex bg-slate-950/45 backdrop-blur-2xs lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="h-full w-64 max-w-[84vw] shadow-2xl">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
