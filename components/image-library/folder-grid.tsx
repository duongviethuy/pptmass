"use client";

import {
  Folder,
  FolderOpen,
  Globe,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Trash2,
  User,
} from "lucide-react";
import { useState, type DragEvent } from "react";

import {
  DRIVE_DRAG_MIME,
  parseDriveDragPayload,
  type DriveDragPayload,
  type LibraryLayoutMode,
  type UserLibraryFolderItem,
} from "@/components/image-library/library-types";
import { cn } from "@/lib/utils";

/**
 * Hiển thị danh sách thư mục trực tiếp ở vùng nội dung chính (phong cách Google Drive):
 * - Bấm vào thẻ/hàng để mở vào bên trong thư mục.
 * - Hỗ trợ kéo-thả đầy đủ: kéo ảnh vào thư mục, kéo thư mục vào thư mục khác, hoặc kéo tệp ảnh từ máy tính thả trực tiếp vào thư mục.
 * - Nút chuyển Công khai/Riêng tư CHỈ hiển thị cho Admin / Quản trị viên sở hữu thư mục gốc; ẩn hoàn toàn với người dùng thường.
 */
export function FolderGrid({
  folders,
  layoutMode,
  folderTotalImageCounts,
  folderSubfolderCounts,
  busyMap,
  onOpenFolder,
  onRequestRename,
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
  onRequestToggleVisibility: (folder: UserLibraryFolderItem) => void;
  onRequestDelete: (folder: UserLibraryFolderItem) => void;
  onDropImagesToFolder: (imageIds: string[], targetFolderId: string) => void;
  onDropFolderToFolder: (sourceFolderId: string, targetFolderId: string) => void;
  onDropFilesToFolder: (files: File[], targetFolderId: string) => void;
}) {
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [draggingFolderId, setDraggingFolderId] = useState<string | null>(null);

  if (folders.length === 0) return null;

  function handleFolderDragStart(e: DragEvent, folder: UserLibraryFolderItem) {
    if (!folder.isOwner) return;
    const payload: DriveDragPayload = { kind: "folder", id: folder.id };
    e.dataTransfer.setData(DRIVE_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
    setDraggingFolderId(folder.id);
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
    if (dragOverFolderId !== folder.id) {
      setDragOverFolderId(folder.id);
    }
  }

  function handleFolderDragLeave(e: DragEvent, folderId: string) {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    if (dragOverFolderId === folderId) {
      setDragOverFolderId(null);
    }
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

  if (layoutMode === "list") {
    return (
      <section className="space-y-2">
        <h2 className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
          Thư mục ({folders.length})
        </h2>
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-2.5">Tên thư mục</th>
                  <th className="px-3 py-2.5">Chế độ</th>
                  <th className="px-3 py-2.5">Nội dung</th>
                  <th className="px-3 py-2.5">Chủ sở hữu</th>
                  <th className="px-4 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {folders.map((folder) => {
                  const isBusy = Boolean(busyMap[folder.id]);
                  const imgCount = folderTotalImageCounts.get(folder.id) ?? 0;
                  const subCount = folderSubfolderCounts.get(folder.id) ?? 0;
                  const isPublic = folder.visibility === "public";
                  const isDropTarget = dragOverFolderId === folder.id;
                  const isDragging = draggingFolderId === folder.id;

                  return (
                    <tr
                      key={folder.id}
                      draggable={folder.isOwner}
                      onDragStart={(e) => handleFolderDragStart(e, folder)}
                      onDragEnd={handleFolderDragEnd}
                      onDragOver={(e) => handleFolderDragOver(e, folder)}
                      onDragLeave={(e) => handleFolderDragLeave(e, folder.id)}
                      onDrop={(e) => handleFolderDrop(e, folder)}
                      onClick={() => onOpenFolder(folder.id)}
                      className={cn(
                        "cursor-pointer transition",
                        isDropTarget
                          ? "bg-violet-50 ring-2 ring-inset ring-violet-500"
                          : "hover:bg-slate-50/80",
                        isDragging && "opacity-50",
                      )}
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              "flex size-8 shrink-0 items-center justify-center rounded-lg",
                              isPublic ? "bg-violet-100 text-violet-700" : "bg-amber-50 text-amber-600",
                            )}
                          >
                            {isDropTarget ? (
                              <FolderOpen className="size-4 fill-current/20" />
                            ) : (
                              <Folder className="size-4 fill-current/15" />
                            )}
                          </span>
                          <span className="truncate font-bold text-slate-900">{folder.name}</span>
                          {isDropTarget && (
                            <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              Thả vào đây
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                            isPublic ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-600",
                          )}
                        >
                          {isPublic ? <Globe className="size-2.5" /> : <Lock className="size-2.5" />}
                          {isPublic ? "Công khai" : "Riêng tư"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                        {imgCount} ảnh{subCount > 0 ? ` · ${subCount} thư mục con` : ""}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-600">{folder.ownerName}</td>
                      <td
                        className="whitespace-nowrap px-4 py-2.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          {folder.canChangeVisibility && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onRequestToggleVisibility(folder)}
                              title={
                                isPublic
                                  ? "Đang Công khai — bấm để chuyển cả thư mục sang Riêng tư"
                                  : "Đang Riêng tư — bấm để chia sẻ Công khai toàn bộ thư mục"
                              }
                              className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : isPublic ? (
                                <Globe className="size-3.5 text-violet-700" />
                              ) : (
                                <LockOpen className="size-3.5" />
                              )}
                            </button>
                          )}
                          {folder.canManage && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onRequestRename(folder)}
                                title="Đổi tên thư mục"
                                className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-violet-300 hover:text-violet-700 disabled:opacity-50"
                              >
                                <Pencil className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onRequestDelete(folder)}
                                title="Xóa thư mục"
                                className="inline-flex size-7 items-center justify-center rounded-lg border border-rose-100 bg-white text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                              >
                                <Trash2 className="size-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
          Thư mục ({folders.length})
        </h2>
        <span className="hidden text-[11px] text-slate-400 sm:inline">
          Mẹo: Kéo thả ảnh hoặc thư mục khác vào thư mục để sắp xếp
        </span>
      </div>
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
                "group relative flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border bg-white px-3.5 py-3 shadow-2xs transition",
                isDropTarget
                  ? "scale-[1.01] border-violet-500 bg-violet-50/90 ring-2 ring-violet-500/30 shadow-md"
                  : isPublic
                    ? "border-violet-200/80 hover:border-violet-400 hover:bg-violet-50/30 hover:shadow-sm"
                    : "border-slate-200/90 hover:border-violet-300 hover:bg-slate-50/60 hover:shadow-sm",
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
                        ? "bg-violet-100 text-violet-700 group-hover:bg-violet-200/80"
                        : "bg-amber-50 text-amber-600 group-hover:bg-amber-100/80",
                  )}
                >
                  {isDropTarget ? (
                    <FolderOpen className="size-5 fill-current/20" />
                  ) : (
                    <>
                      <Folder className="size-5 fill-current/15 group-hover:hidden" />
                      <FolderOpen className="hidden size-5 fill-current/15 group-hover:block" />
                    </>
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-xs font-extrabold text-slate-900" title={folder.name}>
                      {folder.name}
                    </p>
                  </div>

                  {isDropTarget ? (
                    <p className="mt-1 text-[10px] font-bold text-violet-700">Thả vào thư mục này</p>
                  ) : (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span
                        className={cn(
                          "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-bold leading-none",
                          isPublic ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-600",
                        )}
                      >
                        {isPublic ? <Globe className="size-2.5" /> : <Lock className="size-2.5" />}
                        {isPublic ? "Công khai" : "Riêng tư"}
                      </span>
                      <span className="font-semibold tabular-nums text-slate-500">
                        {imgCount} ảnh{subCount > 0 ? ` · ${subCount} mục con` : ""}
                      </span>
                    </div>
                  )}

                  {!folder.isOwner && !isDropTarget && (
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-slate-400">
                      <User className="size-2.5 shrink-0" />
                      <span className="truncate">{folder.ownerName}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Action buttons (only for owner; visibility toggle strictly Admin/Mod only) */}
              {folder.canManage && !isDropTarget && (
                <div
                  className="flex shrink-0 items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {folder.canChangeVisibility && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onRequestToggleVisibility(folder)}
                      title={
                        isPublic
                          ? "Đang Công khai — bấm để chuyển cả thư mục sang Riêng tư"
                          : "Đang Riêng tư — bấm để chia sẻ Công khai toàn bộ thư mục"
                      }
                      className={cn(
                        "inline-flex size-7 items-center justify-center rounded-lg border transition disabled:opacity-50",
                        isPublic
                          ? "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100"
                          : "border-slate-200 bg-white text-slate-500 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700",
                      )}
                    >
                      {isBusy ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : isPublic ? (
                        <Globe className="size-3.5" />
                      ) : (
                        <LockOpen className="size-3.5" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRequestRename(folder)}
                    title="Đổi tên thư mục"
                    className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 opacity-0 transition group-hover:opacity-100 hover:border-violet-300 hover:text-violet-700 focus:opacity-100 disabled:opacity-50"
                  >
                    <Pencil className="size-3" />
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRequestDelete(folder)}
                    title="Xóa thư mục"
                    className="inline-flex size-7 items-center justify-center rounded-lg border border-rose-100 bg-white text-rose-600 opacity-0 transition group-hover:opacity-100 hover:bg-rose-50 focus:opacity-100 disabled:opacity-50"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
