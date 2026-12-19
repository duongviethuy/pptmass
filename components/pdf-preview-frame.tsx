"use client";

import { AlertCircle, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Khung xem trước PDF an toàn trước trình bắt link tải xuống (như IDM):
 * - Nếu `src` là URL nội bộ `/api/download-song-pdf`, tải nhị phân bằng `fetch(...&preview=1)` rồi tạo `blob:` URL
 *   với MIME `application/pdf` để trình duyệt hiển thị trực tiếp trong `<iframe>` mà IDM không thể chặn.
 * - Nếu `src` đã là `blob:` (tệp vừa chọn cục bộ), hiển thị ngay lập tức.
 */
export function PdfPreviewFrame({
  src,
  title,
  hashParams = "toolbar=0&navpanes=0&view=FitH",
  className,
  onResolvedUrlChange,
}: {
  src: string;
  title: string;
  hashParams?: string;
  className?: string;
  onResolvedUrlChange?: (blobUrl: string | null) => void;
}) {
  const isAlreadyBlob = src.startsWith("blob:");
  const [reloadTick, setReloadTick] = useState(0);
  const [fetchState, setFetchState] = useState<{
    key: string;
    blobUrl: string | null;
    error: string | null;
  }>({ key: "", blobUrl: null, error: null });

  const requestKey = `${src}#${reloadTick}`;

  useEffect(() => {
    if (isAlreadyBlob) {
      onResolvedUrlChange?.(src);
      return;
    }

    const controller = new AbortController();
    let createdObjectUrl: string | null = null;
    let cancelled = false;

    onResolvedUrlChange?.(null);

    const fetchUrl = (() => {
      try {
        const parsed = new URL(src, window.location.origin);
        parsed.hash = "";
        if (parsed.pathname === "/api/download-song-pdf") {
          parsed.searchParams.delete("inline");
          parsed.searchParams.set("preview", "1");
        }
        return parsed.toString();
      } catch {
        return src;
      }
    })();

    void (async () => {
      try {
        const response = await fetch(fetchUrl, {
          signal: controller.signal,
          credentials: "same-origin",
        });
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(payload?.error ?? "Không thể tải bản nhạc PDF để xem trước.");
        }
        const buffer = await response.arrayBuffer();
        if (cancelled) return;
        const pdfBlob = new Blob([buffer], { type: "application/pdf" });
        createdObjectUrl = URL.createObjectURL(pdfBlob);
        setFetchState({ key: requestKey, blobUrl: createdObjectUrl, error: null });
        onResolvedUrlChange?.(createdObjectUrl);
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        setFetchState({
          key: requestKey,
          blobUrl: null,
          error: err instanceof Error ? err.message : "Không thể tải bản nhạc PDF để xem trước.",
        });
        onResolvedUrlChange?.(null);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [src, isAlreadyBlob, requestKey, onResolvedUrlChange]);

  const activeBlobUrl = isAlreadyBlob
    ? src
    : fetchState.key === requestKey
      ? fetchState.blobUrl
      : null;
  const activeError = isAlreadyBlob
    ? null
    : fetchState.key === requestKey
      ? fetchState.error
      : null;

  if (activeError) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 bg-slate-100 p-6 text-center", className)}>
        <AlertCircle className="size-6 text-rose-500" />
        <p className="max-w-xs text-xs font-semibold text-slate-700">{activeError}</p>
        <button
          type="button"
          onClick={() => setReloadTick((n) => n + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-slate-50"
        >
          <RotateCcw className="size-3.5" /> Thử tải lại
        </button>
      </div>
    );
  }

  if (!activeBlobUrl) {
    return (
      <div className={cn("flex flex-col items-center justify-center gap-2 bg-slate-100 p-6 text-slate-500", className)}>
        <Loader2 className="size-5 animate-spin text-violet-600" />
        <span className="text-xs font-semibold">Đang tải bản nhạc PDF...</span>
      </div>
    );
  }

  return (
    <iframe
      key={activeBlobUrl}
      src={hashParams ? `${activeBlobUrl}#${hashParams}` : activeBlobUrl}
      title={title}
      className={cn("w-full bg-slate-100", className)}
    />
  );
}
