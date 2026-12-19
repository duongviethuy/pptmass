"use client";

import {
  AlertCircle,
  CheckCircle2,
  Folder,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";

import type {
  UploadQueueItem,
  UserLibraryFolderItem,
} from "@/components/image-library/library-types";
import { formatFileSize } from "@/lib/format";
import type { ImageVisibility } from "@/lib/library-images";
import { cn } from "@/lib/utils";

const MAX_CLIENT_BYTES = 15 * 1024 * 1024;
const ACCEPTED_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

function validateClientFile(file: File): string | null {
  if (file.size <= 0) return "Tệp ảnh rỗng (0 byte).";
  if (file.size > MAX_CLIENT_BYTES) return "Ảnh vượt quá dung lượng tối đa 15MB.";
  if (file.type && !ACCEPTED_MIMES.has(file.type.toLowerCase())) {
    return "Định dạng không hỗ trợ (chỉ nhận JPG, PNG, WebP, GIF, AVIF).";
  }
  return null;
}

function buildQueueItems(files: File[], existing: UploadQueueItem[] = []): UploadQueueItem[] {
  const existingSignatures = new Set(existing.map((q) => `${q.file.name}::${q.file.size}::${q.file.lastModified}`));
  const additions: UploadQueueItem[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const sig = `${file.name}::${file.size}::${file.lastModified}`;
    if (existingSignatures.has(sig)) continue;
    existingSignatures.add(sig);
    const validationErr = validateClientFile(file);
    additions.push({
      uid: `q-${i}-${file.lastModified}-${file.size}-${file.name}`,
      file,
      status: validationErr ? "error" : "pending",
      progress: 0,
      error: validationErr ?? undefined,
    });
  }
  return [...existing, ...additions];
}

export function UploadDropzoneDialog({
  initialFiles,
  defaultFolderId,
  folders,
  foldersReady,
  canUploadPublic,
  metadataReady,
  onClose,
  onUploadedAny,
}: {
  initialFiles?: File[];
  defaultFolderId: string | null;
  folders: UserLibraryFolderItem[];
  foldersReady: boolean;
  canUploadPublic: boolean;
  metadataReady: boolean;
  onClose: () => void;
  onUploadedAny: (lastUploadedUrl?: string) => Promise<void> | void;
}) {
  const ownedFolders = folders.filter((f) => f.isOwner);
  const [targetFolderId, setTargetFolderId] = useState<string>(defaultFolderId ?? "");
  const [visibility, setVisibility] = useState<ImageVisibility>("private");
  const selectedTargetFolder = targetFolderId ? ownedFolders.find((f) => f.id === targetFolderId) ?? null : null;
  const effectiveVisibility: ImageVisibility = selectedTargetFolder
    ? selectedTargetFolder.visibility
    : canUploadPublic && metadataReady
      ? visibility
      : "private";
  const [queue, setQueue] = useState<UploadQueueItem[]>(() => buildQueueItems(initialFiles ?? []));
  const [isDragOver, setIsDragOver] = useState(false);
  const [isRunningBatch, setIsRunningBatch] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeXhrsRef = useRef<Map<string, XMLHttpRequest>>(new Map());

  function enqueueFiles(files: File[]) {
    if (files.length === 0) return;
    setQueue((prev) => buildQueueItems(files, prev));
  }

  // Abort mọi XHR còn đang chạy nếu đóng modal
  useEffect(() => {
    const xhrsMap = activeXhrsRef.current;
    return () => {
      for (const xhr of xhrsMap.values()) {
        xhr.abort();
      }
      xhrsMap.clear();
    };
  }, []);

  function uploadSingleItem(
    item: UploadQueueItem,
    chosenFolderId: string,
    chosenVisibility: ImageVisibility,
  ): Promise<string | undefined> {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      activeXhrsRef.current.set(item.uid, xhr);

      setQueue((prev) =>
        prev.map((q) => (q.uid === item.uid ? { ...q, status: "uploading", progress: 4, error: undefined } : q)),
      );

      xhr.upload.onprogress = (ev) => {
        if (!ev.lengthComputable) return;
        const pct = Math.min(96, Math.max(5, Math.round((ev.loaded / ev.total) * 100)));
        setQueue((prev) => prev.map((q) => (q.uid === item.uid ? { ...q, progress: pct } : q)));
      };

      xhr.onload = () => {
        activeXhrsRef.current.delete(item.uid);
        let payload: { url?: string; error?: string } | null = null;
        try {
          payload = JSON.parse(xhr.responseText) as { url?: string; error?: string };
        } catch {
          payload = null;
        }

        if (xhr.status >= 200 && xhr.status < 300 && payload?.url) {
          setQueue((prev) =>
            prev.map((q) =>
              q.uid === item.uid
                ? { ...q, status: "success", progress: 100, uploadedUrl: payload?.url }
                : q,
            ),
          );
          resolve(payload.url);
        } else {
          const errMsg =
            xhr.status === 413
              ? "Ảnh vượt giới hạn dung lượng máy chủ."
              : payload?.error ?? `Tải lên thất bại (HTTP ${xhr.status}).`;
          setQueue((prev) =>
            prev.map((q) => (q.uid === item.uid ? { ...q, status: "error", error: errMsg } : q)),
          );
          resolve(undefined);
        }
      };

      xhr.onerror = () => {
        activeXhrsRef.current.delete(item.uid);
        setQueue((prev) =>
          prev.map((q) =>
            q.uid === item.uid ? { ...q, status: "error", error: "Mất kết nối mạng trong khi tải ảnh." } : q,
          ),
        );
        resolve(undefined);
      };

      xhr.onabort = () => {
        activeXhrsRef.current.delete(item.uid);
        setQueue((prev) =>
          prev.map((q) =>
            q.uid === item.uid ? { ...q, status: "cancelled", progress: 0, error: "Đã hủy tải lên." } : q,
          ),
        );
        resolve(undefined);
      };

      const formData = new FormData();
      formData.set("file", item.file);
      formData.set("scope", "library");
      formData.set("slideId", "library");
      formData.set("visibility", canUploadPublic && metadataReady ? chosenVisibility : "private");
      formData.set("displayName", item.file.name);
      if (foldersReady && chosenFolderId) {
        formData.set("folderId", chosenFolderId);
      }

      xhr.open("POST", "/api/upload-image");
      xhr.send(formData);
    });
  }

  async function startUploadPending() {
    const pendingItems = queue.filter((q) => q.status === "pending");
    if (pendingItems.length === 0 || isRunningBatch) return;
    setIsRunningBatch(true);

    let lastUrl: string | undefined;
    let successCount = 0;

    // Upload song song tối đa 2 tệp cùng lúc để nhanh nhưng không nghẽn băng thông
    const concurrency = 2;
    let index = 0;

    const worker = async () => {
      while (index < pendingItems.length) {
        const current = pendingItems[index];
        index += 1;
        const url = await uploadSingleItem(current, targetFolderId, effectiveVisibility);
        if (url) {
          lastUrl = url;
          successCount += 1;
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, pendingItems.length) }, () => worker()));
    setIsRunningBatch(false);

    if (successCount > 0) {
      await onUploadedAny(lastUrl);
    }
  }

  async function handleRetrySingle(item: UploadQueueItem) {
    const validationErr = validateClientFile(item.file);
    if (validationErr) return;
    const url = await uploadSingleItem(item, targetFolderId, effectiveVisibility);
    if (url) {
      await onUploadedAny(url);
    }
  }

  function handleCancelOrRemove(item: UploadQueueItem) {
    if (item.status === "uploading") {
      const xhr = activeXhrsRef.current.get(item.uid);
      if (xhr) xhr.abort();
      return;
    }
    setQueue((prev) => prev.filter((q) => q.uid !== item.uid));
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const list = Array.from(e.target.files ?? []);
    e.target.value = "";
    enqueueFiles(list);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const dropped = Array.from(e.dataTransfer.files ?? []);
    enqueueFiles(dropped);
  }

  const pendingCount = queue.filter((q) => q.status === "pending").length;
  const uploadingCount = queue.filter((q) => q.status === "uploading").length;
  const successCount = queue.filter((q) => q.status === "success").length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-dialog-title"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && uploadingCount === 0) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <ImagePlus className="size-4.5" />
            </span>
            <div>
              <h3 id="upload-dialog-title" className="text-sm font-bold text-slate-900">
                Tải hình ảnh lên kho tài nguyên
              </h3>
              <p className="text-xs text-slate-500">
                Tự động kiểm tra chữ ký ảnh thật, nén Full HD tối ưu &lt; 1MB để chiếu mượt và xuất PowerPoint.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={uploadingCount > 0}
            onClick={onClose}
            aria-label="Đóng hộp thoại tải lên"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Options bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3 text-xs">
          <div className="flex items-center gap-2">
            <Folder className="size-3.5 text-amber-500" />
            <label htmlFor="upload-target-folder" className="font-semibold text-slate-600">
              Thư mục lưu:
            </label>
            <select
              id="upload-target-folder"
              disabled={!foldersReady || uploadingCount > 0}
              value={targetFolderId}
              onChange={(e) => setTargetFolderId(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-slate-800 outline-none focus:border-violet-400 disabled:opacity-60"
            >
              <option value="">Chưa phân loại (Gốc)</option>
              {ownedFolders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                  {canUploadPublic ? ` (${f.visibility === "public" ? "Công khai" : "Riêng tư"})` : ""}
                </option>
              ))}
            </select>
          </div>

          {selectedTargetFolder ? (
            <span
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold",
                selectedTargetFolder.visibility === "public"
                  ? "bg-violet-100 text-violet-800"
                  : "bg-slate-200/80 text-slate-700",
              )}
            >
              {selectedTargetFolder.visibility === "public" ? (
                <>
                  <Globe className="size-3" /> Tự động Công khai theo thư mục
                </>
              ) : (
                <>
                  <Lock className="size-3" /> Tự động Riêng tư theo thư mục
                </>
              )}
            </span>
          ) : (
            canUploadPublic &&
            metadataReady && (
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  disabled={uploadingCount > 0}
                  onClick={() => setVisibility("private")}
                  className={cn(
                    "inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-bold transition",
                    visibility === "private" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100",
                  )}
                >
                  <Lock className="size-3" /> Riêng tư
                </button>
                <button
                  type="button"
                  disabled={uploadingCount > 0}
                  onClick={() => setVisibility("public")}
                  className={cn(
                    "inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-bold transition",
                    visibility === "public" ? "bg-violet-700 text-white" : "text-slate-600 hover:bg-slate-100",
                  )}
                >
                  <Globe className="size-3" /> Công khai
                </button>
              </div>
            )
          )}
        </div>

        {/* Dropzone + Queue */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            onChange={handleFileChange}
            className="hidden"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition",
              isDragOver
                ? "border-violet-500 bg-violet-50/70"
                : "border-slate-300 bg-slate-50/50 hover:border-violet-400 hover:bg-violet-50/30",
            )}
          >
            <span className="flex size-11 items-center justify-center rounded-2xl bg-white text-violet-700 shadow-xs ring-1 ring-slate-200">
              <Upload className="size-5" />
            </span>
            <p className="mt-3 text-sm font-bold text-slate-800">
              Kéo thả nhiều ảnh vào đây hoặc <span className="text-violet-700 underline">chọn tệp từ máy tính</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Hỗ trợ JPG, PNG, WebP, GIF, AVIF · Tối đa 15MB mỗi tệp · Chống tải trùng tệp trong hàng đợi
            </p>
          </div>

          {queue.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700">
                  Danh sách tệp ({queue.length}) · Hoàn tất {successCount}/{queue.length}
                </span>
                {uploadingCount === 0 && (
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="font-semibold text-slate-500 hover:text-rose-600"
                  >
                    Xóa danh sách
                  </button>
                )}
              </div>

              <div className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                {queue.map((item) => (
                  <div key={item.uid} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-bold text-slate-800">{item.file.name}</p>
                        <span className="shrink-0 tabular-nums text-[11px] text-slate-400">
                          {formatFileSize(item.file.size)}
                        </span>
                      </div>

                      {item.status === "uploading" && (
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              style={{ width: `${item.progress}%` }}
                              className="h-full rounded-full bg-violet-600 transition-all"
                            />
                          </div>
                          <span className="text-[10px] font-bold tabular-nums text-violet-700">
                            {item.progress}%
                          </span>
                        </div>
                      )}

                      {item.status === "success" && (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="size-3" /> Đã nén &amp; lưu thành công
                        </p>
                      )}

                      {(item.status === "error" || item.status === "cancelled") && item.error && (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                          <AlertCircle className="size-3 shrink-0" /> {item.error}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {(item.status === "error" || item.status === "cancelled") && !validateClientFile(item.file) && (
                        <button
                          type="button"
                          onClick={() => void handleRetrySingle(item)}
                          title="Thử tải lại tệp này"
                          className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-violet-700"
                        >
                          <RotateCcw className="size-3.5" />
                        </button>
                      )}

                      {item.status !== "success" && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrRemove(item)}
                          title={item.status === "uploading" ? "Hủy tải lên" : "Bỏ khỏi danh sách"}
                          className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        >
                          {item.status === "uploading" ? <X className="size-3.5" /> : <Trash2 className="size-3.5" />}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
          <p className="text-[11px] text-slate-500">
            {uploadingCount > 0
              ? `Đang tải lên ${uploadingCount} tệp...`
              : pendingCount > 0
                ? `${pendingCount} tệp sẵn sàng tải lên`
                : successCount > 0
                  ? `Đã hoàn tất ${successCount} tệp`
                  : "Chọn một hoặc nhiều ảnh để bắt đầu"}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={uploadingCount > 0}
              onClick={onClose}
              className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              {successCount > 0 && pendingCount === 0 ? "Hoàn tất" : "Đóng"}
            </button>

            {pendingCount > 0 && (
              <button
                type="button"
                disabled={isRunningBatch}
                onClick={() => void startUploadPending()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white shadow-xs hover:bg-violet-800 disabled:opacity-60"
              >
                {isRunningBatch ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                Bắt đầu tải lên ({pendingCount})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
