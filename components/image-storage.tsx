"use client";

import {
  Check,
  Eye,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";

import { deleteUploadedFile } from "@/app/account/actions";
import type { UserLibraryImageItem } from "@/app/api/account/images/route";
import { formatFileSize } from "@/lib/format";
import type { ImageVisibility } from "@/lib/library-images";
import { cn } from "@/lib/utils";

type LibraryImagesPayload = {
  images: UserLibraryImageItem[];
  canUploadPublic: boolean;
  metadataReady: boolean;
};

type VisibilityFilter = "all" | "private" | "public";

async function fetchLibraryImages(): Promise<LibraryImagesPayload> {
  const response = await fetch("/api/account/images", { cache: "no-store" });
  const payload = (await response.json().catch(() => null)) as
    | {
        images?: UserLibraryImageItem[];
        canUploadPublic?: boolean;
        metadataReady?: boolean;
        error?: string;
      }
    | null;
  if (!response.ok) throw new Error(payload?.error ?? "Không thể tải kho ảnh.");
  return {
    images: Array.isArray(payload?.images) ? payload.images : [],
    canUploadPublic: Boolean(payload?.canUploadPublic),
    metadataReady: payload?.metadataReady !== false,
  };
}

/**
 * Kho lưu trữ hình ảnh:
 * - Hỗ trợ đổi tên hiển thị (không đổi đường dẫn file nên không làm gãy slide cũ).
 * - Phân loại Riêng tư / Công khai (chỉ admin & quản trị viên mới có quyền tải hoặc chuyển ảnh sang Công khai).
 * - Ảnh Riêng tư đi qua `/api/images/[id]` có kiểm tra phiên đăng nhập và quyền sở hữu.
 */
export default function ImageStorage() {
  const [images, setImages] = useState<UserLibraryImageItem[]>([]);
  const [canUploadPublic, setCanUploadPublic] = useState(false);
  const [metadataReady, setMetadataReady] = useState(true);
  const [uploadVisibility, setUploadVisibility] = useState<ImageVisibility>("private");
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<UserLibraryImageItem | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadImages = useCallback(async () => {
    try {
      const data = await fetchLibraryImages();
      setImages(data.images);
      setCanUploadPublic(data.canUploadPublic);
      setMetadataReady(data.metadataReady);
      if (!data.canUploadPublic) {
        setUploadVisibility("private");
      }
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
        const data = await fetchLibraryImages();
        if (cancelled) return;
        setImages(data.images);
        setCanUploadPublic(data.canUploadPublic);
        setMetadataReady(data.metadataReady);
        if (!data.canUploadPublic) {
          setUploadVisibility("private");
        }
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

  const counts = useMemo(() => {
    let privateCount = 0;
    let publicCount = 0;
    for (const item of images) {
      if (item.visibility === "public") publicCount += 1;
      else privateCount += 1;
    }
    return { all: images.length, private: privateCount, public: publicCount };
  }, [images]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi");
    return images.filter((item) => {
      if (visibilityFilter !== "all" && item.visibility !== visibilityFilter) return false;
      if (!needle) return true;
      return [item.displayName, item.fileName, item.ownerName].join(" ").toLocaleLowerCase("vi").includes(needle);
    });
  }, [images, query, visibilityFilter]);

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
      formData.set("visibility", canUploadPublic ? uploadVisibility : "private");
      formData.set("displayName", file.name);
      const response = await fetch("/api/upload-image", { method: "POST", body: formData });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        if (response.status === 413) {
          throw new Error("Ảnh vượt quá giới hạn dung lượng của máy chủ. Vui lòng chọn ảnh nhẹ hơn.");
        }
        throw new Error(payload?.error ?? `Không thể tải ảnh lên (HTTP ${response.status}).`);
      }
      setNotice(
        canUploadPublic && uploadVisibility === "public"
          ? "Đã thêm ảnh công khai vào kho dùng chung."
          : "Đã thêm ảnh riêng tư vào kho lưu trữ.",
      );
      await loadImages();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Không thể tải ảnh lên.");
    } finally {
      setIsUploading(false);
    }
  }

  function startRename(item: UserLibraryImageItem) {
    if (!item.id || !item.canRename) return;
    setEditingId(item.id);
    setEditingName(item.displayName);
    setError(null);
    setNotice(null);
  }

  function cancelRename() {
    setEditingId(null);
    setEditingName("");
  }

  async function submitRename(item: UserLibraryImageItem) {
    if (!item.id || savingId) return;
    const trimmed = editingName.trim();
    if (!trimmed) {
      setError("Tên hình ảnh không được để trống.");
      return;
    }
    if (trimmed === item.displayName) {
      cancelRename();
      return;
    }

    setSavingId(item.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/images/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: trimmed }),
      });
      const payload = (await response.json().catch(() => null)) as {
        image?: { displayName?: string };
        error?: string;
      } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Không thể đổi tên ảnh.");
      const nextName = payload?.image?.displayName ?? trimmed;
      setImages((current) =>
        current.map((entry) => (entry.id === item.id ? { ...entry, displayName: nextName } : entry)),
      );
      setNotice("Đã cập nhật tên ảnh.");
      cancelRename();
    } catch (renameError) {
      setError(renameError instanceof Error ? renameError.message : "Không thể đổi tên ảnh.");
    } finally {
      setSavingId(null);
    }
  }

  async function handleToggleVisibility(item: UserLibraryImageItem) {
    if (!item.id || !item.canChangeVisibility || togglingId) return;
    const nextVisibility: ImageVisibility = item.visibility === "public" ? "private" : "public";
    setTogglingId(item.id);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/images/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: nextVisibility }),
      });
      const payload = (await response.json().catch(() => null)) as {
        image?: { visibility?: ImageVisibility };
        error?: string;
      } | null;
      if (!response.ok) throw new Error(payload?.error ?? "Không thể đổi chế độ hiển thị ảnh.");
      const updatedVis = payload?.image?.visibility ?? nextVisibility;
      setImages((current) =>
        current.map((entry) => (entry.id === item.id ? { ...entry, visibility: updatedVis } : entry)),
      );
      setNotice(
        updatedVis === "public"
          ? `Đã chuyển “${item.displayName}” sang Công khai.`
          : `Đã chuyển “${item.displayName}” sang Riêng tư.`,
      );
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Không thể đổi chế độ hiển thị ảnh.");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDelete(item: UserLibraryImageItem) {
    if (!item.canDelete) return;
    if (!window.confirm(`Xóa ảnh “${item.displayName}” khỏi kho lưu trữ?`)) return;
    const key = item.id ?? item.objectPath;
    setDeletingKey(key);
    setNotice(null);
    setError(null);
    try {
      if (item.id) {
        const response = await fetch(`/api/images/${item.id}`, { method: "DELETE" });
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        if (!response.ok) throw new Error(payload?.error ?? "Không thể xóa ảnh này lúc này.");
      } else {
        const result = await deleteUploadedFile(item.objectPath);
        if (result.status !== "deleted") {
          throw new Error(
            result.status === "error" ? result.message : "Không thể xóa ảnh này lúc này. Vui lòng thử lại.",
          );
        }
      }
      setImages((current) => current.filter((image) => (image.id ?? image.objectPath) !== key));
      setNotice("Đã xóa ảnh khỏi kho lưu trữ.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Không thể xóa ảnh.");
    } finally {
      setDeletingKey(null);
    }
  }

  useEffect(() => {
    if (!previewItem) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setPreviewItem(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewItem]);

  return (
    <main className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mb-6">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-violet-700">Tài nguyên dùng chung</p>
        <h1 className="mt-1.5 text-2xl font-extrabold tracking-[-0.035em] text-violet-950">Kho lưu trữ hình ảnh</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
          Tải ảnh lên một lần rồi chèn vào slide từ trình chỉnh sửa. Ảnh riêng tư chỉ mình bạn xem được; ảnh công khai do quản trị viên chia sẻ cho toàn bộ người dùng.
        </p>
      </div>

      {!metadataReady && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Bảng <code className="font-bold">public.library_images</code> chưa được khởi tạo trên Supabase. Vui lòng chạy đoạn SQL migration mới nhất trong{" "}
          <code className="font-bold">supabase/schema.sql</code> để kích hoạt đổi tên và phân quyền Riêng tư / Công khai.
        </div>
      )}

      {/* Thanh công cụ tải lên & tìm kiếm */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          className="hidden"
          onChange={(event) => void handleUpload(event)}
        />

        {canUploadPublic && metadataReady && (
          <div
            role="group"
            aria-label="Chế độ khi tải ảnh lên"
            className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white p-1"
          >
            <button
              type="button"
              onClick={() => setUploadVisibility("private")}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition",
                uploadVisibility === "private"
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100",
              )}
            >
              <Lock className="size-3.5" /> Riêng tư
            </button>
            <button
              type="button"
              onClick={() => setUploadVisibility("public")}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition",
                uploadVisibility === "public"
                  ? "bg-violet-700 text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100",
              )}
            >
              <Globe className="size-3.5" /> Công khai
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="ui-touch ui-interactive inline-flex h-11 items-center gap-2 rounded-xl bg-violet-700 px-4 text-sm font-bold text-white shadow-sm hover:bg-violet-800 disabled:opacity-60"
        >
          {isUploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {isUploading
            ? "Đang tải lên..."
            : canUploadPublic && uploadVisibility === "public"
              ? "Tải ảnh công khai"
              : "Tải ảnh lên"}
        </button>

        <label className="relative flex h-11 min-w-56 flex-1 items-center">
          <Search className="pointer-events-none absolute left-3 size-4 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo tên ảnh..."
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

      {/* Bộ lọc Riêng tư / Công khai */}
      <div className="mb-5 flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: "all", label: `Tất cả (${counts.all})` },
            { id: "private", label: `Riêng tư (${counts.private})` },
            { id: "public", label: `Công khai (${counts.public})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setVisibilityFilter(tab.id)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition",
              visibilityFilter === tab.id
                ? "border-violet-200 bg-violet-50 text-violet-700"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900",
            )}
          >
            {tab.id === "private" && <Lock className="size-3.5" />}
            {tab.id === "public" && <Globe className="size-3.5" />}
            {tab.label}
          </button>
        ))}
      </div>

      {notice && <p className="mb-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">{notice}</p>}
      {error && <p className="mb-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-800">{error}</p>}

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 10 }, (_, index) => (
            <div key={index} className="skeleton h-48 rounded-xl border border-slate-200" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-6 py-16 text-center">
          <ImageIcon className="mx-auto size-10 text-violet-300" />
          <p className="mt-3 font-bold text-slate-800">
            {images.length === 0 ? "Kho ảnh còn trống" : "Không có ảnh nào trong mục này"}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {images.length === 0
              ? "Tải ảnh lên để dùng lại ở nhiều slide khác nhau."
              : "Thử đổi bộ lọc hoặc từ khóa tìm kiếm khác."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filtered.map((item) => {
            const key = item.id ?? item.objectPath;
            const isEditing = Boolean(item.id && editingId === item.id);
            const isSaving = Boolean(item.id && savingId === item.id);
            const isToggling = Boolean(item.id && togglingId === item.id);

            return (
              <article key={key} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs transition hover:border-violet-300">
                <div className="relative aspect-video bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.publicUrl} alt={item.displayName} className="size-full object-cover" />
                  <span
                    className={cn(
                      "absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold shadow-xs backdrop-blur-xs",
                      item.visibility === "public"
                        ? "bg-violet-600/90 text-white"
                        : "bg-slate-900/75 text-white",
                    )}
                  >
                    {item.visibility === "public" ? <Globe className="size-2.5" /> : <Lock className="size-2.5" />}
                    {item.visibility === "public" ? "Công khai" : "Riêng tư"}
                  </span>
                </div>

                <div className="p-2.5">
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <input
                        autoFocus
                        value={editingName}
                        disabled={isSaving}
                        maxLength={120}
                        onChange={(event) => setEditingName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void submitRename(item);
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            cancelRename();
                          }
                        }}
                        aria-label="Nhập tên mới cho ảnh"
                        className="h-8 min-w-0 flex-1 rounded-lg border border-violet-300 bg-white px-2 text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-violet-200"
                      />
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void submitRename(item)}
                        title="Lưu tên mới"
                        className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-60"
                      >
                        {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={cancelRename}
                        title="Hủy đổi tên"
                        className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <p className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900" title={item.displayName}>
                        {item.displayName}
                      </p>
                      {item.canRename && item.id && (
                        <button
                          type="button"
                          onClick={() => startRename(item)}
                          title="Đổi tên ảnh"
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-violet-700"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatFileSize(item.sizeBytes)} · {item.lastChangedLabel}
                  </p>
                  <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-slate-500" title={`Đăng bởi ${item.ownerName}`}>
                    <User className="size-3 shrink-0 text-slate-400" aria-hidden />
                    <span className="truncate">
                      Đăng bởi: <span className="font-semibold text-slate-700">{item.ownerName}</span>
                    </span>
                  </p>

                  <div className="mt-2.5 flex gap-1">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      title="Xem trước ảnh kích thước lớn"
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50/50 hover:text-violet-700"
                    >
                      <Eye className="size-3.5" />
                      Xem trước
                    </button>

                    {item.canChangeVisibility && item.id && (
                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => void handleToggleVisibility(item)}
                        title={item.visibility === "public" ? "Đang Công khai — bấm để chuyển sang Riêng tư" : "Đang Riêng tư — bấm để chuyển sang Công khai"}
                        className="group/vis inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:opacity-60"
                      >
                        {isToggling ? (
                          <Loader2 className="size-3.5 animate-spin" />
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
                        onClick={() => void handleDelete(item)}
                        disabled={deletingKey === key}
                        className="inline-flex size-8 items-center justify-center rounded-lg border border-rose-100 text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                        title="Xóa ảnh"
                      >
                        {deletingKey === key ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem trước ${previewItem.displayName}`}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={(event) => {
            if (event.target === event.currentTarget) setPreviewItem(null);
          }}
        >
          <div className="relative flex max-h-[92vh] max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-3 text-white">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{previewItem.displayName}</p>
                <p className="mt-0.5 text-xs text-slate-300">
                  Đăng bởi {previewItem.ownerName} · {formatFileSize(previewItem.sizeBytes)} · {previewItem.lastChangedLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Đóng xem trước"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex flex-1 items-center justify-center bg-slate-950/60 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewItem.publicUrl}
                alt={previewItem.displayName}
                className="max-h-[78vh] max-w-[88vw] rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
