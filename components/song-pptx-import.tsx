"use client";

import { AlertCircle, AlertTriangle, CheckCircle2, FileUp, Loader2, RotateCcw, X } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";

import type { ParsedSongFromPptx } from "@/lib/pptx-song-parser";
import { SONG_PART_KIND_META } from "@/lib/song-constants";
import { cn } from "@/lib/utils";

const MAX_PPTX_BYTES = 40 * 1024 * 1024;

/**
 * Khung nhập nhanh bài hát từ tệp PowerPoint (.pptx): gửi tệp lên `/api/import-song-pptx` để đọc lời,
 * xem trước các phần tách được rồi mới điền vào biểu mẫu (không tự ghi đè nếu chưa xác nhận).
 */
export function SongPptxImporter({
  disabled = false,
  hasExistingLyrics = false,
  onApply,
}: {
  disabled?: boolean;
  hasExistingLyrics?: boolean;
  onApply: (parsed: ParsedSongFromPptx, fileName: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedSongFromPptx | null>(null);

  /** Xóa kết quả đọc hiện tại để người dùng chọn lại tệp hoặc đóng bản xem trước. */
  function resetPreview() {
    setParsed(null);
    setFileName(null);
    setError(null);
  }

  /** Kiểm tra và gửi một tệp PPTX tới route đọc lời, không lưu tệp lên storage. */
  async function handleFile(file: File) {
    if (disabled || isParsing) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pptx")) {
      setError("Chỉ hỗ trợ tệp PowerPoint định dạng .pptx (không hỗ trợ .ppt cũ hoặc tệp khác).");
      setParsed(null);
      setFileName(null);
      return;
    }
    if (file.size === 0) {
      setError("Tệp rỗng, không có dữ liệu.");
      return;
    }
    if (file.size > MAX_PPTX_BYTES) {
      setError("Tệp PowerPoint vượt quá dung lượng tối đa (40MB).");
      return;
    }

    setError(null);
    setParsed(null);
    setIsParsing(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/import-song-pptx", { method: "POST", body: formData });
      const json = (await response.json().catch(() => null)) as
        | (ParsedSongFromPptx & { error?: string })
        | { error?: string }
        | null;

      if (!response.ok || !json || !("parts" in json) || !Array.isArray(json.parts)) {
        const message =
          (json && "error" in json && typeof json.error === "string" ? json.error : null) ??
          "Không đọc được tệp PowerPoint. Vui lòng thử lại.";
        setError(message);
        return;
      }

      setParsed({ title: json.title, author: json.author, parts: json.parts, slideCount: json.slideCount });
      setFileName(file.name);
    } catch {
      setError("Không thể kết nối để đọc tệp PowerPoint. Vui lòng kiểm tra mạng và thử lại.");
    } finally {
      setIsParsing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  }

  /** Áp dụng kết quả đã xem trước vào SongForm sau khi xác nhận ghi đè nếu cần. */
  function handleApply() {
    if (!parsed || !fileName) return;
    if (
      hasExistingLyrics &&
      typeof window !== "undefined" &&
      !window.confirm(
        "Biểu mẫu đang có lời bài hát. Thay thế toàn bộ lời hiện tại bằng nội dung từ tệp PowerPoint?",
      )
    ) {
      return;
    }
    onApply(parsed, fileName);
    resetPreview();
  }

  return (
    <section className="rounded-2xl border border-violet-200/80 bg-violet-50/40 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-violet-950">
            <FileUp className="size-4 text-violet-600" /> Nhập nhanh từ tệp PowerPoint
          </h2>
          <p className="mt-0.5 text-xs leading-5 text-violet-900/75">
            Tải tệp <strong>.pptx</strong> có lời bài hát — hệ thống đọc text trên từng slide, nhận diện theo nội dung
            và ranh giới slide, rồi điền vào biểu mẫu để bạn soát lại trước khi lưu.
          </p>
        </div>
        <span className="text-[11px] text-violet-700/80">Tối đa 40MB</span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        disabled={disabled || isParsing}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleFile(file);
        }}
        className="hidden"
      />

      {parsed && fileName ? (
        <div className="mt-3 space-y-3">
          <div className="rounded-xl border border-violet-200 bg-card p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-xs font-bold text-slate-900">
                  <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" /> {fileName}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Đọc được {parsed.textSlideCount ?? parsed.slideCount}/{parsed.slideCount} slide có chữ · {parsed.parts.length} phần lời
                  {parsed.title ? ` · Tiêu đề: ${parsed.title}` : ""}
                  {parsed.author ? ` · Tác giả: ${parsed.author}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={resetPreview}
                aria-label="Bỏ kết quả đọc tệp PowerPoint"
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <div
              className={cn(
                "mt-3 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs",
                parsed.confidence === "high"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : parsed.confidence === "low"
                    ? "border-rose-200 bg-rose-50 text-rose-800"
                    : "border-amber-200 bg-amber-50 text-amber-900",
              )}
            >
              {parsed.confidence === "high" ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              ) : parsed.confidence === "low" ? (
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-rose-600" />
              ) : (
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
              )}
              <div className="min-w-0">
                <p className="font-bold">
                  {parsed.confidence === "high"
                    ? "Đã nhận diện khá chắc chắn"
                    : parsed.confidence === "low"
                      ? "Kết quả cần kiểm tra kỹ"
                      : "Đã đọc được, nhưng nên soát lại"}
                </p>
                {parsed.warnings && parsed.warnings.length > 0 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 font-medium">
                    {parsed.warnings.slice(0, 4).map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <ul className="mt-2.5 max-h-52 space-y-2 overflow-y-auto pr-1">
              {parsed.parts.map((part, index) => (
                <li
                  key={`${part.label}-${index}`}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-2.5"
                >
                  <span
                    className={cn(
                      "inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold",
                      SONG_PART_KIND_META[part.kind].badgeClass,
                    )}
                  >
                    {part.label || SONG_PART_KIND_META[part.kind].label}
                  </span>
                  <p className="mt-1.5 line-clamp-4 text-xs leading-relaxed whitespace-pre-line text-slate-700">
                    {part.lyrics}
                  </p>
                  {part.sourceSlides && part.sourceSlides.length > 0 && (
                    <p className="mt-1 text-[10px] font-semibold text-slate-400">
                      Nguồn: slide {part.sourceSlides.join(", ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleApply}
              disabled={disabled}
              className="ui-touch inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-violet-800 disabled:opacity-60"
            >
              <CheckCircle2 className="size-3.5" /> Điền vào biểu mẫu
            </button>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={disabled || isParsing}
              className="ui-touch inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-card px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-700 disabled:opacity-60"
            >
              <RotateCcw className="size-3.5" /> Chọn tệp khác
            </button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled || isParsing ? -1 : 0}
          aria-label="Chọn tệp PowerPoint để nhập lời bài hát"
          onDragOver={(event) => {
            event.preventDefault();
            if (!disabled && !isParsing) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => !disabled && !isParsing && inputRef.current?.click()}
          onKeyDown={(event) => {
            if ((event.key === "Enter" || event.key === " ") && !disabled && !isParsing) {
              event.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={cn(
            "mt-3 flex cursor-pointer items-center gap-3.5 rounded-xl border-2 border-dashed px-4 py-4 transition",
            isDragging
              ? "border-violet-500 bg-violet-100/60"
              : "border-violet-200 bg-card hover:border-violet-400 hover:bg-violet-50/60",
            (disabled || isParsing) && "cursor-not-allowed opacity-70",
          )}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
            {isParsing ? <Loader2 className="size-5 animate-spin" /> : <FileUp className="size-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-800">
              {isParsing ? "Đang đọc tệp PowerPoint..." : "Bấm chọn hoặc kéo thả tệp .pptx vào đây"}
            </p>
            <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
              Mỗi trang chiếu nên chứa lời một đoạn; có thể ghi rõ &ldquo;Phiên khúc 1&rdquo;,
              &ldquo;Điệp khúc&rdquo;, &ldquo;Coda&rdquo; hoặc &ldquo;Sáng tác: ...&rdquo; để tách chính xác hơn.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}