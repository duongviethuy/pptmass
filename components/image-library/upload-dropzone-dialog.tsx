"use client";

/* eslint-disable @next/next/no-img-element -- local blob preview thumbnails for files selected by the user. */
import {
  AlertCircle,
  AlertTriangle,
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
import { CustomSelect } from "@/components/ui/custom-select";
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

type QueueItemWithPreview = UploadQueueItem & {
  previewUrl: string | null;
};

function validateClientFile(file: File): string | null {
  if (file.size <= 0) return "Tệp ảnh rỗng (0 byte).";
  if (file.size > MAX_CLIENT_BYTES) return "Ảnh vượt quá dung lượng tối đa 15MB.";
  if (file.type && !ACCEPTED_MIMES.has(file.type.toLowerCase())) {
    return "Định dạng không hỗ trợ (chỉ nhận JPG, PNG, WebP, GIF, AVIF).";
  }
  return null;
}

function buildQueueItems(files: File[], existing: QueueItemWithPreview[] = []): QueueItemWithPreview[] {
  const existingSignatures = new Set(existing.map((q) => `${q.file.name}::${q.file.size}::${q.file.lastModified}`));
  const additions: QueueItemWithPreview[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const sig = `${file.name}::${file.size}::${file.lastModified}`;
    if (existingSignatures.has(sig)) continue;
    existingSignatures.add(sig);
    const validationErr = validateClientFile(file);
    additions.push({
      uid: `q-${Date.now()}-${i}-${file.lastModified}-${file.size}`,
      file,
      status: validationErr ? "error" : "pending",
      progress: 0,
      error: validationErr ?? undefined,
      previewUrl: validationErr ? null : URL.createObjectURL(file),
    });
  }
  return [...existing, ...additions];
}

/**
 * Hộp thoại tải nhiều ảnh theo luồng 3 bước rõ ràng:
 * 1. Thêm ảnh (kéo thả hoặc chọn tệp) kèm preview thumbnail, tên & dung lượng.
 * 2. Chọn nơi lưu (mặc định theo thư mục đang mở, hiển thị rõ quyền kế thừa).
 * 3. Tải lên với tổng tiến trình, tiến trình từng tệp, thử lại, hủy và xác nhận nếu đóng giữa chừng.
 */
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
  const [queue, setQueue] = useState<QueueItemWithPreview[]>(() => buildQueueItems(initialFiles ?? []));
  const [isDragOver, setIsDragOver] = useState(false);
  const [isRunningBatch, setIsRunningBatch] = useState(false);
  const [confirmAbortOpen, setConfirmAbortOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeXhrsRef = useRef<Map<string, XMLHttpRequest>>(new Map());
  const previewUrlsRef = useRef<Set<string>>(new Set());

  // Theo dõi toàn bộ previewUrl để đảm bảo revoke sạch sẽ khi unmount
  useEffect(() => {
    for (const item of queue) {
      if (item.previewUrl) previewUrlsRef.current.add(item.previewUrl);
    }
  }, [queue]);

  useEffect(() => {
    const xhrsMap = activeXhrsRef.current;
    const urlsSet = previewUrlsRef.current;
    return () => {
      for (const xhr of xhrsMap.values()) {
        xhr.abort();
      }
      xhrsMap.clear();
      for (const url of urlsSet) {
        URL.revokeObjectURL(url);
      }
      urlsSet.clear();
    };
  }, []);

  const selectedTargetFolder = targetFolderId ? ownedFolders.find((f) => f.id === targetFolderId) ?? null : null;
  const effectiveVisibility: ImageVisibility = selectedTargetFolder
    ? selectedTargetFolder.visibility
    : canUploadPublic && metadataReady
      ? visibility
      : "private";

  const pendingCount = queue.filter((q) => q.status === "pending").length;
  const uploadingCount = queue.filter((q) => q.status === "uploading").length;
  const successCount = queue.filter((q) => q.status === "success").length;
  const totalProgress =
    queue.length > 0
      ? Math.round(
          queue.reduce((sum, item) => sum + (item.status === "success" ? 100 : item.progress), 0) / queue.length,
        )
      : 0;

  function requestClose() {
    if (uploadingCount > 0 || isRunningBatch) {
      setConfirmAbortOpen(true);
      return;
    }
    onClose();
  }

  function forceAbortAndClose() {
    for (const xhr of activeXhrsRef.current.values()) {
      xhr.abort();
    }
    activeXhrsRef.current.clear();
    setConfirmAbortOpen(false);
    onClose();
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (uploadingCount > 0 || isRunningBatch) {
          setConfirmAbortOpen(true);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [uploadingCount, isRunningBatch, onClose]);

  function enqueueFiles(files: File[]) {
    if (files.length === 0) return;
    setQueue((prev) => buildQueueItems(files, prev));
  }

  function uploadSingleItem(
    item: QueueItemWithPreview,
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
    let uploadedOk = 0;

    const concurrency = 2;
    let index = 0;

    const worker = async () => {
      while (index < pendingItems.length) {
        const current = pendingItems[index];
        index += 1;
        const url = await uploadSingleItem(current, targetFolderId, effectiveVisibility);
        if (url) {
          lastUrl = url;
          uploadedOk += 1;
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, pendingItems.length) }, () => worker()));
    setIsRunningBatch(false);

    if (uploadedOk > 0) {
      await onUploadedAny(lastUrl);
    }
  }

  async function handleRetrySingle(item: QueueItemWithPreview) {
    const validationErr = validateClientFile(item.file);
    if (validationErr) return;
    const url = await uploadSingleItem(item, targetFolderId, effectiveVisibility);
    if (url) {
      await onUploadedAny(url);
    }
  }

  function handleCancelOrRemove(item: QueueItemWithPreview) {
    if (item.status === "uploading") {
      const xhr = activeXhrsRef.current.get(item.uid);
      if (xhr) xhr.abort();
      return;
    }
    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
      previewUrlsRef.current.delete(item.previewUrl);
    }
    setQueue((prev) => prev.filter((q) => q.uid !== item.uid));
  }

  function handleClearQueue() {
    for (const item of queue) {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
        previewUrlsRef.current.delete(item.previewUrl);
      }
    }
    setQueue([]);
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-dialog-title"
      className="animate-modal-backdrop fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-2xs sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="animate-modal-panel flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              <ImagePlus className="size-4.5" />
            </span>
            <div>
              <h3 id="upload-dialog-title" className="text-sm font-bold text-slate-900">
                Tải hình ảnh lên
              </h3>
              <p className="text-xs text-slate-500">
                Ảnh được tự động tối ưu dung lượng để chiếu mượt và xuất PowerPoint.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Đóng hộp thoại tải ảnh"
            className="inline-flex size-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-4.5" />
          </button>
        </div>

        {/* Confirm Abort Warning if closing mid-upload */}
        {confirmAbortOpen && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-950">
            <span className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="size-4 shrink-0 text-amber-600" />
              Đang có {uploadingCount} ảnh tải lên. Đóng ngay sẽ hủy các ảnh chưa hoàn tất.
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmAbortOpen(false)}
                className="h-8 rounded-lg border border-amber-300 bg-white px-3 font-semibold text-amber-900 hover:bg-amber-100"
              >
                Tiếp tục tải
              </button>
              <button
                type="button"
                onClick={forceAbortAndClose}
                className="h-8 rounded-lg bg-rose-600 px-3 font-bold text-white hover:bg-rose-700"
              >
                Hủy &amp; đóng
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Destination & Visibility Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3 text-xs">
          <div className="flex items-center gap-2">
            <Folder className="size-4 text-amber-500" />
            <label htmlFor="upload-target-folder" className="font-semibold text-slate-600">
              Lưu vào:
            </label>
            <CustomSelect
              id="upload-target-folder"
              disabled={!foldersReady || uploadingCount > 0}
              value={targetFolderId}
              onChange={setTargetFolderId}
              className="min-w-[180px]"
              buttonClassName="h-8.5 rounded-lg"
              options={[
                { value: "", label: "Thư mục gốc" },
                ...ownedFolders.map((f) => ({
                  value: f.id,
                  label: f.name,
                  badge: canUploadPublic ? (
                    <span
                      title={f.visibility === "public" ? "Công khai" : "Riêng tư"}
                      className={f.visibility === "public" ? "text-violet-600" : "text-slate-400"}
                    >
                      {f.visibility === "public" ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
                    </span>
                  ) : undefined,
                })),
              ]}
            />
          </div>

          {selectedTargetFolder ? (
            <span
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold",
                selectedTargetFolder.visibility === "public"
                  ? "bg-violet-100 text-violet-800"
                  : "bg-slate-200/80 text-slate-700",
              )}
            >
              {selectedTargetFolder.visibility === "public" ? (
                <>
                  <Globe className="size-3" /> Công khai theo thư mục
                </>
              ) : (
                <>
                  <Lock className="size-3" /> Riêng tư theo thư mục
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
                    "inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-semibold transition",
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
                    "inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-semibold transition",
                    visibility === "public" ? "bg-violet-700 text-white" : "text-slate-600 hover:bg-slate-100",
                  )}
                >
                  <Globe className="size-3" /> Công khai
                </button>
              </div>
            )
          )}
        </div>

        {/* Step 1 & 3: Dropzone + Overall Progress + Thumbnail Queue */}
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
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-7 text-center transition",
              isDragOver
                ? "border-violet-500 bg-violet-50/70"
                : "border-slate-300 bg-slate-50/50 hover:border-violet-400 hover:bg-violet-50/30",
            )}
          >
            <span className="flex size-11 items-center justify-center rounded-2xl bg-white text-violet-700 shadow-xs ring-1 ring-slate-200">
              <Upload className="size-5" />
            </span>
            <p className="mt-3 text-sm font-bold text-slate-800">
              Kéo thả ảnh vào đây hoặc <span className="text-violet-700 underline">chọn từ máy tính</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Hỗ trợ JPG, PNG, WebP, GIF, AVIF · Tối đa 15MB mỗi tệp
            </p>
          </div>

          {queue.length > 0 && (
            <div className="space-y-2.5">
              {/* Overall Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">
                    {uploadingCount > 0
                      ? `Đang tải lên (${successCount}/${queue.length}) · ${totalProgress}%`
                      : successCount === queue.length
                        ? `Hoàn tất tất cả ${successCount} ảnh`
                        : `Đã chọn ${queue.length} ảnh · Hoàn tất ${successCount}/${queue.length}`}
                  </span>
                  {uploadingCount === 0 && (
                    <button
                      type="button"
                      onClick={handleClearQueue}
                      className="font-semibold text-slate-500 hover:text-rose-600"
                    >
                      Xóa danh sách
                    </button>
                  )}
                </div>

                {(isRunningBatch || successCount > 0) && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      style={{ width: `${totalProgress}%` }}
                      className={cn(
                        "h-full rounded-full transition-all duration-200",
                        successCount === queue.length ? "bg-emerald-500" : "bg-violet-600",
                      )}
                    />
                  </div>
                )}
              </div>

              {/* Thumbnail Queue List */}
              <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                {queue.map((item) => (
                  <div key={item.uid} className="flex items-center gap-3 px-3 py-2.5 text-xs">
                    {/* Preview Thumbnail */}
                    <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200/80 bg-slate-50">
                      {item.previewUrl ? (
                        <img src={item.previewUrl} alt={item.file.name} className="size-full object-cover" />
                      ) : (
                        <AlertCircle className="size-4 text-rose-400" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-semibold text-slate-900">{item.file.name}</p>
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
                          <span className="text-[11px] font-bold tabular-nums text-violet-700">
                            {item.progress}%
                          </span>
                        </div>
                      )}

                      {item.status === "success" && (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="size-3.5" /> Đã lưu vào thư viện
                        </p>
                      )}

                      {(item.status === "error" || item.status === "cancelled") && item.error && (
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                          <AlertCircle className="size-3.5 shrink-0" /> {item.error}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {(item.status === "error" || item.status === "cancelled") && !validateClientFile(item.file) && (
                        <button
                          type="button"
                          onClick={() => void handleRetrySingle(item)}
                          title="Thử tải lại"
                          aria-label={`Thử tải lại ${item.file.name}`}
                          className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-violet-700"
                        >
                          <RotateCcw className="size-3.5" />
                        </button>
                      )}

                      {item.status !== "success" && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrRemove(item)}
                          title={item.status === "uploading" ? "Hủy tải lên" : "Bỏ khỏi danh sách"}
                          aria-label={item.status === "uploading" ? `Hủy tải ${item.file.name}` : `Bỏ ${item.file.name}`}
                          className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
          <p className="text-xs text-slate-500">
            {uploadingCount > 0
              ? `Đang tải lên ${uploadingCount} ảnh...`
              : pendingCount > 0
                ? `${pendingCount} ảnh sẵn sàng tải lên`
                : successCount > 0
                  ? `Đã tải thành công ${successCount} ảnh`
                  : "Chọn một hoặc nhiều ảnh để bắt đầu"}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="h-9.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {successCount > 0 && pendingCount === 0 ? "Hoàn tất & xem ảnh" : "Đóng"}
            </button>

            {pendingCount > 0 && (
              <button
                type="button"
                disabled={isRunningBatch}
                onClick={() => void startUploadPending()}
                className="inline-flex h-9.5 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white shadow-xs hover:bg-violet-800 disabled:opacity-60"
              >
                {isRunningBatch ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                Tải ảnh lên ({pendingCount})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
