"use client";

import { Check, FolderOpen, Globe, Image as ImageIcon, Loader2, Lock, RefreshCw, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import type { UserLibraryImageItem } from "@/app/api/account/images/route";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ImageLibraryModal({
  currentImageUrl,
  onSelect,
  onClose,
}: {
  currentImageUrl?: string;
  onSelect: (imageUrl: string) => void;
  onClose: () => void;
}) {
  const [images, setImages] = useState<UserLibraryImageItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState<"all" | "private" | "public">("all");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function loadImages() {
      try {
        const response = await fetch("/api/account/images", { cache: "no-store" });
        const payload = (await response.json().catch(() => null)) as {
          images?: UserLibraryImageItem[];
          error?: string;
        } | null;
        if (cancelled) return;
        if (!response.ok) {
          setError(payload?.error || "Không thể tải thư viện ảnh của bạn.");
          setImages([]);
          return;
        }
        setError(null);
        setImages(Array.isArray(payload?.images) ? payload.images : []);
      } catch {
        if (cancelled) return;
        setError("Lỗi kết nối khi tải thư viện ảnh.");
        setImages([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void loadImages();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  function handleReload() {
    setIsLoading(true);
    setError(null);
    setReloadTick((t) => t + 1);
  }

  const filtered = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase("vi-VN");
    return images.filter((item) => {
      if (visibilityFilter !== "all" && item.visibility !== visibilityFilter) return false;
      if (!keyword) return true;
      return [item.displayName, item.fileName, item.ownerName, item.lastChangedLabel]
        .join(" ")
        .toLocaleLowerCase("vi-VN")
        .includes(keyword);
    });
  }, [images, query, visibilityFilter]);

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chọn ảnh từ thư viện đã tải lên"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-panel flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <ImageIcon className="size-5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Thư viện ảnh của bạn {!isLoading && `(${images.length})`}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Chọn nhanh ảnh bạn đã tải lên trước đó mà không cần tìm lại trong máy tính.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isLoading}
              onClick={handleReload}
              title="Tải lại danh sách ảnh"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={cn("size-3.5", isLoading && "animate-spin")} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="space-y-2.5 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
          <div className="relative">
            <Search className="absolute top-2.5 left-3 size-3.5 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm theo tên ảnh..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "Tất cả" },
                { id: "private", label: "Riêng tư" },
                { id: "public", label: "Công khai" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setVisibilityFilter(tab.id)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition",
                  visibilityFilter === tab.id
                    ? "border-violet-200 bg-violet-50 text-violet-700"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                )}
              >
                {tab.id === "private" && <Lock className="size-3" />}
                {tab.id === "public" && <Globe className="size-3" />}
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-14 text-slate-400">
              <Loader2 className="size-7 animate-spin text-violet-600" />
              <p className="mt-2.5 text-xs font-semibold">Đang tải thư viện ảnh...</p>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-6 text-center text-xs font-semibold text-rose-700">
              {error}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
              <span className="flex size-11 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                <FolderOpen className="size-5" />
              </span>
              <p className="mt-3 text-sm font-bold text-slate-700">
                {images.length === 0 ? "Chưa có hình ảnh nào trong thư viện" : "Không tìm thấy ảnh phù hợp"}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                {images.length === 0
                  ? "Ảnh bạn thêm và lưu trong bài trình chiếu sẽ tự động lưu tại đây để dùng lại cho các buổi lễ sau."
                  : "Thử nhập từ khóa tìm kiếm khác."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filtered.map((item) => {
                const isSelected = currentImageUrl === item.publicUrl;
                return (
                  <button
                    key={item.objectPath}
                    type="button"
                    onClick={() => {
                      onSelect(item.publicUrl);
                      onClose();
                    }}
                    className={cn(
                      "group flex flex-col overflow-hidden rounded-xl border text-left transition",
                      isSelected
                        ? "border-violet-600 bg-violet-50/60 ring-2 ring-violet-500/25"
                        : "border-slate-200 bg-white hover:border-violet-400 hover:shadow-sm",
                    )}
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.publicUrl}
                        alt={item.displayName}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
                      />
                      <span
                        className={cn(
                          "absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-xs",
                          item.visibility === "public" ? "bg-violet-600/90" : "bg-slate-900/75",
                        )}
                      >
                        {item.visibility === "public" ? <Globe className="size-2.5" /> : <Lock className="size-2.5" />}
                        {item.visibility === "public" ? "Công khai" : "Riêng tư"}
                      </span>
                      {isSelected && (
                        <span className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-violet-600 text-white shadow-sm">
                          <Check className="size-3.5" />
                        </span>
                      )}
                      {item.sizeBytes > 0 && (
                        <span className="absolute bottom-1.5 left-1.5 rounded bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                          {formatFileSize(item.sizeBytes, { emptyWhenZero: true })}
                        </span>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="truncate text-[11px] font-bold text-slate-800" title={item.displayName}>
                        {item.displayName}
                      </p>
                      {item.lastChangedLabel && (
                        <p className="mt-0.5 truncate text-[10px] text-slate-400">
                          {item.ownerName} · {item.lastChangedLabel}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
