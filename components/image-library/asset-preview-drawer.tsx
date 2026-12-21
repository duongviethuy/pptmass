"use client";

/* eslint-disable @next/next/no-img-element -- preview served through authenticated /api/images/[id] proxy. */
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FolderInput,
  Globe,
  ImageOff,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Star,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { UserLibraryImageItem } from "@/components/image-library/library-types";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Panel xem chi tiết hình ảnh:
 * - Desktop: Side panel cố định cạnh phải, không che khuất hoàn toàn thư viện phía sau.
 * - Mobile: Fullscreen preview với nút đóng rõ ràng và thao tác dễ chạm.
 * - Hỗ trợ chuyển ảnh trước/sau (nút bấm & phím mũi tên), phím Escape để đóng, giữ nguyên vị trí cuộn của thư viện.
 */
export function AssetPreviewDrawer({
  item,
  hasPrev,
  hasNext,
  currentIndex,
  totalItems,
  isBusy,
  onClose,
  onPrev,
  onNext,
  onRename,
  onRequestMove,
  onToggleFavorite,
  onToggleVisibility,
  onRequestDelete,
}: {
  item: UserLibraryImageItem;
  hasPrev: boolean;
  hasNext: boolean;
  currentIndex: number;
  totalItems: number;
  isBusy: boolean;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onRename: (item: UserLibraryImageItem, nextName: string) => Promise<void>;
  onRequestMove: (item: UserLibraryImageItem) => void;
  onToggleFavorite: (item: UserLibraryImageItem) => Promise<void>;
  onToggleVisibility: (item: UserLibraryImageItem) => Promise<void>;
  onRequestDelete: (item: UserLibraryImageItem) => void;
}) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(item.displayName);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [imageStatus, setImageStatus] = useState<"loading" | "loaded" | "error">("loading");
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditingName) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft" && hasPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowRight" && hasNext) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, onPrev, onNext, hasPrev, hasNext, isEditingName]);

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
      className="fixed inset-0 z-[100] flex justify-end"
    >
      {/* Subtle backdrop — bấm ra ngoài để đóng mà không che khuất hoàn toàn nền trên desktop */}
      <div
        aria-hidden
        onClick={onClose}
        className="animate-modal-backdrop fixed inset-0 bg-slate-950/35 lg:bg-slate-950/20"
      />

      {/* Drawer Panel: Fullscreen trên mobile, Side panel bên phải trên desktop */}
      <div className="relative z-10 flex h-full w-full flex-col bg-white shadow-2xl lg:max-w-[460px] lg:border-l lg:border-slate-200">
        {/* Top Bar */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3">
          <div className="flex items-center gap-1.5">
            {totalItems > 1 && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={!hasPrev}
                  onClick={onPrev}
                  aria-label="Ảnh trước"
                  title="Ảnh trước (←)"
                  className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:opacity-35"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="min-w-12 text-center text-xs font-semibold tabular-nums text-slate-500">
                  {currentIndex + 1} / {totalItems}
                </span>
                <button
                  type="button"
                  disabled={!hasNext}
                  onClick={onNext}
                  aria-label="Ảnh tiếp theo"
                  title="Ảnh tiếp theo (→)"
                  className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:opacity-35"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            )}
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng xem trước"
            className="inline-flex size-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Scrollable Content: Large Image + Info */}
        <div className="flex-1 overflow-y-auto">
          {/* Visual Stage (object-contain trên nền trắng sạch) */}
          <div className="relative flex min-h-72 items-center justify-center border-b border-slate-200/80 bg-white p-4 sm:min-h-80">
            {imageStatus === "loading" && (
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="size-6 animate-spin text-violet-600" />
              </div>
            )}

            {imageStatus === "error" ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-slate-500">
                <ImageOff className="size-8 text-slate-400" />
                <p className="text-xs font-semibold">Không thể tải hình ảnh này</p>
              </div>
            ) : (
              <img
                src={item.publicUrl}
                alt={item.displayName}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth && img.naturalHeight) {
                    setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                  }
                  setImageStatus("loaded");
                }}
                onError={() => setImageStatus("error")}
                className={cn(
                  "max-h-[46vh] max-w-full rounded-lg object-contain transition-opacity duration-200",
                  imageStatus === "loaded" ? "opacity-100" : "opacity-0",
                )}
              />
            )}
          </div>

          {/* Details */}
          <div className="space-y-4 p-5 text-xs">
            {/* Title & Rename */}
            <div>
              {isEditingName ? (
                <div className="flex items-center gap-1.5">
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
                    aria-label="Đổi tên hình ảnh"
                    className="h-9 min-w-0 flex-1 rounded-xl border border-violet-400 px-3 text-sm font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-violet-100"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void saveName()}
                    aria-label="Lưu tên mới"
                    className="inline-flex size-9 items-center justify-center rounded-xl bg-violet-700 text-white hover:bg-violet-800"
                  >
                    <Check className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingName(false)}
                    aria-label="Hủy đổi tên"
                    className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <h3 className="break-words text-base font-bold text-slate-900">{item.displayName}</h3>
                  {item.canRename && item.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setNameInput(item.displayName);
                        setIsEditingName(true);
                      }}
                      title="Đổi tên"
                      aria-label="Đổi tên hình ảnh"
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-violet-700"
                    >
                      <Pencil className="size-4" />
                    </button>
                  )}
                </div>
              )}

              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    item.visibility === "public"
                      ? "bg-violet-100 text-violet-800"
                      : "bg-slate-100 text-slate-700",
                  )}
                >
                  {item.visibility === "public" ? <Globe className="size-3" /> : <Lock className="size-3" />}
                  {item.visibility === "public" ? "Công khai" : "Riêng tư"}
                </span>

                {!item.isOwner && (
                  <span className="inline-flex items-center gap-1">
                    <User className="size-3" /> {item.ownerName}
                  </span>
                )}
              </div>
            </div>

            {/* Technical Metadata */}
            <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Định dạng</dt>
                <dd className="font-semibold text-slate-900">{item.format}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Dung lượng</dt>
                <dd className="font-semibold tabular-nums text-slate-900">{formatFileSize(item.sizeBytes)}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Kích thước</dt>
                <dd className="font-semibold tabular-nums text-slate-900">
                  {resolvedWidth && resolvedHeight ? `${resolvedWidth} × ${resolvedHeight} px` : "Đang đo..."}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Cập nhật</dt>
                <dd className="font-semibold tabular-nums text-slate-800">{item.lastChangedLabel}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Action Footer */}
        <div className="shrink-0 space-y-2 border-t border-slate-200/80 bg-slate-50/70 p-4 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <a
              href={downloadHref}
              download={item.displayName}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-violet-700 px-3 font-semibold text-white transition hover:bg-violet-800"
            >
              <Download className="size-4" /> Tải xuống
            </a>

            {item.visibility === "public" ? (
              <button
                type="button"
                onClick={() => void handleCopyPublicUrl()}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                {copiedUrl ? (
                  <>
                    <Check className="size-4 text-emerald-600" /> Đã chép liên kết
                  </>
                ) : (
                  <>
                    <Copy className="size-4" /> Sao chép liên kết
                  </>
                )}
              </button>
            ) : item.isOwner && item.id ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onToggleFavorite(item)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <Star className={cn("size-4", item.isFavorite && "fill-amber-400 text-amber-500")} />
                {item.isFavorite ? "Bỏ yêu thích" : "Yêu thích"}
              </button>
            ) : (
              <span className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-3 font-medium text-slate-500">
                Chỉ xem
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {item.isOwner && item.id && item.visibility === "public" && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onToggleFavorite(item)}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <Star className={cn("size-3.5", item.isFavorite && "fill-amber-400 text-amber-500")} />
                {item.isFavorite ? "Bỏ yêu thích" : "Yêu thích"}
              </button>
            )}

            {item.canMove && item.id && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onRequestMove(item)}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <FolderInput className="size-3.5" /> Di chuyển
              </button>
            )}

            {item.canChangeVisibility && item.id && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onToggleVisibility(item)}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 font-semibold text-violet-800 transition hover:bg-violet-100 disabled:opacity-50"
              >
                {isBusy ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : item.visibility === "public" ? (
                  <>
                    <Lock className="size-3.5" /> Riêng tư
                  </>
                ) : (
                  <>
                    <LockOpen className="size-3.5" /> Công khai
                  </>
                )}
              </button>
            )}

            {item.canDelete && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onRequestDelete(item)}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
              >
                <Trash2 className="size-3.5" /> Xóa
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
