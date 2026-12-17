"use client";

import { Check, Copy, Image as ImageIcon, Loader2, RefreshCw, Search, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";

import { deleteUploadedFile } from "@/app/account/actions";
import type { UserLibraryImageItem } from "@/app/api/account/images/route";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

async function fetchLibraryImages(): Promise<UserLibraryImageItem[]> {
  const response = await fetch("/api/account/images", { cache: "no-store" });
  const payload = (await response.json().catch(() => null)) as
    | { images?: UserLibraryImageItem[]; error?: string }
    | null;
  if (!response.ok) throw new Error(payload?.error ?? "Không thể tải kho ảnh.");
  return Array.isArray(payload?.images) ? payload.images : [];
}

/** Kho ảnh riêng của người dùng: tải ảnh dùng chung lên, xem lại và xóa không dùng tới. */
export default function ImageStorage() {
  const [images, setImages] = useState<UserLibraryImageItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingPath, setDeletingPath] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadImages = useCallback(async () => {
    try {
      setImages(await fetchLibraryImages());
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Không thể tải kho ảnh.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const nextImages = await fetchLibraryImages();
        if (cancelled) return;
        setImages(nextImages);
      } catch (loadError) {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : "Không thể tải kho ảnh.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi");
    if (!needle) return images;
    return images.filter((item) => item.fileName.toLocaleLowerCase("vi").includes(needle));
  }, [images, query]);

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setIsUploading(true);
    setNotice(null);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("file", file);
      formData.set("scope", "library");
      formData.set("slideId", "library");
      const response = await fetch("/api/upload-image", { method: "POST", body: formData });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Không thể tải ảnh lên.");
      setNotice("Đã thêm ảnh vào kho lưu trữ.");
      await loadImages();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Không thể tải ảnh lên.");
    } finally {
      setIsUploading(false);
    }
  }

  async function handleDelete(item: UserLibraryImageItem) {
    if (!window.confirm(`Xóa ảnh “${item.fileName}” khỏi kho lưu trữ?`)) return;
    setDeletingPath(item.objectPath);
    setNotice(null);
    setError(null);
    try {
      const result = await deleteUploadedFile(item.objectPath);
      if (result.status !== "deleted") {
        throw new Error(
          result.status === "error" ? result.message : "Không thể xóa ảnh này lúc này. Vui lòng thử lại.",
        );
      }
      setImages((current) => current.filter((image) => image.objectPath !== item.objectPath));
      setNotice("Đã xóa ảnh khỏi kho lưu trữ.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Không thể xóa ảnh.");
    } finally {
      setDeletingPath(null);
    }
  }

  async function handleCopy(item: UserLibraryImageItem) {
    try {
      await navigator.clipboard.writeText(item.publicUrl);
      setCopiedPath(item.objectPath);
      setNotice("Đã sao chép địa chỉ ảnh.");
    } catch {
      setError("Không thể sao chép địa chỉ ảnh. Vui lòng kiểm tra quyền truy cập clipboard.");
    }
  }

  return (
    <main className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mb-6">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-violet-700">Tài nguyên dùng chung</p>
        <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.035em] text-violet-950">Kho lưu trữ hình ảnh</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
          Tải ảnh lên một lần rồi chèn vào slide từ trình chỉnh sửa. Ảnh đã dùng trong bài hoặc section vẫn hiển thị ở đây.
        </p>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          className="hidden"
          onChange={(event) => void handleUpload(event)}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="ui-touch ui-interactive inline-flex h-11 items-center gap-2 rounded-xl bg-violet-700 px-4 text-sm font-bold text-white shadow-sm hover:bg-violet-800 disabled:opacity-60"
        >
          {isUploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {isUploading ? "Đang tải lên..." : "Tải ảnh lên"}
        </button>
        <label className="relative flex h-11 min-w-56 flex-1 items-center">
          <Search className="pointer-events-none absolute left-3 size-4 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên tệp..."
            className="h-full w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-violet-400"
          />
        </label>
        <button
          type="button"
          onClick={() => void loadImages()}
          disabled={isLoading}
          className="ui-touch ui-interactive inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 hover:border-violet-300 disabled:opacity-60"
        >
          <RefreshCw className={cn("size-4", isLoading && "animate-spin")} /> Làm mới
        </button>
      </div>

      {notice && <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">{notice}</p>}
      {error && <p className="mb-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-800">{error}</p>}

      {isLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="skeleton h-56 rounded-2xl border border-slate-200" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center">
          <ImageIcon className="mx-auto size-10 text-violet-300" />
          <p className="mt-3 font-bold text-slate-800">Kho ảnh còn trống</p>
          <p className="mt-1 text-sm text-slate-500">Tải ảnh lên để dùng lại ở nhiều slide khác nhau.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((item) => (
            <article key={item.objectPath} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
              <div className="relative aspect-video bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.publicUrl} alt={item.fileName} className="size-full object-cover" />
              </div>
              <div className="p-3">
                <p className="truncate text-sm font-bold text-slate-900" title={item.fileName}>{item.fileName}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatFileSize(item.sizeBytes)} · {item.lastChangedLabel}
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy(item)}
                    className="ui-touch inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:border-violet-300"
                  >
                    {copiedPath === item.objectPath ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copiedPath === item.objectPath ? "Đã copy" : "Copy URL"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    disabled={deletingPath === item.objectPath}
                    className="ui-touch inline-flex size-9 items-center justify-center rounded-lg border border-rose-100 text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                    title="Xóa ảnh"
                  >
                    {deletingPath === item.objectPath ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
