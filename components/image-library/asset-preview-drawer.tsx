"use client";

/* eslint-disable @next/next/no-img-element -- preview served through authenticated /api/images/[id] proxy. */
import {
  Check,
  Copy,
  Download,
  Folder,
  Globe,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Star,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

import type {
  UserLibraryFolderItem,
  UserLibraryImageItem,
} from "@/components/image-library/library-types";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

export function AssetPreviewDrawer({
  item,
  folders,
  foldersReady,
  isBusy,
  onClose,
  onRename,
  onMoveFolder,
  onToggleFavorite,
  onToggleVisibility,
  onRequestDelete,
}: {
  item: UserLibraryImageItem;
  folders: UserLibraryFolderItem[];
  foldersReady: boolean;
  isBusy: boolean;
  onClose: () => void;
  onRename: (item: UserLibraryImageItem, nextName: string) => Promise<void>;
  onMoveFolder: (item: UserLibraryImageItem, nextFolderId: string | null) => Promise<void>;
  onToggleFavorite: (item: UserLibraryImageItem) => Promise<void>;
  onToggleVisibility: (item: UserLibraryImageItem) => Promise<void>;
  onRequestDelete: (item: UserLibraryImageItem) => void;
}) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(item.displayName);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);

  const ownedFolders = folders.filter((f) => f.isOwner);
  const currentFolderName = item.folderId
    ? folders.find((f) => f.id === item.folderId)?.name ?? "Chưa phân loại"
    : "Chưa phân loại";

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isEditingName) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, isEditingName]);

  const resolvedWidth = item.width ?? naturalSize?.w ?? null;
  const resolvedHeight = item.height ?? naturalSize?.h ?? null;

  async function handleCopyPublicUrl() {
    if (item.visibility !== "public") return;
    try {
      const fullUrl = new URL(item.publicUrl, window.location.origin).toString();
      await navigator.clipboard.writeText(fullUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  async function saveName() {
    const trimmed = nameInput.trim();
    if (!trimmed || trimmed === item.displayName) {
      setIsEditingName(false);
      return;
    }
    await onRename(item, trimmed);
    setIsEditingName(false);
  }

  const downloadHref = item.id ? `/api/images/${encodeURIComponent(item.id)}?download=1` : item.publicUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết hình ảnh ${item.displayName}`}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-xs sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl lg:flex-row">
        {/* Left: High-res Image Viewport */}
        <div className="relative flex min-h-64 flex-1 items-center justify-center bg-slate-950 p-4 lg:min-h-[540px]">
          <img
            src={item.publicUrl}
            alt={item.displayName}
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth && img.naturalHeight) {
                setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
              }
            }}
            className="max-h-[52vh] max-w-full rounded-lg object-contain shadow-xl lg:max-h-[82vh]"
          />

          <span
            className={cn(
              "absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-white shadow-md backdrop-blur-xs",
              item.visibility === "public" ? "bg-violet-600/90" : "bg-slate-900/85",
            )}
          >
            {item.visibility === "public" ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
            {item.visibility === "public" ? "Công khai" : "Riêng tư"}
          </span>
        </div>

        {/* Right: Metadata & Permitted Actions */}
        <div className="flex w-full shrink-0 flex-col justify-between border-t border-slate-200 bg-white lg:w-88 lg:border-t-0 lg:border-l">
          <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
            {/* Header & Close */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                {isEditingName ? (
                  <div className="flex items-center gap-1">
                    <input
                      autoFocus
                      value={nameInput}
                      maxLength={120}
                      onChange={(e) => setNameInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void saveName();
                        } else if (e.key === "Escape") {
                          e.preventDefault();
                          setIsEditingName(false);
                        }
                      }}
                      className="h-8 min-w-0 flex-1 rounded-lg border border-violet-400 px-2.5 text-xs font-bold text-slate-900 outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void saveName()}
                      className="inline-flex size-8 items-center justify-center rounded-lg bg-violet-700 text-white"
                    >
                      <Check className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate text-sm font-extrabold text-slate-900" title={item.displayName}>
                      {item.displayName}
                    </h3>
                    {item.canRename && item.id && (
                      <button
                        type="button"
                        onClick={() => {
                          setNameInput(item.displayName);
                          setIsEditingName(true);
                        }}
                        title="Đổi tên hiển thị"
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-violet-700"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                    )}
                  </div>
                )}
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                  <User className="size-3" /> Đăng bởi <strong className="text-slate-700">{item.ownerName}</strong>
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng xem trước"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Technical Specs */}
            <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Định dạng</span>
                <span className="rounded bg-white px-2 py-0.5 font-extrabold text-slate-800 ring-1 ring-slate-200">
                  {item.format}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Dung lượng</span>
                <span className="font-bold tabular-nums text-slate-800">{formatFileSize(item.sizeBytes)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Kích thước điểm ảnh</span>
                <span className="font-bold tabular-nums text-slate-800">
                  {resolvedWidth && resolvedHeight ? `${resolvedWidth} × ${resolvedHeight} px` : "Đang đo..."}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Ngày tải lên / sửa</span>
                <span className="font-semibold tabular-nums text-slate-700">{item.lastChangedLabel}</span>
              </div>
            </div>

            {/* Folder Assignment */}
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 font-bold text-slate-700">
                <Folder className="size-3.5 text-amber-500" /> Thư mục lưu trữ
              </label>
              {item.canMove && item.id && foldersReady ? (
                <select
                  disabled={isBusy}
                  value={item.folderId ?? ""}
                  onChange={(e) => void onMoveFolder(item, e.target.value || null)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-800 outline-none focus:border-violet-400"
                >
                  <option value="">Chưa phân loại (Thư mục gốc)</option>
                  {ownedFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                  {currentFolderName}
                </p>
              )}
            </div>
          </div>

          {/* Action Footer */}
          <div className="space-y-2 border-t border-slate-200 bg-slate-50/70 p-4 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <a
                href={downloadHref}
                download={item.displayName}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-bold text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
              >
                <Download className="size-3.5" /> Tải xuống
              </a>

              {item.visibility === "public" ? (
                <button
                  type="button"
                  onClick={() => void handleCopyPublicUrl()}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-bold text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="size-3.5 text-emerald-600" /> Đã chép URL
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" /> Sao chép URL
                    </>
                  )}
                </button>
              ) : item.isOwner && item.id ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void onToggleFavorite(item)}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-bold text-slate-700 transition hover:border-amber-300 hover:text-amber-700"
                >
                  <Star className={cn("size-3.5", item.isFavorite && "fill-amber-400 text-amber-500")} />
                  {item.isFavorite ? "Đã yêu thích" : "Yêu thích"}
                </button>
              ) : (
                <span className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-3 font-semibold text-slate-500">
                  Ảnh riêng tư
                </span>
              )}
            </div>

            {item.canChangeVisibility && item.id && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onToggleVisibility(item)}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 font-bold text-violet-800 transition hover:bg-violet-100 disabled:opacity-50"
              >
                {isBusy ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : item.visibility === "public" ? (
                  <>
                    <Lock className="size-3.5" /> Chuyển sang Riêng tư
                  </>
                ) : (
                  <>
                    <LockOpen className="size-3.5" /> Chia sẻ Công khai
                  </>
                )}
              </button>
            )}

            {item.canDelete && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onRequestDelete(item)}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
              >
                <Trash2 className="size-3.5" /> Xóa hình ảnh này
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
