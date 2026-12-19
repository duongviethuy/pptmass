"use client";

import {
  Folder,
  FolderInput,
  FolderOpen,
  Globe,
  Loader2,
  Lock,
  LockOpen,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";

import {
  DRIVE_DRAG_MIME,
  parseDriveDragPayload,
  type DriveDragPayload,
  type LibraryLayoutMode,
  type UserLibraryFolderItem,
} from "@/components/image-library/library-types";
import { cn } from "@/lib/utils";

/**
 * Hiển thị danh sách thư mục trực tiếp ở vùng nội dung chính:
 * - Thiết kế tối giản, không bày dày đặc nút icon; gom thao tác vào menu `...` rõ ràng.
 * - Hỗ trợ cả kéo-thả (ảnh vào thư mục, thư mục vào thư mục, tệp từ máy tính vào thư mục) lẫn thao tác Di chuyển bằng menu.
 * - Nút chuyển Công khai / Riêng tư CHỈ hiển thị cho Admin / Quản trị viên sở hữu thư mục gốc.
 */
export function FolderGrid({
  folders,
  layoutMode,
  folderTotalImageCounts,
  folderSubfolderCounts,
  busyMap,
  onOpenFolder,
  onRequestRename,
  onRequestMove,
  onRequestToggleVisibility,
  onRequestDelete,
  onDropImagesToFolder,
  onDropFolderToFolder,
  onDropFilesToFolder,
}: {
  folders: UserLibraryFolderItem[];
  layoutMode: LibraryLayoutMode;
  folderTotalImageCounts: Map<string, number>;
  folderSubfolderCounts: Map<string, number>;
  busyMap: Record<string, boolean>;
  onOpenFolder: (folderId: string) => void;
  onRequestRename: (folder: UserLibraryFolderItem) => void;
  onRequestMove: (folder: UserLibraryFolderItem) => void;
  onRequestToggleVisibility: (folder: UserLibraryFolderItem) => void;
  onRequestDelete: (folder: UserLibraryFolderItem) => void;
  onDropImagesToFolder: (imageIds: string[], targetFolderId: string) => void;
  onDropFolderToFolder: (sourceFolderId: string, targetFolderId: string) => void;
  onDropFilesToFolder: (files: File[], targetFolderId: string) => void;
}) {
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [draggingFolderId, setDraggingFolderId] = useState<string | null>(null);
  const [openMenuFolderId, setOpenMenuFolderId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuFolderId) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuFolderId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuFolderId(null);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenuFolderId]);

  if (folders.length === 0) return null;

  function handleFolderDragStart(e: DragEvent, folder: UserLibraryFolderItem) {
    if (!folder.isOwner) return;
    const payload: DriveDragPayload = { kind: "folder", id: folder.id };
    e.dataTransfer.setData(DRIVE_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
    setDraggingFolderId(folder.id);
    setOpenMenuFolderId(null);
  }

  function handleFolderDragEnd() {
    setDraggingFolderId(null);
    setDragOverFolderId(null);
  }

  function handleFolderDragOver(e: DragEvent, folder: UserLibraryFolderItem) {
    if (!folder.isOwner) return;
    const hasInternal = e.dataTransfer.types.includes(DRIVE_DRAG_MIME);
    const hasFiles = e.dataTransfer.types.includes("Files");
    if (!hasInternal && !hasFiles) return;
    if (draggingFolderId === folder.id) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = hasInternal ? "move" : "copy";
    if (dragOverFolderId !== folder.id) setDragOverFolderId(folder.id);
  }

  function handleFolderDragLeave(e: DragEvent, folderId: string) {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    if (dragOverFolderId === folderId) setDragOverFolderId(null);
  }

  function handleFolderDrop(e: DragEvent, folder: UserLibraryFolderItem) {
    if (!folder.isOwner) return;
    const payload = parseDriveDragPayload(e.dataTransfer);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (!payload && files.length === 0) return;

    e.preventDefault();
    e.stopPropagation();
    setDragOverFolderId(null);
    setDraggingFolderId(null);

    if (payload) {
      if (payload.kind === "images") {
        onDropImagesToFolder(payload.ids, folder.id);
      } else if (payload.kind === "folder" && payload.id !== folder.id) {
        onDropFolderToFolder(payload.id, folder.id);
      }
      return;
    }

    if (files.length > 0) {
      onDropFilesToFolder(files, folder.id);
    }
  }

  function renderFolderMenu(folder: UserLibraryFolderItem, isBusy: boolean) {
    if (!folder.canManage) return null;
    const isOpen = openMenuFolderId === folder.id;
    const isPublic = folder.visibility === "public";

    return (
      <div
        ref={isOpen ? menuContainerRef : undefined}
        className="relative shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={isBusy}
          onClick={() => setOpenMenuFolderId((cur) => (cur === folder.id ? null : folder.id))}
          aria-label={`Tùy chọn thư mục ${folder.name}`}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50",
            isOpen
              ? "bg-slate-100 text-slate-900 opacity-100"
              : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
          )}
        >
          {isBusy ? <Loader2 className="size-4 animate-spin" /> : <MoreVertical className="size-4" />}
        </button>

        {isOpen && (
          <div
            role="menu"
            className="animate-modal-panel absolute right-0 z-30 mt-1 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-xs shadow-xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenuFolderId(null);
                onRequestRename(folder);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="size-3.5 text-slate-400" /> Đổi tên
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenuFolderId(null);
                onRequestMove(folder);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
            >
              <FolderInput className="size-3.5 text-slate-400" /> Di chuyển...
            </button>

            {folder.canChangeVisibility && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenuFolderId(null);
                  onRequestToggleVisibility(folder);
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
              >
                {isPublic ? (
                  <>
                    <Lock className="size-3.5 text-slate-400" /> Chuyển sang Riêng tư
                  </>
                ) : (
                  <>
                    <LockOpen className="size-3.5 text-violet-600" /> Chia sẻ Công khai
                  </>
                )}
              </button>
            )}

            <div className="my-1 border-t border-slate-100" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenuFolderId(null);
                onRequestDelete(folder);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="size-3.5" /> Xóa thư mục
            </button>
          </div>
        )}
      </div>
    );
  }

  if (layoutMode === "list") {
    return (
      <section className="space-y-2">
        <h3 className="px-1 text-xs font-semibold text-slate-500">Thư mục</h3>
        <div className="divide-y divide-slate-100 overflow-visible rounded-2xl border border-slate-200/80 bg-white">
          {folders.map((folder) => {
            const isBusy = Boolean(busyMap[folder.id]);
            const imgCount = folderTotalImageCounts.get(folder.id) ?? 0;
            const subCount = folderSubfolderCounts.get(folder.id) ?? 0;
            const isPublic = folder.visibility === "public";
            const isDropTarget = dragOverFolderId === folder.id;
            const isDragging = draggingFolderId === folder.id;

            return (
              <div
                key={folder.id}
                draggable={folder.isOwner}
                onDragStart={(e) => handleFolderDragStart(e, folder)}
                onDragEnd={handleFolderDragEnd}
                onDragOver={(e) => handleFolderDragOver(e, folder)}
                onDragLeave={(e) => handleFolderDragLeave(e, folder.id)}
                onDrop={(e) => handleFolderDrop(e, folder)}
                onClick={() => onOpenFolder(folder.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenFolder(folder.id);
                  }
                }}
                className={cn(
                  "group flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 transition first:rounded-t-2xl last:rounded-b-2xl",
                  isDropTarget ? "bg-violet-50 ring-2 ring-inset ring-violet-500" : "hover:bg-slate-50/80",
                  isDragging && "opacity-45",
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-xl",
                      isPublic ? "bg-violet-100/80 text-violet-700" : "bg-amber-50 text-amber-600",
                    )}
                  >
                    {isDropTarget ? <FolderOpen className="size-4.5" /> : <Folder className="size-4.5 fill-current/15" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">{folder.name}</p>
                      {isPublic && (
                        <Globe className="size-3.5 shrink-0 text-violet-600" aria-label="Thư mục công khai" />
                      )}
                      {isDropTarget && (
                        <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          Thả vào đây
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {imgCount} ảnh{subCount > 0 ? ` · ${subCount} thư mục con` : ""}
                      {!folder.isOwner ? ` · ${folder.ownerName}` : ""}
                    </p>
                  </div>
                </div>

                {renderFolderMenu(folder, isBusy)}
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-2.5">
      <h3 className="px-1 text-xs font-semibold text-slate-500">Thư mục</h3>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
        {folders.map((folder) => {
          const isBusy = Boolean(busyMap[folder.id]);
          const imgCount = folderTotalImageCounts.get(folder.id) ?? 0;
          const subCount = folderSubfolderCounts.get(folder.id) ?? 0;
          const isPublic = folder.visibility === "public";
          const isDropTarget = dragOverFolderId === folder.id;
          const isDragging = draggingFolderId === folder.id;

          return (
            <div
              key={folder.id}
              draggable={folder.isOwner}
              onDragStart={(e) => handleFolderDragStart(e, folder)}
              onDragEnd={handleFolderDragEnd}
              onDragOver={(e) => handleFolderDragOver(e, folder)}
              onDragLeave={(e) => handleFolderDragLeave(e, folder.id)}
              onDrop={(e) => handleFolderDrop(e, folder)}
              onClick={() => onOpenFolder(folder.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenFolder(folder.id);
                }
              }}
              className={cn(
                "group relative flex cursor-pointer items-center justify-between gap-2.5 rounded-2xl border bg-white px-3.5 py-3 transition",
                isDropTarget
                  ? "border-violet-500 bg-violet-50/90 ring-2 ring-violet-500/25"
                  : "border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/60",
                isDragging && "opacity-45",
              )}
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl transition",
                    isDropTarget
                      ? "bg-violet-600 text-white"
                      : isPublic
                        ? "bg-violet-100/80 text-violet-700"
                        : "bg-amber-50 text-amber-600",
                  )}
                >
                  {isDropTarget ? (
                    <FolderOpen className="size-5" />
                  ) : (
                    <Folder className="size-5 fill-current/15" />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-[13px] font-semibold text-slate-900" title={folder.name}>
                      {folder.name}
                    </p>
                    {isPublic && (
                      <Globe
                        className="size-3.5 shrink-0 text-violet-600"
                        aria-label="Thư mục công khai"
                      />
                    )}
                  </div>

                  {isDropTarget ? (
                    <p className="mt-0.5 text-xs font-semibold text-violet-700">Thả vào thư mục này</p>
                  ) : (
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {imgCount} ảnh{subCount > 0 ? ` · ${subCount} mục con` : ""}
                      {!folder.isOwner ? ` · ${folder.ownerName}` : ""}
                    </p>
                  )}
                </div>
              </div>

              {!isDropTarget && renderFolderMenu(folder, isBusy)}
            </div>
          );
        })}
      </div>
    </section>
  );
}
