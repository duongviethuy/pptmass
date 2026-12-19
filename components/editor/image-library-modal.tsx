"use client";

/* eslint-disable @next/next/no-img-element -- thumbnails served through authenticated /api/images/[id] proxy. */
import {
  Check,
  Folder,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Star,
  Upload,
  User,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import type {
  UserLibraryFolderItem,
  UserLibraryImageItem,
} from "@/app/api/account/images/route";
import { UploadDropzoneDialog } from "@/components/image-library/upload-dropzone-dialog";
import { CustomSelect } from "@/components/ui/custom-select";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

type PickerCollectionTab = "all" | "mine" | "public" | "favorites";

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
  const [folders, setFolders] = useState<UserLibraryFolderItem[]>([]);
  const [canUploadPublic, setCanUploadPublic] = useState(false);
  const [metadataReady, setMetadataReady] = useState(true);
  const [foldersReady, setFoldersReady] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [collectionTab, setCollectionTab] = useState<PickerCollectionTab>("all");
  const [selectedFolderId, setSelectedFolderId] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "name_asc" | "size_desc">("newest");
  const [uploadOpen, setUploadOpen] = useState(false);

  const loadLibrary = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/account/images", { cache: "no-store" });
      const payload = (await response.json().catch(() => null)) as {
        images?: UserLibraryImageItem[];
        folders?: UserLibraryFolderItem[];
        canUploadPublic?: boolean;
        metadataReady?: boolean;
        foldersReady?: boolean;
        error?: string;
      } | null;

      if (!response.ok) {
        setError(payload?.error || "Không thể tải thư viện ảnh.");
        setImages([]);
        return;
      }

      setError(null);
      setImages(Array.isArray(payload?.images) ? payload.images : []);
      setFolders(Array.isArray(payload?.folders) ? payload.folders : []);
      setCanUploadPublic(Boolean(payload?.canUploadPublic));
      setMetadataReady(payload?.metadataReady !== false);
      setFoldersReady(payload?.foldersReady !== false);
    } catch {
      setError("Lỗi kết nối khi tải thư viện ảnh.");
      setImages([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/account/images", { cache: "no-store" });
        const payload = (await response.json().catch(() => null)) as {
          images?: UserLibraryImageItem[];
          folders?: UserLibraryFolderItem[];
          canUploadPublic?: boolean;
          metadataReady?: boolean;
          foldersReady?: boolean;
          error?: string;
        } | null;

        if (cancelled) return;
        if (!response.ok) {
          setError(payload?.error || "Không thể tải thư viện ảnh.");
          setImages([]);
          return;
        }

        setError(null);
        setImages(Array.isArray(payload?.images) ? payload.images : []);
        setFolders(Array.isArray(payload?.folders) ? payload.folders : []);
        setCanUploadPublic(Boolean(payload?.canUploadPublic));
        setMetadataReady(payload?.metadataReady !== false);
        setFoldersReady(payload?.foldersReady !== false);
      } catch {
        if (cancelled) return;
        setError("Lỗi kết nối khi tải thư viện ảnh.");
        setImages([]);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !uploadOpen) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, uploadOpen]);

  const foldersById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase("vi");
    const list = images.filter((item) => {
      if (collectionTab === "mine" && !item.isOwner) return false;
      if (collectionTab === "public" && item.visibility !== "public") return false;
      if (collectionTab === "favorites" && !(item.isOwner && item.isFavorite)) return false;

      if (selectedFolderId === "__root__") {
        if (item.folderId && foldersById.has(item.folderId)) return false;
      } else if (selectedFolderId !== "all") {
        if (item.folderId !== selectedFolderId) return false;
      }

      if (!keyword) return true;
      const folderName = item.folderId ? foldersById.get(item.folderId)?.name ?? "" : "";
      return [item.displayName, item.fileName, item.ownerName, folderName]
        .join(" ")
        .toLocaleLowerCase("vi")
        .includes(keyword);
    });

    list.sort((a, b) => {
      if (sortBy === "name_asc") return a.displayName.localeCompare(b.displayName, "vi");
      if (sortBy === "size_desc") return b.sizeBytes - a.sizeBytes;
      return (b.createdAt || b.lastChanged).localeCompare(a.createdAt || a.lastChanged);
    });

    return list;
  }, [images, collectionTab, selectedFolderId, query, foldersById, sortBy]);

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chọn ảnh từ thư viện tài nguyên"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-panel flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <ImageIcon className="size-5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Chọn hình ảnh từ thư viện {!isLoading && `(${filtered.length}/${images.length})`}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Tái sử dụng ảnh đã tải lên mà không tạo bản sao trùng lặp trên bộ nhớ R2.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-violet-700 px-3 text-xs font-bold text-white shadow-2xs transition hover:bg-violet-800"
            >
              <Upload className="size-3.5" /> Tải ảnh mới
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void loadLibrary()}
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

        {/* Filters Toolbar */}
        <div className="space-y-2.5 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-52 flex-1">
              <Search className="absolute top-2.5 left-3 size-3.5 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Tìm theo tên ảnh, thư mục, người tải..."
                className="h-8.5 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-xs outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </div>

            {folders.length > 0 && (
              <CustomSelect
                value={selectedFolderId}
                ariaLabel="Lọc theo thư mục"
                onChange={setSelectedFolderId}
                className="min-w-[152px]"
                buttonClassName="h-8.5 rounded-lg font-semibold text-slate-700"
                options={[
                  { value: "all", label: "Mọi thư mục" },
                  { value: "__root__", label: "Chưa phân loại" },
                  ...folders.map((f) => ({
                    value: f.id,
                    label: f.name,
                    icon: <Folder className="size-3.5 text-amber-500" />,
                  })),
                ]}
              />
            )}

            <CustomSelect
              value={sortBy}
              ariaLabel="Sắp xếp"
              align="right"
              onChange={(val) => setSortBy(val as "newest" | "name_asc" | "size_desc")}
              className="min-w-[144px]"
              buttonClassName="h-8.5 rounded-lg font-semibold text-slate-700"
              options={[
                { value: "newest", label: "Mới nhất" },
                { value: "name_asc", label: "Tên A → Z" },
                { value: "size_desc", label: "Dung lượng giảm dần" },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "Tất cả", icon: ImageIcon },
                { id: "mine", label: "Ảnh của tôi", icon: User },
                { id: "public", label: "Công khai", icon: Globe },
                { id: "favorites", label: "Yêu thích", icon: Star },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCollectionTab(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition",
                    collectionTab === tab.id
                      ? "border-violet-200 bg-violet-50 text-violet-700"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                  )}
                >
                  <Icon className="size-3" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grid Body */}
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
                  ? "Bấm “Tải ảnh mới” ở góc trên để thêm ảnh vào kho và chèn ngay vào slide."
                  : "Thử thay đổi bộ lọc thư mục hoặc từ khóa tìm kiếm."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {filtered.map((item) => {
                const isSelected = currentImageUrl === item.publicUrl;
                const folderName = item.folderId ? foldersById.get(item.folderId)?.name : null;

                return (
                  <button
                    key={item.id ?? item.objectPath}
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
                      <img
                        src={item.publicUrl}
                        alt={item.displayName}
                        loading="lazy"
                        className="size-full object-cover transition duration-300 group-hover:scale-[1.04]"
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
                        <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-violet-600 text-white shadow-sm">
                          <Check className="size-3.5" />
                        </span>
                      )}
                      {item.sizeBytes > 0 && (
                        <span className="absolute bottom-1.5 left-1.5 rounded bg-slate-900/75 px-1.5 py-0.5 text-[9px] font-semibold text-white backdrop-blur-xs">
                          {item.format} · {formatFileSize(item.sizeBytes, { emptyWhenZero: true })}
                        </span>
                      )}
                    </div>
                    <div className="p-2">
                      <p className="truncate text-[11px] font-bold text-slate-800" title={item.displayName}>
                        {item.displayName}
                      </p>
                      <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-slate-400">
                        <span className="truncate">{item.ownerName}</span>
                        {folderName && (
                          <span className="inline-flex max-w-20 shrink-0 items-center gap-0.5 truncate text-amber-700">
                            <Folder className="size-2.5 shrink-0" />
                            {folderName}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Inline Upload Modal right inside Editor Picker */}
      {uploadOpen && (
        <UploadDropzoneDialog
          defaultFolderId={
            selectedFolderId !== "all" && selectedFolderId !== "__root__" ? selectedFolderId : null
          }
          folders={folders}
          foldersReady={foldersReady}
          canUploadPublic={canUploadPublic}
          metadataReady={metadataReady}
          onClose={() => setUploadOpen(false)}
          onUploadedAny={async (lastUploadedUrl) => {
            await loadLibrary();
            if (lastUploadedUrl) {
              onSelect(lastUploadedUrl);
              setUploadOpen(false);
              onClose();
            }
          }}
        />
      )}
    </div>
  );
}
