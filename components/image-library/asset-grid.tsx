"use client";

/* eslint-disable @next/next/no-img-element -- images served through authenticated /api/images/[id] proxy. */
import {
  Check,
  Eye,
  Folder,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Star,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import { useState, type DragEvent } from "react";

import {
  DRIVE_DRAG_MIME,
  type DriveDragPayload,
  type LibraryLayoutMode,
  type UserLibraryFolderItem,
  type UserLibraryImageItem,
} from "@/components/image-library/library-types";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

export function AssetGrid({
  items,
  totalCount,
  isLoading,
  layoutMode,
  foldersById,
  isSelectionMode,
  selectedIds,
  onToggleSelect,
  onOpenPreview,
  onRename,
  onToggleFavorite,
  onToggleVisibility,
  onRequestDelete,
  onOpenUpload,
  onOpenCreateFolder,
  canCreateFolderHere = false,
  busyMap,
}: {
  items: UserLibraryImageItem[];
  totalCount: number;
  isLoading: boolean;
  layoutMode: LibraryLayoutMode;
  foldersById: Map<string, UserLibraryFolderItem>;
  isSelectionMode: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onOpenPreview: (item: UserLibraryImageItem) => void;
  onRename: (item: UserLibraryImageItem, nextName: string) => Promise<void>;
  onToggleFavorite: (item: UserLibraryImageItem) => Promise<void>;
  onToggleVisibility: (item: UserLibraryImageItem) => Promise<void>;
  onRequestDelete: (item: UserLibraryImageItem) => void;
  onOpenUpload: () => void;
  onOpenCreateFolder?: () => void;
  canCreateFolderHere?: boolean;
  busyMap: Record<string, boolean>;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);

  function handleImageDragStart(e: DragEvent, item: UserLibraryImageItem) {
    if (!item.isOwner || !item.id) return;
    const ids = selectedIds.has(item.id) ? Array.from(selectedIds) : [item.id];
    const payload: DriveDragPayload = { kind: "images", ids };
    e.dataTransfer.setData(DRIVE_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
    setDraggingId(item.id);
  }

  function handleImageDragEnd() {
    setDraggingId(null);
  }

  function startInlineRename(item: UserLibraryImageItem) {
    if (!item.id || !item.canRename) return;
    setEditingId(item.id);
    setEditingName(item.displayName);
  }

  async function commitInlineRename(item: UserLibraryImageItem) {
    if (!item.id) return;
    const trimmed = editingName.trim();
    if (!trimmed || trimmed === item.displayName) {
      setEditingId(null);
      return;
    }
    await onRename(item, trimmed);
    setEditingId(null);
  }

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 10 }, (_, idx) => (
          <div key={idx} className="skeleton h-46 rounded-xl border border-slate-200" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
          <ImageIcon className="size-6" />
        </span>
        <p className="mt-3 text-sm font-extrabold text-slate-900">
          {totalCount === 0 ? "Kho hình ảnh còn trống" : "Không tìm thấy hình ảnh phù hợp"}
        </p>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
          {totalCount === 0
            ? "Tải lên ảnh bìa lễ, tranh phụng vụ hoặc nền slide để quản lý tập trung và tái sử dụng nhanh trong trình soạn thảo."
            : "Thử thay đổi bộ lọc thư mục, định dạng hoặc từ khóa tìm kiếm."}
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {canCreateFolderHere && onOpenCreateFolder && (
            <button
              type="button"
              onClick={onOpenCreateFolder}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-violet-300 hover:bg-violet-50/60 hover:text-violet-800"
            >
              <FolderPlus className="size-3.5 text-amber-500" /> Tạo thư mục mới
            </button>
          )}
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex h-9.5 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white shadow-xs hover:bg-violet-800"
          >
            <Upload className="size-3.5" /> {totalCount === 0 ? "Tải ảnh đầu tiên" : "Tải ảnh lên"}
          </button>
        </div>
      </div>
    );
  }

  if (layoutMode === "list") {
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                {isSelectionMode && <th className="w-10 px-3 py-3 text-center">Chọn</th>}
                <th className="px-3 py-3">Tài nguyên</th>
                <th className="px-3 py-3">Định dạng</th>
                <th className="px-3 py-3">Dung lượng</th>
                <th className="px-3 py-3">Thư mục</th>
                <th className="px-3 py-3">Người tải</th>
                <th className="px-3 py-3">Cập nhật</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => {
                const key = item.id ?? item.objectPath;
                const isSelected = Boolean(item.id && selectedIds.has(item.id));
                const isBusy = Boolean(busyMap[key]);
                const folderName = item.folderId ? foldersById.get(item.folderId)?.name : null;

                return (
                  <tr
                    key={key}
                    draggable={Boolean(item.isOwner && item.id)}
                    onDragStart={(e) => handleImageDragStart(e, item)}
                    onDragEnd={handleImageDragEnd}
                    className={cn(
                      "transition",
                      item.isOwner && item.id && "cursor-grab active:cursor-grabbing",
                      isSelected ? "bg-violet-50/60" : "hover:bg-slate-50/70",
                      draggingId === item.id && "opacity-45",
                    )}
                  >
                    {isSelectionMode && (
                      <td className="px-3 py-2.5 text-center">
                        {item.isOwner && item.id ? (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => onToggleSelect(item.id!)}
                            aria-label={`Chọn ${item.displayName}`}
                            className="size-4 cursor-pointer rounded border-slate-300 accent-violet-700"
                          />
                        ) : null}
                      </td>
                    )}
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenPreview(item)}
                        className="flex items-center gap-2.5 text-left"
                      >
                        <div className="h-10 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                          <img
                            src={item.publicUrl}
                            alt={item.displayName}
                            loading="lazy"
                            className="size-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="max-w-60 truncate font-bold text-slate-900 hover:text-violet-700">
                            {item.displayName}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-semibold">
                            <span
                              className={cn(
                                "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5",
                                item.visibility === "public"
                                  ? "bg-violet-100 text-violet-800"
                                  : "bg-slate-100 text-slate-700",
                              )}
                            >
                              {item.visibility === "public" ? <Globe className="size-2.5" /> : <Lock className="size-2.5" />}
                              {item.visibility === "public" ? "Công khai" : "Riêng tư"}
                            </span>
                            {item.width && item.height && (
                              <span className="text-slate-400">
                                {item.width}×{item.height}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                        {item.format}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-slate-600">
                      {formatFileSize(item.sizeBytes)}
                    </td>
                    <td className="px-3 py-2.5">
                      {folderName ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          <Folder className="size-3 text-amber-500" /> {folderName}
                        </span>
                      ) : (
                        <span className="text-slate-400">Chưa phân loại</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-700">{item.ownerName}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-slate-500">
                      {item.lastChangedLabel}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {item.isOwner && item.id && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void onToggleFavorite(item)}
                            title={item.isFavorite ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
                            className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-amber-50 hover:text-amber-600"
                          >
                            <Star className={cn("size-3.5", item.isFavorite && "fill-amber-400 text-amber-500")} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenPreview(item)}
                          title="Xem chi tiết & thao tác"
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 px-2 text-[11px] font-bold text-slate-700 hover:border-violet-300 hover:text-violet-700"
                        >
                          <Eye className="size-3.5" /> Chi tiết
                        </button>
                        {item.canDelete && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onRequestDelete(item)}
                            title="Xóa ảnh"
                            className="inline-flex size-7 items-center justify-center rounded-lg border border-rose-100 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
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
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
      {items.map((item) => {
        const key = item.id ?? item.objectPath;
        const isSelected = Boolean(item.id && selectedIds.has(item.id));
        const isEditing = Boolean(item.id && editingId === item.id);
        const isBusy = Boolean(busyMap[key]);
        const folderName = item.folderId ? foldersById.get(item.folderId)?.name : null;

        return (
          <article
            key={key}
            draggable={Boolean(item.isOwner && item.id && !isEditing)}
            onDragStart={(e) => handleImageDragStart(e, item)}
            onDragEnd={handleImageDragEnd}
            className={cn(
              "group flex flex-col overflow-hidden rounded-xl border bg-white shadow-2xs transition",
              item.isOwner && item.id && !isEditing && "cursor-grab active:cursor-grabbing",
              isSelected
                ? "border-violet-500 ring-2 ring-violet-500/20"
                : "border-slate-200/90 hover:border-violet-300 hover:shadow-sm",
              draggingId === item.id && "opacity-45",
            )}
          >
            {/* Thumbnail */}
            <div className="relative aspect-video w-full overflow-hidden bg-slate-100">
              <button
                type="button"
                onClick={() => {
                  if (isSelectionMode && item.isOwner && item.id) {
                    onToggleSelect(item.id);
                    return;
                  }
                  onOpenPreview(item);
                }}
                className={cn(
                  "block size-full text-left focus:outline-none",
                  isSelectionMode && !item.isOwner && "opacity-60",
                )}
                aria-label={
                  isSelectionMode && item.isOwner && item.id
                    ? `${isSelected ? "Bỏ chọn" : "Chọn"} ${item.displayName}`
                    : `Xem chi tiết ${item.displayName}`
                }
              >
                <img
                  src={item.publicUrl}
                  alt={item.displayName}
                  loading="lazy"
                  className="size-full object-cover transition duration-300 group-hover:scale-[1.03]"
                />
              </button>

              {/* Top-left: Selection checkbox (chỉ hiện khi bật Chọn nhiều) + Visibility badge */}
              <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5">
                {isSelectionMode && item.isOwner && item.id && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelect(item.id!);
                    }}
                    aria-label={`${isSelected ? "Bỏ chọn" : "Chọn"} ${item.displayName}`}
                    className={cn(
                      "pointer-events-auto inline-flex size-6 items-center justify-center rounded-md border shadow-xs transition",
                      isSelected
                        ? "border-violet-600 bg-violet-600 text-white"
                        : "border-slate-300 bg-white/95 text-transparent hover:border-violet-500",
                    )}
                  >
                    <Check className="size-3.5 stroke-[2.75]" />
                  </button>
                )}

                <span
                  className={cn(
                    "inline-flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-bold leading-none text-white shadow-xs backdrop-blur-xs",
                    item.visibility === "public" ? "bg-violet-600/90" : "bg-slate-900/75",
                  )}
                >
                  {item.visibility === "public" ? <Globe className="size-3 shrink-0" /> : <Lock className="size-3 shrink-0" />}
                  <span>{item.visibility === "public" ? "Công khai" : "Riêng tư"}</span>
                </span>
              </div>

              {/* Top-right: Favorite Star (owner only) */}
              {item.isOwner && item.id && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={(e) => {
                    e.stopPropagation();
                    void onToggleFavorite(item);
                  }}
                  title={item.isFavorite ? "Bỏ yêu thích" : "Đánh dấu yêu thích"}
                  className={cn(
                    "absolute top-2 right-2 inline-flex size-6 items-center justify-center rounded-full bg-white/90 shadow-xs transition",
                    item.isFavorite
                      ? "text-amber-500 opacity-100"
                      : "text-slate-500 opacity-0 group-hover:opacity-100 hover:text-amber-500",
                  )}
                >
                  <Star className={cn("size-3.5", item.isFavorite && "fill-amber-400")} />
                </button>
              )}

              {/* Bottom-left: Format pill */}
              <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded bg-slate-950/70 px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-white backdrop-blur-2xs">
                {item.format}
              </span>
            </div>

            {/* Card Info & Actions */}
            <div className="flex flex-1 flex-col justify-between p-2.5">
              <div>
                {isEditing ? (
                  <div className="flex items-center gap-1">
                    <input
                      autoFocus
                      value={editingName}
                      disabled={isBusy}
                      maxLength={120}
                      onChange={(e) => setEditingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void commitInlineRename(item);
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          setEditingId(null);
                        }
                      }}
                      aria-label="Nhập tên mới cho ảnh"
                      className="h-7 min-w-0 flex-1 rounded-lg border border-violet-300 bg-white px-2 text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-violet-200"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void commitInlineRename(item)}
                      title="Lưu tên"
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white hover:bg-violet-700"
                    >
                      {isBusy ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      title="Hủy"
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onOpenPreview(item)}
                      title={item.displayName}
                      className="min-w-0 flex-1 truncate text-left text-xs font-bold text-slate-900 hover:text-violet-700"
                    >
                      {item.displayName}
                    </button>
                    {item.canRename && item.id && (
                      <button
                        type="button"
                        onClick={() => startInlineRename(item)}
                        title="Đổi tên ảnh"
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-violet-700"
                      >
                        <Pencil className="size-3" />
                      </button>
                    )}
                  </div>
                )}

                <p className="mt-0.5 truncate text-[11px] tabular-nums text-slate-500">
                  {formatFileSize(item.sizeBytes)} · {item.lastChangedLabel}
                </p>

                <div className="mt-1 flex items-center justify-between gap-1 text-[10px] text-slate-500">
                  <span className="flex min-w-0 items-center gap-1 truncate" title={`Đăng bởi ${item.ownerName}`}>
                    <User className="size-2.5 shrink-0 text-slate-400" />
                    <span className="truncate font-semibold text-slate-600">{item.ownerName}</span>
                  </span>
                  {folderName && (
                    <span className="max-w-22 shrink-0 truncate rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800" title={folderName}>
                      {folderName}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-2 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onOpenPreview(item)}
                  title="Xem trước & thông tin chi tiết"
                  className="inline-flex h-7.5 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50/60 hover:text-violet-700"
                >
                  <Eye className="size-3" /> Xem trước
                </button>

                {item.canChangeVisibility && item.id && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onToggleVisibility(item)}
                    title={
                      item.visibility === "public"
                        ? "Đang Công khai — bấm để chuyển sang Riêng tư"
                        : "Đang Riêng tư — bấm để chuyển sang Công khai"
                    }
                    className="group/vis inline-flex size-7.5 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:opacity-50"
                  >
                    {isBusy ? (
                      <Loader2 className="size-3 animate-spin" />
                    ) : item.visibility === "public" ? (
                      <span className="relative inline-flex size-3.5 items-center justify-center" aria-hidden>
                        <Globe className="size-3.5" />
                        <svg
                          viewBox="0 0 24 24"
                          className="pointer-events-none absolute inset-0 size-3.5 opacity-0 transition-opacity duration-150 group-hover/vis:opacity-100"
                          fill="none"
                        >
                          <line x1="3" y1="3" x2="21" y2="21" stroke="white" strokeWidth="4.2" strokeLinecap="round" />
                          <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                        </svg>
                      </span>
                    ) : (
                      <>
                        <Lock className="size-3.5 group-hover/vis:hidden" aria-hidden />
                        <LockOpen className="hidden size-3.5 group-hover/vis:block" aria-hidden />
                      </>
                    )}
                  </button>
                )}

                {item.canDelete && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRequestDelete(item)}
                    title="Xóa ảnh"
                    className="inline-flex size-7.5 items-center justify-center rounded-lg border border-rose-100 text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                  >
                    {isBusy ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3" />}
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
