"use client";

/* eslint-disable @next/next/no-img-element -- images served through authenticated /api/images/[id] proxy. */
import {
  Check,
  Download,
  Eye,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  ImageOff,
  Loader2,
  Lock,
  LockOpen,
  MoreHorizontal,
  Pencil,
  SearchX,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";

import {
  DRIVE_DRAG_MIME,
  type DriveDragPayload,
  type LibraryLayoutMode,
  type UserLibraryFolderItem,
  type UserLibraryImageItem,
} from "@/components/image-library/library-types";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

export type EmptyStateKind = "empty-library" | "empty-folder" | "no-results";

function AssetThumbnail({
  src,
  alt,
  compact = false,
}: {
  src: string;
  alt: string;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-1 bg-slate-100 text-slate-400">
        <ImageOff className={compact ? "size-4" : "size-6"} />
        {!compact && <span className="text-[11px] font-medium">Không tải được ảnh</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn(
        "size-full transition duration-300",
        compact ? "object-cover" : "object-contain p-1 group-hover:scale-[1.02]",
      )}
    />
  );
}

/**
 * Lưới và danh sách hình ảnh theo định hướng Visual-first:
 * - Hình ảnh hiển thị trọn vẹn (object-contain) trên nền trung tính phù hợp cả ảnh PNG trong suốt, có fallback khi lỗi.
 * - Chọn ảnh tự nhiên qua checkbox (hover/focus trên desktop, luôn sẵn sàng trên mobile) — click ảnh luôn mở xem trước.
 * - Thao tác gom gọn trong menu `...` (xem trước, đổi tên, yêu thích, di chuyển, đổi quyền, tải xuống, xóa).
 * - 3 trạng thái trống riêng biệt: thư viện mới, thư mục trống, không tìm thấy kết quả.
 */
export function AssetGrid({
  items,
  isLoading,
  layoutMode,
  selectedIds,
  emptyStateKind,
  currentFolder,
  canCreateFolderHere,
  onToggleSelect,
  onOpenPreview,
  onRename,
  onRequestMove,
  onToggleFavorite,
  onToggleVisibility,
  onRequestDelete,
  onOpenUpload,
  onOpenCreateFolder,
  onClearFilters,
  busyMap,
}: {
  items: UserLibraryImageItem[];
  isLoading: boolean;
  layoutMode: LibraryLayoutMode;
  selectedIds: Set<string>;
  emptyStateKind: EmptyStateKind;
  currentFolder: UserLibraryFolderItem | null;
  canCreateFolderHere: boolean;
  onToggleSelect: (id: string) => void;
  onOpenPreview: (item: UserLibraryImageItem) => void;
  onRename: (item: UserLibraryImageItem, nextName: string) => Promise<void>;
  onRequestMove: (item: UserLibraryImageItem) => void;
  onToggleFavorite: (item: UserLibraryImageItem) => Promise<void>;
  onToggleVisibility: (item: UserLibraryImageItem) => Promise<void>;
  onRequestDelete: (item: UserLibraryImageItem) => void;
  onOpenUpload: () => void;
  onOpenCreateFolder: () => void;
  onClearFilters: () => void;
  busyMap: Record<string, boolean>;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const hasAnySelection = selectedIds.size > 0;

  useEffect(() => {
    if (!openMenuKey) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenuKey(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuKey(null);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenuKey]);

  function handleImageDragStart(e: DragEvent, item: UserLibraryImageItem) {
    if (!item.isOwner || !item.id) return;
    const ids = selectedIds.has(item.id) ? Array.from(selectedIds) : [item.id];
    const payload: DriveDragPayload = { kind: "images", ids };
    e.dataTransfer.setData(DRIVE_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
    setDraggingId(item.id);
    setOpenMenuKey(null);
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

  function renderActionMenu(item: UserLibraryImageItem, key: string, isBusy: boolean, alwaysVisible = false) {
    const isOpen = openMenuKey === key;
    const downloadHref = item.id ? `/api/images/${encodeURIComponent(item.id)}?download=1` : item.publicUrl;

    return (
      <div
        ref={isOpen ? menuRef : undefined}
        className="relative shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={isBusy}
          onClick={() => setOpenMenuKey((cur) => (cur === key ? null : key))}
          aria-label={`Tùy chọn cho ${item.displayName}`}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-lg transition disabled:opacity-50",
            alwaysVisible
              ? "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              : cn(
                "bg-white/95 text-slate-700 shadow-xs ring-1 ring-slate-200/80 hover:bg-white hover:text-slate-950",
                isOpen
                  ? "opacity-100"
                  : "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
              ),
          )}
        >
          {isBusy ? <Loader2 className="size-4 animate-spin" /> : <MoreHorizontal className="size-4" />}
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
                setOpenMenuKey(null);
                onOpenPreview(item);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
            >
              <Eye className="size-3.5 text-slate-400" /> Xem chi tiết
            </button>

            {item.canRename && item.id && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenuKey(null);
                  startInlineRename(item);
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="size-3.5 text-slate-400" /> Đổi tên
              </button>
            )}

            {item.isOwner && item.id && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenuKey(null);
                  void onToggleFavorite(item);
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
              >
                <Star className={cn("size-3.5", item.isFavorite ? "fill-amber-400 text-amber-500" : "text-slate-400")} />
                {item.isFavorite ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
              </button>
            )}

            {item.canMove && item.id && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenuKey(null);
                  onRequestMove(item);
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
              >
                <FolderInput className="size-3.5 text-slate-400" /> Di chuyển vào thư mục
              </button>
            )}

            {item.canChangeVisibility && item.id && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenuKey(null);
                  void onToggleVisibility(item);
                }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
              >
                {item.visibility === "public" ? (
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

            <a
              role="menuitem"
              href={downloadHref}
              download={item.displayName}
              onClick={() => setOpenMenuKey(null)}
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="size-3.5 text-slate-400" /> Tải xuống
            </a>

            {item.canDelete && (
              <>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenuKey(null);
                    onRequestDelete(item);
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left font-medium text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="size-3.5" /> Xóa ảnh
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  if (isLoading) {
    return (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }, (_, idx) => (
          <div key={idx} className="skeleton skeleton-static aspect-[4/3.6] rounded-2xl border border-slate-200/70" />
          ))}
        </div>
        );
  }

        if (items.length === 0) {
    if (emptyStateKind === "no-results") {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300/90 bg-white/80 px-6 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <SearchX className="size-6" />
          </span>
          <h3 className="mt-3.5 text-base font-bold text-slate-900">Không tìm thấy hình ảnh phù hợp</h3>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
            Thử tìm bằng từ khóa ngắn hơn hoặc bỏ bớt các bộ lọc đang áp dụng.
          </p>
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <X className="size-3.5" /> Xóa bộ lọc
          </button>
        </div>
        );
    }

        if (emptyStateKind === "empty-folder" && currentFolder) {
      return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300/90 bg-white/80 px-6 py-14 text-center">
          <span
            className={cn(
              "flex size-12 items-center justify-center rounded-2xl",
              currentFolder.visibility === "public"
                ? "bg-violet-100 text-violet-700"
                : "bg-amber-50 text-amber-600",
            )}
          >
            <FolderOpen className="size-6" />
          </span>
          <h3 className="mt-3.5 text-base font-bold text-slate-900">Thư mục &ldquo;{currentFolder.name}&rdquo; chưa có ảnh</h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            {currentFolder.visibility === "public"
              ? "Thư mục này đang ở chế độ Công khai — mọi ảnh tải vào đây sẽ tự động chia sẻ cho mọi người dùng."
              : "Thư mục này đang ở chế độ Riêng tư — chỉ mình bạn nhìn thấy các ảnh bên trong."}
          </p>
          {currentFolder.isOwner && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenUpload}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white transition hover:bg-violet-800"
              >
                <Upload className="size-3.5" /> Tải ảnh vào thư mục này
              </button>
              {canCreateFolderHere && (
                <button
                  type="button"
                  onClick={onOpenCreateFolder}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <FolderPlus className="size-3.5 text-amber-500" /> Tạo thư mục con
                </button>
              )}
            </div>
          )}
        </div>
        );
    }

        // empty-library (Onboarding cho người mới)
        return (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300/90 bg-white px-6 py-14 text-center">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-700">
                <ImageIcon className="size-7" />
              </span>
              <h3 className="mt-4 text-base font-bold text-slate-900">Bắt đầu xây dựng thư viện hình ảnh</h3>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                Lưu sẵn ảnh bìa lễ, tranh phụng vụ hoặc ảnh nền để tìm và chèn nhanh khi soạn bài trình chiếu.
              </p>

        <div className="mt-5 grid w-full max-w-lg grid-cols-1 gap-2 text-left sm:grid-cols-3">
          {[
            { step: "1", text: "Tải ảnh từ máy tính" },
            { step: "2", text: "Sắp xếp vào thư mục" },
            { step: "3", text: "Dùng lại khi tạo slide" },
          ].map((item) => (
            <div
              key={item.step}
              className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
            >
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-violet-100 text-[11px] font-bold text-violet-700">
                {item.step}
              </span>
              <span>{item.text}</span>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-700 px-5 text-xs font-bold text-white shadow-xs transition hover:bg-violet-800"
          >
            <Upload className="size-4" /> Tải ảnh đầu tiên
          </button>
          {canCreateFolderHere && (
            <button
              type="button"
              onClick={onOpenCreateFolder}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <FolderPlus className="size-4 text-amber-500" /> Tạo thư mục
            </button>
          )}
        </div>
      </div>
              );
  }

              if (layoutMode === "list") {
    return (
                        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                          {items.map((item) => {
                            const key = item.id ?? item.objectPath;
                            const isSelected = Boolean(item.id && selectedIds.has(item.id));
                            const isBusy = Boolean(busyMap[key]);
                            const isEditing = Boolean(item.id && editingId === item.id);

                                return (
                                  <div
                                    key={key}
                                    draggable={Boolean(item.isOwner && item.id && !isEditing)}
                                    onDragStart={(e) => handleImageDragStart(e, item)}
                                    onDragEnd={handleImageDragEnd}
                                    className={cn(
                                      "group relative flex items-center gap-3 px-3 py-2.5 transition first:rounded-t-2xl last:rounded-b-2xl",
                                      openMenuKey === key && "z-30",
                                      isSelected ? "bg-violet-50/70" : "hover:bg-slate-50/80",
                                      draggingId === item.id && "opacity-45",
                                    )}
                                  >
                                    {/* Selection Checkbox */}
                                    <div className="flex w-6 shrink-0 items-center justify-center">
                                      {item.isOwner && item.id ? (
                                        <button
                                          type="button"
                                          role="checkbox"
                                          aria-checked={isSelected}
                                          aria-label={`Chọn ${item.displayName}`}
                                          onClick={() => onToggleSelect(item.id!)}
                                          className={cn(
                                            "inline-flex size-5 items-center justify-center rounded-md border transition",
                                            isSelected
                                              ? "border-violet-600 bg-violet-600 text-white"
                                              : "border-slate-300 bg-white text-transparent hover:border-violet-500",
                                          )}
                                        >
                                            <Check className="size-3.5 stroke-[2.75]" />
                                        </button>
                                      ) : null}
                                    </div>

                                    {/* Thumbnail + Info */}
                                    <div className="flex min-w-0 flex-1 items-center gap-3">
                                      <button
                                        type="button"
                                        onClick={() => onOpenPreview(item)}
                                        className="h-11 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200/80 bg-white"
                                      >
                                        <AssetThumbnail src={item.publicUrl} alt={item.displayName} compact />
                                      </button>

                                      <div className="min-w-0 flex-1">
                                        {isEditing ? (
                    <div className="flex max-w-xs items-center gap-1">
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
                        className="h-8 min-w-0 flex-1 rounded-lg border border-violet-400 bg-white px-2.5 text-xs font-semibold text-slate-900 outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void commitInlineRename(item)}
                        aria-label="Lưu tên"
                        className="inline-flex size-8 items-center justify-center rounded-lg bg-violet-700 text-white"
                      >
                        <Check className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Hủy đổi tên"
                        className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenPreview(item)}
                      className="block max-w-full truncate text-left text-sm font-semibold text-slate-900 hover:text-violet-700"
                    >
                      {item.displayName}
                    </button>
                  )}

                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                    <span className="tabular-nums">{formatFileSize(item.sizeBytes)}</span>
                    <span className="hidden sm:inline">· {item.format}</span>
                    {!item.isOwner && <span className="truncate">· {item.ownerName}</span>}
                    {item.visibility === "public" && (
                      <span
                        title="Công khai"
                        aria-label="Công khai"
                        className="inline-flex items-center text-violet-700"
                      >
                        <Globe className="size-3.5" />
                      </span>
                    )}
                    </div>
                </div>
              </div>

              {/* Date (Desktop only) */}
              <span className="hidden shrink-0 text-xs tabular-nums text-slate-400 md:block">
                {item.lastChangedLabel}
              </span>

              {/* Favorite + Action Menu */}
              <div className="flex shrink-0 items-center gap-1">
                {item.isOwner && item.id && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onToggleFavorite(item)}
                    title={item.isFavorite ? "Bỏ yêu thích" : "Yêu thích"}
                    aria-label={item.isFavorite ? "Bỏ yêu thích" : "Yêu thích"}
                    className="inline-flex size-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-amber-50 hover:text-amber-500"
                  >
                    <Star className={cn("size-4", item.isFavorite && "fill-amber-400 text-amber-500")} />
                  </button>
                )}
                {renderActionMenu(item, key, isBusy, true)}
              </div>
            </div>
            );
        })}
        </div>
        );
  }

        // Visual-first Grid View
        return (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {items.map((item) => {
              const key = item.id ?? item.objectPath;
              const isSelected = Boolean(item.id && selectedIds.has(item.id));
              const isEditing = Boolean(item.id && editingId === item.id);
              const isBusy = Boolean(busyMap[key]);
              const isMenuOpen = openMenuKey === key;

              return (
                <article
                  key={key}
                  draggable={Boolean(item.isOwner && item.id && !isEditing)}
                  onDragStart={(e) => handleImageDragStart(e, item)}
                  onDragEnd={handleImageDragEnd}
                  className={cn(
                    "group relative flex flex-col rounded-2xl border bg-white transition",
                    isMenuOpen && "z-30",
                    isSelected
                      ? "border-violet-500 ring-2 ring-violet-500/20"
                      : "border-slate-200/80 hover:border-slate-300 hover:shadow-sm",
                    draggingId === item.id && "opacity-45",
                  )}
                >
                  {/* Visual Thumbnail Frame (locked 4:3 ratio, clean white background; button is absolute inset-0 so tall images never stretch the card and dropdown menu is never clipped) */}
                  <div className="relative aspect-[4/3] w-full shrink-0 rounded-t-2xl border-b border-slate-100 bg-white">
                    <button
                      type="button"
                      onClick={() => onOpenPreview(item)}
                      className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-t-2xl bg-white focus:outline-none"
                      aria-label={`Xem chi tiết ${item.displayName}`}
                    >
                      <AssetThumbnail src={item.publicUrl} alt={item.displayName} />
                    </button>

                    {/* Top-left: Natural Selection Checkbox */}
                    {item.isOwner && item.id && (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isSelected}
                        aria-label={`${isSelected ? "Bỏ chọn" : "Chọn"} ${item.displayName}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSelect(item.id!);
                        }}
                        className={cn(
                          "absolute top-2 left-2 inline-flex size-7 items-center justify-center rounded-lg border shadow-xs transition",
                          isSelected
                            ? "border-violet-600 bg-violet-600 text-white opacity-100"
                            : cn(
                                "border-slate-300/90 bg-white/95 text-transparent hover:border-violet-500",
                                hasAnySelection
                                  ? "opacity-100"
                                  : "opacity-85 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
                              ),
                        )}
                      >
                        <Check className="size-4 stroke-[2.75]" />
                      </button>
                    )}

                    {/* Top-right: Favorite + Overflow Menu */}
                    <div className="absolute top-2 right-2 flex items-center gap-1">
                      {item.isOwner && item.id && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void onToggleFavorite(item);
                          }}
                          title={item.isFavorite ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
                          aria-label={item.isFavorite ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
                          className={cn(
                            "inline-flex size-8 items-center justify-center rounded-lg bg-white/95 shadow-xs ring-1 ring-slate-200/80 transition",
                            item.isFavorite
                              ? "text-amber-500 opacity-100"
                              : "text-slate-500 opacity-0 hover:text-amber-500 group-hover:opacity-100 focus-visible:opacity-100",
                          )}
                        >
                          <Star className={cn("size-4", item.isFavorite && "fill-amber-400")} />
                        </button>
                      )}

                      {renderActionMenu(item, key, isBusy)}
                    </div>
                  </div>

                  {/* Minimal Card Footer */}
                  <div className="px-3 py-2.5">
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
                          className="h-7.5 min-w-0 flex-1 rounded-lg border border-violet-400 bg-white px-2 text-xs font-semibold text-slate-900 outline-none"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void commitInlineRename(item)}
                          aria-label="Lưu tên"
                          className="inline-flex size-7.5 shrink-0 items-center justify-center rounded-lg bg-violet-700 text-white"
                        >
                          {isBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Hủy"
                          className="inline-flex size-7.5 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenPreview(item)}
                        title={item.displayName}
                        className="block w-full truncate text-left text-[13px] font-semibold text-slate-900 hover:text-violet-700"
                      >
                        {item.displayName}
                      </button>
                    )}

                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate tabular-nums">
                        {formatFileSize(item.sizeBytes)}
                        {!item.isOwner ? ` · ${item.ownerName}` : ""}
                      </span>
                      {item.visibility === "public" && (
                        <span
                          title="Công khai"
                          aria-label="Công khai"
                          className="inline-flex shrink-0 items-center text-violet-700"
                        >
                          <Globe className="size-3.5" />
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        );
}
