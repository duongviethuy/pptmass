"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  FileUp,
  Globe,
  ListChecks,
  Loader2,
  Lock,
  Maximize2,
  Music2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { createSong, updateSong } from "@/app/songs/actions";
import { PdfPreviewFrame } from "@/components/pdf-preview-frame";
import { SongPdfUploader, formatPdfBytes } from "@/components/song-pdf-uploader";
import type { AiExtractedSong } from "@/lib/cloudflare-ai";
import { getFileNameFromUrl } from "@/lib/format";
import { normalizeSongLyrics, normalizeSongPayload } from "@/lib/payload-normalizer";
import type { ParsedSongFromPptx } from "@/lib/pptx-song-parser";
import type { Song, SongPart, SongPartKind } from "@/lib/pptmass-types";
import {
  SONG_CATEGORIES,
  SONG_PART_KIND_META,
  SONG_PART_KIND_OPTIONS,
  SONG_TOPIC_OPTIONS,
} from "@/lib/song-constants";
import { cn, generateUuid, toTitleCaseVi } from "@/lib/utils";

type PdfCompressionSummary = {
  pageCount: number;
  originalBytes: number;
  compressedBytes: number;
  appliedPpi: number;
};

type SaveFeedback =
  | {
      status: "success";
      song: Song;
      createdAtLabel: string;
      updatedAtLabel: string;
      pdfSummary?: PdfCompressionSummary;
      oldPdfDeleted?: boolean;
    }
  | { status: "table_missing"; message: string }
  | { status: "error"; message: string };

const INITIAL_PARTS: SongPart[] = [
  { id: "part-1", kind: "verse", label: "Phiên khúc 1", lyrics: "" },
  { id: "part-2", kind: "chorus", label: "Điệp khúc", lyrics: "" },
];

/** Tự động đánh số lại nhãn chuẩn cho toàn bộ phần lời (Phiên khúc 1, 2, 3...; Điệp khúc; Coda). */
function relabelSongParts(parts: SongPart[]): SongPart[] {
  const chorusTotal = parts.filter((p) => p.kind === "chorus").length;
  const bridgeTotal = parts.filter((p) => p.kind === "bridge").length;
  let verseIdx = 0;
  let chorusIdx = 0;
  let bridgeIdx = 0;

  return parts.map((part) => {
    if (part.kind === "verse") {
      verseIdx += 1;
      return { ...part, label: `Phiên khúc ${verseIdx}` };
    }
    if (part.kind === "chorus") {
      chorusIdx += 1;
      return { ...part, label: chorusTotal > 1 ? `Điệp khúc ${chorusIdx}` : "Điệp khúc" };
    }
    bridgeIdx += 1;
    return { ...part, label: bridgeTotal > 1 ? `Coda ${bridgeIdx}` : "Coda" };
  });
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export default function SongForm({
  currentUserName,
  initialSong,
}: {
  currentUserName?: string;
  initialSong?: Song;
}) {
  const isEditMode = Boolean(initialSong);

  const [title, setTitle] = useState(() => initialSong?.title ?? "");
  const [author, setAuthor] = useState(() => initialSong?.author ?? "");
  const [notes, setNotes] = useState(() => initialSong?.notes ?? "");
  const [existingPdfUrl, setExistingPdfUrl] = useState<string | null>(() => initialSong?.pdfUrl ?? null);
  const [removeExistingPdf, setRemoveExistingPdf] = useState(false);
  const [selectedPdfFile, setSelectedPdfFile] = useState<File | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfUploadStatus, setPdfUploadStatus] = useState<string | null>(null);
  const [isAnalyzingPdf, setIsAnalyzingPdf] = useState(false);
  const [aiAnalyzeMessage, setAiAnalyzeMessage] = useState<string | null>(null);
  const [isImportingPptx, setIsImportingPptx] = useState(false);
  const [pptxImportNotice, setPptxImportNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const pptxInputRef = useRef<HTMLInputElement>(null);
  const [isPublic, setIsPublic] = useState(() => (initialSong ? initialSong.isPublic !== false : true));
  const [categories, setCategories] = useState<string[]>(() =>
    initialSong ? (initialSong.categories ?? []) : ["Nhập lễ"],
  );
  const [topics, setTopics] = useState<string[]>(() => initialSong?.topics ?? []);

  const [parts, setParts] = useState<SongPart[]>(() =>
    initialSong && initialSong.parts.length > 0
      ? relabelSongParts(initialSong.parts.map((part) => ({ ...part, lyrics: normalizeSongLyrics(part.lyrics) })))
      : INITIAL_PARTS.map((part) => ({ ...part })),
  );
  const [rightPanelTab, setRightPanelTab] = useState<"pdf" | "summary">(() =>
    initialSong?.pdfUrl ? "pdf" : "summary",
  );
  const [isPdfExpanded, setIsPdfExpanded] = useState(false);
  const [resolvedPdfBlobUrl, setResolvedPdfBlobUrl] = useState<string | null>(null);

  const [errors, setErrors] = useState<{ title?: string; parts?: string }>({});
  const [feedback, setFeedback] = useState<SaveFeedback | null>(null);
  const [isPending, startTransition] = useTransition();

  const localPdfPreviewUrl = useMemo(
    () => (selectedPdfFile ? URL.createObjectURL(selectedPdfFile) : null),
    [selectedPdfFile],
  );

  useEffect(() => {
    return () => {
      if (localPdfPreviewUrl) URL.revokeObjectURL(localPdfPreviewUrl);
    };
  }, [localPdfPreviewUrl]);

  const savedPdfProxyUrl =
    !removeExistingPdf && existingPdfUrl && initialSong?.id
      ? `/api/download-song-pdf?id=${encodeURIComponent(initialSong.id)}&inline=1`
      : !removeExistingPdf
        ? existingPdfUrl
        : null;
  const activePdfUrl = localPdfPreviewUrl ?? savedPdfProxyUrl;
  const activePdfName = selectedPdfFile
    ? selectedPdfFile.name
    : !removeExistingPdf && existingPdfUrl
      ? getFileNameFromUrl(existingPdfUrl)
      : null;
  const hasPdf = Boolean(activePdfUrl);
  const effectiveRightTab: "pdf" | "summary" = hasPdf ? rightPanelTab : "summary";

  useEffect(() => {
    if (!isPdfExpanded) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsPdfExpanded(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPdfExpanded]);

  const previewParts = useMemo(
    () =>
      parts
        .map((part) => {
          const cleanLyrics = normalizeSongLyrics(part.lyrics);
          return {
            ...part,
            displayLabel: part.label.replace(/\s+/g, " ").trim() || SONG_PART_KIND_META[part.kind].label,
            cleanLyrics,
            wordCount: countWords(cleanLyrics),
          };
        })
        .filter((part) => part.cleanLyrics.length > 0),
    [parts],
  );

  const totalWordCount = useMemo(
    () => previewParts.reduce((sum, part) => sum + part.wordCount, 0),
    [previewParts],
  );

  const formattedPreviewTitle = toTitleCaseVi(title);
  const formattedPreviewAuthor = toTitleCaseVi(author);
  const formattedPreviewNotes = normalizeSongLyrics(notes);
  const isReadyToSave = Boolean(formattedPreviewTitle) && previewParts.length > 0;

  function clearFormFields() {
    setTitle("");
    setAuthor("");
    setNotes("");
    setExistingPdfUrl(null);
    setRemoveExistingPdf(false);
    setSelectedPdfFile(null);
    setPdfError(null);
    setPdfUploadStatus(null);
    setIsPublic(true);
    setCategories(["Nhập lễ"]);
    setTopics([]);
    setParts(INITIAL_PARTS.map((part) => ({ ...part })));
    setErrors({});
    setRightPanelTab("summary");
    setIsPdfExpanded(false);
  }

  useEffect(() => {
    if (isEditMode) return;
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        clearFormFields();
        setFeedback(null);
      }
    }
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [isEditMode]);

  useEffect(() => {
    if (feedback?.status !== "success") return;
    const timer = window.setTimeout(() => setFeedback(null), 6000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  function toggleSelection(value: string, setter: React.Dispatch<React.SetStateAction<string[]>>) {
    setFeedback(null);
    setter((current) => (current.includes(value) ? current.filter((item) => item !== value) : [...current, value]));
  }

  function addPart(kind: SongPartKind) {
    setFeedback(null);
    setParts((current) =>
      relabelSongParts([...current, { id: `part-${generateUuid()}`, kind, label: "", lyrics: "" }]),
    );
  }

  function updatePart(id: string, patch: Partial<SongPart>) {
    setFeedback(null);
    setErrors((current) => ({ ...current, parts: undefined }));
    setParts((current) =>
      current.map((part) =>
        part.id === id
          ? { ...part, ...patch, ...(typeof patch.lyrics === "string" ? { lyrics: normalizeSongLyrics(patch.lyrics) } : {}) }
          : part,
      ),
    );
  }

  function changePartKind(part: SongPart, nextKind: SongPartKind) {
    if (part.kind === nextKind) return;
    setFeedback(null);
    setErrors((current) => ({ ...current, parts: undefined }));
    setParts((current) =>
      relabelSongParts(current.map((item) => (item.id === part.id ? { ...item, kind: nextKind } : item))),
    );
  }

  function removePart(id: string) {
    if (parts.length <= 1) return;
    setFeedback(null);
    setParts((current) => relabelSongParts(current.filter((part) => part.id !== id)));
  }

  /** Nhập nhanh lời bài hát từ tệp PowerPoint (.pptx) thay thế cho nút điền bài mẫu. */
  async function handleQuickPptxImport(file: File) {
    if (isPending || isImportingPptx) return;
    if (!file.name.toLowerCase().endsWith(".pptx")) {
      setPptxImportNotice({
        type: "error",
        message: "Vui lòng chọn tệp PowerPoint định dạng .pptx.",
      });
      return;
    }
    if (file.size === 0 || file.size > 40 * 1024 * 1024) {
      setPptxImportNotice({
        type: "error",
        message: file.size === 0 ? "Tệp PowerPoint rỗng." : "Tệp PowerPoint vượt quá 40MB.",
      });
      return;
    }

    setIsImportingPptx(true);
    setPptxImportNotice(null);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/import-song-pptx", { method: "POST", body: formData });
      const data = (await response.json().catch(() => null)) as
        | (ParsedSongFromPptx & {
            categories?: string[];
            topics?: string[];
            usedAi?: boolean;
            error?: string;
          })
        | null;
      if (!response.ok || !data || !Array.isArray(data.parts)) {
        setPptxImportNotice({
          type: "error",
          message: data?.error || "Không thể đọc tệp PowerPoint. Vui lòng thử lại.",
        });
        return;
      }
      applyPptxImport(data, file.name);
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        setCategories(data.categories);
      }
      if (Array.isArray(data.topics) && data.topics.length > 0) {
        setTopics(data.topics);
      }
      setPptxImportNotice({
        type: "success",
        message: data.usedAi
          ? `AI đã phân tích ${data.parts.length} phần lời từ "${file.name}". Hãy soát lại trước khi lưu.`
          : `Đã nhập ${data.parts.length} phần lời từ "${file.name}". Hãy soát lại trước khi lưu.`,
      });
    } catch {
      setPptxImportNotice({
        type: "error",
        message: "Không thể kết nối máy chủ để đọc tệp PowerPoint.",
      });
    } finally {
      setIsImportingPptx(false);
      if (pptxInputRef.current) pptxInputRef.current.value = "";
    }
  }

  /** Gọi Cloudflare Workers AI Vision phân tích bản nhạc PDF đang chọn và tự điền vào các trường biểu mẫu. */
  async function handleAnalyzePdfWithAi() {
    if (isPending || isAnalyzingPdf) return;
    const savedUrl = !removeExistingPdf ? existingPdfUrl : null;
    if (!selectedPdfFile && !savedUrl) {
      setPdfError("Vui lòng chọn bản nhạc PDF trước khi phân tích.");
      return;
    }

    setIsAnalyzingPdf(true);
    setPdfError(null);
    setAiAnalyzeMessage(null);
    setFeedback(null);

    try {
      const formData = new FormData();
      if (selectedPdfFile) {
        formData.append("file", selectedPdfFile);
      } else if (savedUrl) {
        formData.append("pdfUrl", savedUrl);
      }

      const response = await fetch("/api/analyze-song-pdf", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json().catch(() => null)) as
        | (AiExtractedSong & { pageCount?: number; analyzedPages?: number; error?: string })
        | null;

      if (!response.ok || !data || !Array.isArray(data.parts) || data.parts.length === 0) {
        setPdfError(data?.error || "AI chưa thể phân tích bản nhạc này. Vui lòng thử lại.");
        return;
      }

      if (data.title) setTitle(data.title);
      if (data.author) setAuthor(data.author);
      if (Array.isArray(data.categories) && data.categories.length > 0) {
        setCategories(data.categories);
      }
      if (Array.isArray(data.topics) && data.topics.length > 0) {
        setTopics(data.topics);
      }
      setParts(
        relabelSongParts(
          data.parts.map((part) => ({
            id: `part-${generateUuid()}`,
            kind: part.kind,
            label: part.label || SONG_PART_KIND_META[part.kind].label,
            lyrics: normalizeSongLyrics(part.lyrics),
          })),
        ),
      );
      setErrors({});
      setAiAnalyzeMessage(
        `Đã đọc ${data.analyzedPages ?? 1} trang · điền ${data.parts.length} phần lời`,
      );
    } catch {
      setPdfError("Không thể kết nối dịch vụ AI để phân tích bản nhạc.");
    } finally {
      setIsAnalyzingPdf(false);
    }
  }

  /** Đưa kết quả đọc PPTX vào các trường bài hát mà không tự lưu xuống database. */
  function applyPptxImport(parsed: ParsedSongFromPptx, fileName: string) {
    setFeedback(null);
    setErrors({});
    const fallbackTitle = fileName.replace(/\.pptx$/i, "").replace(/[_-]+/g, " ").trim();
    setTitle((current) => (current.trim() ? current : (parsed.title ?? fallbackTitle)));
    if (parsed.author) {
      setAuthor((current) => (current.trim() ? current : (parsed.author ?? "")));
    }
    setParts(
      relabelSongParts(
        parsed.parts.map((part) => ({
          id: `part-${generateUuid()}`,
          kind: part.kind,
          label: part.label || SONG_PART_KIND_META[part.kind].label,
          lyrics: normalizeSongLyrics(part.lyrics),
        })),
      ),
    );
  }

  function handleSave() {
    const normalizedTitle = toTitleCaseVi(title);
    const normalizedAuthor = toTitleCaseVi(author);
    const normalizedNotes = normalizeSongLyrics(notes);

    const nextErrors: { title?: string; parts?: string } = {};
    if (!normalizedTitle) nextErrors.title = "Vui lòng nhập tên bài hát.";

    const nonEmptyParts = parts
      .map((part) => ({
        ...part,
        label: part.label.replace(/\s+/g, " ").trim() || SONG_PART_KIND_META[part.kind].label,
        lyrics: normalizeSongLyrics(part.lyrics),
      }))
      .filter((part) => part.lyrics.length > 0);

    if (nonEmptyParts.length === 0) {
      nextErrors.parts = "Vui lòng nhập lời cho ít nhất một phần của bài hát.";
    }

    if (nextErrors.title || nextErrors.parts) {
      setErrors(nextErrors);
      setFeedback(null);
      return;
    }

    setTitle(normalizedTitle);
    setAuthor(normalizedAuthor);
    setNotes(normalizedNotes);
    setParts(nonEmptyParts);
    setErrors({});
    setPdfError(null);
    setFeedback(null);

    startTransition(async () => {
      let finalPdfUrl: string | undefined = removeExistingPdf ? undefined : (existingPdfUrl ?? undefined);
      let uploadedObjectPath: string | undefined;
      let pdfSummary: PdfCompressionSummary | undefined;

      // Chỉ kiểm tra, nén và tải tệp PDF mới lên Cloudflare R2 khi người dùng bấm Lưu
      if (selectedPdfFile) {
        setPdfUploadStatus("Đang lưu bản nhạc PDF...");
        try {
          const formData = new FormData();
          formData.append("file", selectedPdfFile);
          formData.append("songTitle", normalizedTitle);

          const uploadRes = await fetch("/api/upload-song-pdf", {
            method: "POST",
            body: formData,
          });
          const uploadJson = (await uploadRes.json().catch(() => null)) as
            | {
                url?: string;
                objectPath?: string;
                pageCount?: number;
                originalBytes?: number;
                compressedBytes?: number;
                appliedPpi?: number;
                error?: string;
              }
            | null;

          if (!uploadRes.ok || !uploadJson?.url || !uploadJson.objectPath) {
            const msg = uploadJson?.error ?? "Không thể tải bản nhạc PDF lên. Vui lòng thử lại.";
            setPdfError(msg);
            setPdfUploadStatus(null);
            setFeedback({ status: "error", message: msg });
            return;
          }

          finalPdfUrl = uploadJson.url;
          uploadedObjectPath = uploadJson.objectPath;
          pdfSummary = {
            pageCount: uploadJson.pageCount ?? 1,
            originalBytes: uploadJson.originalBytes ?? selectedPdfFile.size,
            compressedBytes: uploadJson.compressedBytes ?? selectedPdfFile.size,
            appliedPpi: uploadJson.appliedPpi ?? 300,
          };
        } catch {
          const msg = "Không thể kết nối khi tải bản nhạc PDF lên. Vui lòng thử lại.";
          setPdfError(msg);
          setPdfUploadStatus(null);
          setFeedback({ status: "error", message: msg });
          return;
        }
      }

      setPdfUploadStatus(selectedPdfFile ? "Đang lưu thông tin bài hát..." : null);
      const payload = normalizeSongPayload({
        title: normalizedTitle,
        author: normalizedAuthor,
        notes: normalizedNotes,
        pdfUrl: finalPdfUrl,
        isPublic,
        categories,
        topics,
        parts: nonEmptyParts,
      });

      const result = initialSong
        ? await updateSong({ id: initialSong.id, ...payload })
        : await createSong(payload);
      setPdfUploadStatus(null);

      if (result.status === "success") {
        if (initialSong) {
          setTitle(result.song.title);
          setAuthor(result.song.author ?? "");
          setNotes(result.song.notes ?? "");
          setParts(result.song.parts.map((p) => ({ ...p, lyrics: normalizeSongLyrics(p.lyrics) })));
          setExistingPdfUrl(result.song.pdfUrl ?? null);
          setRemoveExistingPdf(false);
          setSelectedPdfFile(null);
        } else {
          clearFormFields();
        }
        setFeedback({ ...result, pdfSummary });
        return;
      }

      // Rollback tự động: nếu lưu lên Supabase thất bại -> xóa ngay tệp PDF mới vừa đẩy lên R2 để tránh rác!
      if (uploadedObjectPath) {
        void fetch("/api/upload-song-pdf", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ objectPath: uploadedObjectPath }),
        }).catch(() => undefined);
      }

      if (result.status === "table_missing") {
        setFeedback(result);
        return;
      }

      if (result.fieldErrors) {
        setErrors(result.fieldErrors);
      }
      setFeedback({ status: "error", message: result.message });
    });
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header tiêu đề trang đồng bộ toàn chiều ngang */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <Link
            href={isEditMode ? "/songs" : "/"}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-violet-700"
          >
            <ArrowLeft className="size-3.5" /> {isEditMode ? "Quay lại Thư viện bài hát" : "Quay lại trang chủ"}
          </Link>
          <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
            <span className="flex size-9 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
              <Music2 className="size-5" />
            </span>
            {isEditMode ? "Chỉnh sửa bài hát" : "Tạo bài hát mới"}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-500">
            Bạn có thể gõ hoặc dán lời bài hát bình thường — hệ thống sẽ tự động sắp xếp gọn gàng để khi chiếu chữ căn đều và dễ đọc.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={pptxInputRef}
            type="file"
            accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            disabled={isPending || isImportingPptx}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleQuickPptxImport(file);
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => pptxInputRef.current?.click()}
            disabled={isPending || isImportingPptx}
            title="Chọn tệp .pptx để đọc nhanh tiêu đề, tác giả và lời bài hát"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 shadow-xs transition hover:border-violet-300 hover:bg-violet-50/50 hover:text-violet-700 disabled:opacity-60"
          >
            {isImportingPptx ? (
              <Loader2 className="size-3.5 animate-spin text-violet-600" />
            ) : (
              <FileUp className="size-3.5 text-violet-600" />
            )}
            {isImportingPptx ? "Đang đọc PPTX..." : "Nhập từ PowerPoint"}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isPending}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          >
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {isPending ? "Đang lưu..." : isEditMode ? "Lưu thay đổi" : "Lưu bài hát"}
          </button>
        </div>
      </div>

      <div
        className={cn(
          "grid items-start gap-6",
          hasPdf
            ? "lg:grid-cols-[minmax(0,1fr)_440px] xl:grid-cols-[minmax(0,1fr)_490px]"
            : "lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_410px]",
        )}
      >
        <div className="space-y-5">

          {pptxImportNotice && (
            <div
              role={pptxImportNotice.type === "error" ? "alert" : "status"}
              className={cn(
                "flex items-center justify-between gap-2.5 rounded-2xl border px-4 py-3 text-xs font-semibold",
                pptxImportNotice.type === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800",
              )}
            >
              <span className="flex items-center gap-2">
                {pptxImportNotice.type === "error" ? (
                  <AlertCircle className="size-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="size-4 shrink-0" />
                )}
                <span>{pptxImportNotice.message}</span>
              </span>
              <button
                type="button"
                onClick={() => setPptxImportNotice(null)}
                aria-label="Đóng thông báo nhập PowerPoint"
                className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}

          {feedback?.status === "success" && (
            <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">
                    {isEditMode
                      ? `Đã cập nhật bài hát "${feedback.song.title}" thành công!`
                      : `Đã lưu bài hát "${feedback.song.title}" thành công!`}
                    {feedback.oldPdfDeleted ? " Tệp PDF cũ đã được thay thế." : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-xs text-emerald-800">
                    <span>
                      Người tạo: <strong className="font-semibold">{feedback.song.createdByName}</strong>
                    </span>
                    <span>
                      Số lời: <strong className="font-semibold">{feedback.song.parts.length} phần</strong>
                    </span>
                    <span>
                      Cập nhật lúc: <strong className="font-semibold">{feedback.updatedAtLabel}</strong>
                    </span>
                    {feedback.song.pdfUrl && (
                      <span className="inline-flex items-center gap-2">
                        {feedback.pdfSummary && (
                          <span>
                            Bản nhạc PDF ({feedback.pdfSummary.pageCount} trang ·{" "}
                            <strong>{formatPdfBytes(feedback.pdfSummary.compressedBytes)}</strong>)
                          </span>
                        )}
                        <a
                          href={feedback.song.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-emerald-700 underline underline-offset-2 hover:text-emerald-900"
                        >
                          Mở bản nhạc PDF ↗
                        </a>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {feedback?.status === "table_missing" && (
            <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
                <div className="min-w-0 flex-1 text-xs leading-5">
                  <p className="text-sm font-bold text-amber-900">Chưa thể lưu bài hát</p>
                  <p className="mt-1 text-amber-800">{feedback.message}</p>
                </div>
              </div>
            </div>
          )}

          {feedback?.status === "error" && (
            <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <p>{feedback.message}</p>
            </div>
          )}

          {/* Khối 1: Thông tin bài hát */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="text-base font-bold text-slate-900">1. Thông tin bài hát</h2>
            <p className="mt-0.5 text-xs text-slate-500">Tên bài hát, tác giả, ghi chú và phân loại.</p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-slate-700">
                Tên bài hát <span className="text-rose-500">*</span>
                <input
                  value={title}
                  autoComplete="off"
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setErrors((current) => ({ ...current, title: undefined }));
                    setFeedback(null);
                  }}
                  placeholder="Ví dụ: Đi Về Nhà Chúa"
                  aria-invalid={Boolean(errors.title)}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:ring-3 focus:ring-violet-100 aria-invalid:border-rose-400 aria-invalid:focus:ring-rose-100"
                />
                {errors.title && <span className="mt-1.5 block text-xs font-medium text-rose-600">{errors.title}</span>}
              </label>

              <label className="block text-sm font-semibold text-slate-700">
                Tác giả / Nhạc sĩ <span className="text-xs font-normal text-slate-400">(tùy chọn)</span>
                <input
                  value={author}
                  autoComplete="off"
                  onChange={(event) => {
                    setAuthor(event.target.value);
                    setFeedback(null);
                  }}
                  placeholder="Ví dụ: Lm. Thái Nguyên"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:ring-3 focus:ring-violet-100"
                />
              </label>

              <label className="block text-sm font-semibold text-slate-700 sm:col-span-2">
                Ghi chú <span className="text-xs font-normal text-slate-400">(tùy chọn)</span>
                <input
                  value={notes}
                  autoComplete="off"
                  onChange={(event) => {
                    setNotes(event.target.value);
                    setFeedback(null);
                  }}
                  placeholder="Ví dụ: Bản Ca đoàn Giới trẻ, thường hát Phiên khúc 1 và 2..."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-normal outline-none transition placeholder:text-slate-400 focus:border-violet-500 focus:ring-3 focus:ring-violet-100"
                />
              </label>
            </div>

            <div className="mt-5 space-y-5 border-t border-slate-100 pt-5">
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">Chế độ hiển thị</span>
                  <span className="text-[11px] text-slate-400">Ai có thể nhìn thấy bài hát này trong thư viện?</span>
                </div>
                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPublic(true);
                      setFeedback(null);
                    }}
                    className={cn(
                      "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition",
                      isPublic
                        ? "border-violet-300 bg-violet-50/70 shadow-2xs"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl",
                        isPublic ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-500",
                      )}
                    >
                      <Globe className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-slate-900">Công khai</span>
                      <span className="mt-0.5 block text-[11px] leading-4 text-slate-500">
                        Mọi người dùng đăng nhập đều có thể xem và dùng bài hát này.
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsPublic(false);
                      setFeedback(null);
                    }}
                    className={cn(
                      "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition",
                      !isPublic
                        ? "border-violet-300 bg-violet-50/70 shadow-2xs"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl",
                        !isPublic ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-500",
                      )}
                    >
                      <Lock className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-slate-900">Riêng tư</span>
                      <span className="mt-0.5 block text-[11px] leading-4 text-slate-500">
                        Chỉ tài khoản của bạn mới nhìn thấy và sử dụng bài hát này.
                      </span>
                    </span>
                  </button>
                </div>
              </div>

              <SongPdfUploader
                value={selectedPdfFile}
                existingPdfUrl={existingPdfUrl}
                existingPdfViewUrl={savedPdfProxyUrl}
                removeExistingPdf={removeExistingPdf}
                saveActionLabel={isEditMode ? "Lưu thay đổi" : "Lưu bài hát"}
                disabled={isPending}
                statusMessage={pdfUploadStatus}
                error={pdfError}
                onChange={(nextFile) => {
                  setSelectedPdfFile(nextFile);
                  setAiAnalyzeMessage(null);
                  setFeedback(null);
                  if (nextFile) {
                    setRightPanelTab("pdf");
                  }
                }}
                onToggleRemoveExisting={(remove) => {
                  setRemoveExistingPdf(remove);
                  setAiAnalyzeMessage(null);
                  setFeedback(null);
                  if (remove) {
                    setIsPdfExpanded(false);
                  } else if (existingPdfUrl) {
                    setRightPanelTab("pdf");
                  }
                }}
                onError={setPdfError}
                onAnalyzeWithAi={() => void handleAnalyzePdfWithAi()}
                isAnalyzingWithAi={isAnalyzingPdf}
                aiAnalyzeMessage={aiAnalyzeMessage}
              />

              <ChipGroup
                label="Phân loại"
                hint="Chọn một hoặc nhiều phần lễ phù hợp"
                options={SONG_CATEGORIES}
                selected={categories}
                onToggle={(value) => toggleSelection(value, setCategories)}
              />
              <ChipGroup
                label="Chủ đề"
                hint="Chọn một hoặc nhiều chủ đề của bài hát"
                options={SONG_TOPIC_OPTIONS}
                selected={topics}
                onToggle={(value) => toggleSelection(value, setTopics)}
              />
            </div>
          </section>

          {/* Khối 2: Nội dung lời bài hát */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">2. Nội dung lời bài hát</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Nhập riêng từng phần (Phiên khúc, Điệp khúc, Coda / Kết). Khi soạn bài trình chiếu, bạn có thể chọn thứ tự hát hoặc bật Lặp Điệp khúc.
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{parts.length} phần</span>
            </div>

            {errors.parts && (
              <div role="alert" className="mt-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700">
                <AlertCircle className="size-4 shrink-0" />
                {errors.parts}
              </div>
            )}

            <div className="mt-5 space-y-4">
              {parts.map((part) => (
                <div
                  key={part.id}
                  className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs transition focus-within:border-violet-300 focus-within:ring-3 focus-within:ring-violet-50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div
                      role="radiogroup"
                      aria-label="Chọn loại phần bài hát"
                      className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1 sm:rounded-full"
                    >
                      {SONG_PART_KIND_OPTIONS.map((option) => {
                        const active = part.kind === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => changePartKind(part, option.value)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-200",
                              active
                                ? option.activeClass
                                : "border-transparent text-slate-500 hover:bg-white/60 hover:text-slate-800",
                            )}
                          >
                            <span
                              className={cn(
                                "size-1.5 rounded-full transition-opacity",
                                option.dotClass,
                                active ? "opacity-100" : "opacity-45",
                              )}
                            />
                            {option.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                        {part.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePart(part.id)}
                        disabled={parts.length <= 1}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                        aria-label="Xóa phần này"
                        title="Xóa phần này"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={4}
                    value={part.lyrics}
                    autoComplete="off"
                    onChange={(event) => updatePart(part.id, { lyrics: event.target.value })}
                    placeholder={
                      part.kind === "chorus"
                        ? "Nhập lời điệp khúc...\nHân hoan, hân hoan vào thánh điện Ngài."
                        : part.kind === "bridge"
                          ? "Nhập lời đoạn Coda / Kết bài..."
                          : "Nhập lời phiên khúc..."
                    }
                    className="mt-3 w-full resize-y rounded-xl border border-slate-200/90 bg-slate-50/40 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-3 focus:ring-violet-100"
                  />
                </div>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {SONG_PART_KIND_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => addPart(option.value)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
                >
                  <Plus className="size-4" /> Thêm {option.label}
                </button>
              ))}
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              disabled={isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
              {isPending ? "Đang lưu..." : isEditMode ? "Lưu thay đổi" : "Lưu bài hát"}
            </button>
          </div>
        </div>

        {/* Cột phải: Trình xem Sheet nhạc PDF song song (khi có PDF) hoặc Tóm tắt & Soát lời bài hát */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div
            className={cn(
              "flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white",
              effectiveRightTab === "pdf" && activePdfUrl
                ? "lg:h-[calc(100vh-100px)]"
                : "lg:max-h-[calc(100vh-100px)]",
            )}
          >
            {/* Thanh tiêu đề / Chuyển tab của cột phải */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
              {hasPdf ? (
                <div className="inline-flex w-full rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setRightPanelTab("pdf")}
                    className={cn(
                      "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
                      effectiveRightTab === "pdf"
                        ? "bg-white text-violet-700 shadow-xs"
                        : "text-slate-600 hover:text-slate-900",
                    )}
                  >
                    <FileText className="size-3.5" />
                    Bản nhạc PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPanelTab("summary")}
                    className={cn(
                      "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
                      effectiveRightTab === "summary"
                        ? "bg-white text-violet-700 shadow-xs"
                        : "text-slate-600 hover:text-slate-900",
                    )}
                  >
                    <ListChecks className="size-3.5" />
                    Soát bài hát
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.2 text-[10px] font-bold",
                        effectiveRightTab === "summary"
                          ? "bg-violet-100 text-violet-700"
                          : "bg-slate-200/80 text-slate-600",
                      )}
                    >
                      {previewParts.length}
                    </span>
                  </button>
                </div>
              ) : (
                <>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <ListChecks className="size-4 text-violet-600" /> Tóm tắt &amp; Soát lời
                  </h2>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold",
                      isReadyToSave
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-500",
                    )}
                  >
                    {isReadyToSave ? (
                      <>
                        <CheckCircle2 className="size-3" /> Sẵn sàng lưu
                      </>
                    ) : (
                      "Đang soạn"
                    )}
                  </span>
                </>
              )}
            </div>

            {effectiveRightTab === "pdf" && activePdfUrl ? (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-800" title={activePdfName ?? undefined}>
                      {activePdfName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {selectedPdfFile
                        ? `Tệp mới (${formatPdfBytes(selectedPdfFile.size)}) · chưa lưu`
                        : "Bản nhạc PDF hiện tại"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsPdfExpanded(true)}
                      title="Phóng to xem bản nhạc"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
                    >
                      <Maximize2 className="size-3" /> Phóng to
                    </button>
                    <a
                      href={resolvedPdfBlobUrl ?? activePdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Mở PDF trong tab mới"
                      className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-violet-300 hover:text-violet-700"
                    >
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                </div>

                <PdfPreviewFrame
                  key={activePdfUrl}
                  src={activePdfUrl}
                  title={`Xem trước bản nhạc - ${activePdfName ?? "PDF"}`}
                  hashParams="toolbar=1&navpanes=0&view=FitH"
                  className="min-h-[480px] flex-1 lg:min-h-0"
                  onResolvedUrlChange={setResolvedPdfBlobUrl}
                />

                <div className="shrink-0 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-[11px] text-slate-500">
                  Gợi ý: Bạn có thể xem bản nhạc PDF và gõ lời bài hát cùng lúc ở hai cột.
                </div>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 sm:p-5">
                {/* 1. Thẻ tóm tắt bài hát (hiển thị tương tự trong Thư viện) */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-sm font-bold",
                          formattedPreviewTitle ? "text-slate-900" : "italic text-slate-400",
                        )}
                      >
                        {formattedPreviewTitle || "Chưa đặt tên bài hát"}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {formattedPreviewAuthor ? `Tác giả: ${formattedPreviewAuthor}` : "Chưa nhập tác giả"}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        isPublic ? "bg-violet-100/80 text-violet-700" : "bg-slate-200/80 text-slate-700",
                      )}
                    >
                      {isPublic ? <Globe className="size-3" /> : <Lock className="size-3" />}
                      {isPublic ? "Công khai" : "Riêng tư"}
                    </span>
                  </div>

                  {(categories.length > 0 || topics.length > 0) && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {categories.map((cat) => (
                        <span
                          key={cat}
                          className="rounded-full bg-violet-100/70 px-2 py-0.5 text-[11px] font-semibold text-violet-800"
                        >
                          {cat}
                        </span>
                      ))}
                      {topics.map((topic) => (
                        <span
                          key={topic}
                          className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/80"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  )}

                  {formattedPreviewNotes && (
                    <p className="mt-2.5 border-t border-slate-200/70 pt-2 text-[11px] leading-4.5 text-slate-500">
                      <strong className="font-semibold text-slate-600">Ghi chú:</strong> {formattedPreviewNotes}
                    </p>
                  )}
                </div>

                {/* 2. Checklist hoàn thiện nhanh */}
                <div className="flex flex-wrap gap-1.5">
                  <ChecklistBadge done={Boolean(formattedPreviewTitle)} label="Tên bài hát" />
                  <ChecklistBadge
                    done={previewParts.length > 0}
                    label={previewParts.length > 0 ? `${previewParts.length} phần lời` : "Lời bài hát"}
                  />
                  <ChecklistBadge done={hasPdf} label={hasPdf ? "Có PDF" : "PDF (tùy chọn)"} optional />
                </div>

                {/* 3. Xem trước lời sẽ hiển thị */}
                <div className="flex min-h-0 flex-1 flex-col border-t border-slate-100 pt-3.5">
                  <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">Xem trước lời sẽ hiển thị</span>
                    {previewParts.length > 0 && (
                      <span className="text-[11px] font-medium text-slate-400">
                        {previewParts.length} phần · {totalWordCount} từ
                      </span>
                    )}
                  </div>

                  {previewParts.length > 0 ? (
                    <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
                      {previewParts.map((part) => (
                        <div
                          key={part.id}
                          className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={cn(
                                "inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold",
                                SONG_PART_KIND_META[part.kind].badgeClass,
                              )}
                            >
                              {part.displayLabel}
                            </span>
                            <span className="text-[11px] text-slate-400">{part.wordCount} từ</span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{part.cleanLyrics}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
                      <div className="mx-auto mb-2.5 flex size-10 items-center justify-center rounded-xl bg-violet-100/80 text-violet-600">
                        <FileText className="size-5" />
                      </div>
                      <p className="text-xs font-bold text-slate-700">Chưa có nội dung để soát</p>
                      <p className="mt-1 text-[11px] leading-4.5 text-slate-500">
                        Gõ lời bài hát để xem trước cách hiển thị tại đây, hoặc đính kèm{" "}
                        <strong className="font-semibold text-slate-700">Bản nhạc PDF</strong> để vừa xem bản nhạc vừa
                        nhập lời.
                      </p>
                      <button
                        type="button"
                        onClick={() => pptxInputRef.current?.click()}
                        disabled={isPending || isImportingPptx}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-[11px] font-bold text-violet-700 transition hover:bg-violet-50 disabled:opacity-50"
                      >
                        {isImportingPptx ? <Loader2 className="size-3 animate-spin" /> : <FileUp className="size-3" />}
                        Nhập nhanh từ PowerPoint
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {pptxImportNotice && (
            <div
              role={pptxImportNotice.type === "error" ? "alert" : "status"}
              className={cn(
                "flex items-center justify-between gap-2.5 rounded-2xl border px-4 py-3 text-xs font-semibold",
                pptxImportNotice.type === "error"
                  ? "border-rose-200 bg-rose-50 text-rose-700"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800",
              )}
            >
              <span className="flex items-center gap-2">
                {pptxImportNotice.type === "error" ? (
                  <AlertCircle className="size-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="size-4 shrink-0" />
                )}
                <span>{pptxImportNotice.message}</span>
              </span>
              <button
                type="button"
                onClick={() => setPptxImportNotice(null)}
                aria-label="Đóng thông báo nhập PowerPoint"
                className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}

          {feedback?.status === "success" && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
              <h3 className="text-xs font-bold text-emerald-800">Trạng thái đã lưu</h3>
              <dl className="mt-3 space-y-2 text-xs">
                <SummaryRow label="Người tạo" value={feedback.song.createdByName || currentUserName || "Bạn"} />
                <SummaryRow label="Số lời" value={`${feedback.song.parts.length} phần`} />
                <SummaryRow label="Cập nhật lúc" value={feedback.updatedAtLabel} />
              </dl>
            </div>
          )}
        </aside>
      </div>

      {/* Modal phóng to xem Bản nhạc PDF */}
      {isPdfExpanded && activePdfUrl && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Xem phóng to ${activePdfName ?? "bản nhạc PDF"}`}
          onClick={() => setIsPdfExpanded(false)}
        >
          <div
            className="animate-modal-panel flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                  <FileText className="size-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-slate-900">{activePdfName}</h2>
                  <p className="text-[11px] text-slate-500">
                    {selectedPdfFile
                      ? `Tệp mới chọn (${formatPdfBytes(selectedPdfFile.size)}) · chưa lưu`
                      : "Bản nhạc PDF hiện tại"}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={resolvedPdfBlobUrl ?? activePdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
                >
                  <ExternalLink className="size-3.5" /> Mở tab mới
                </a>
                <button
                  type="button"
                  onClick={() => setIsPdfExpanded(false)}
                  aria-label="Đóng khung xem phóng to PDF"
                  className="rounded-xl p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <PdfPreviewFrame
              key={`expanded-${activePdfUrl}`}
              src={resolvedPdfBlobUrl ?? activePdfUrl}
              title={`Xem phóng to PDF - ${activePdfName ?? "Bản nhạc"}`}
              hashParams="toolbar=1&navpanes=0&view=FitH"
              className="flex-1"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function ChipGroup({
  label,
  hint,
  options,
  selected,
  onToggle,
}: {
  label: string;
  hint: string;
  options: readonly string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-bold text-slate-700">{label}</span>
        <span className="text-[11px] text-slate-400">{hint}</span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {options.map((option) => {
          const active = selected.includes(option);
          return (
            <button
              key={option}
              type="button"
              onClick={() => onToggle(option)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition",
                active
                  ? "border-violet-500 bg-violet-600 text-white shadow-xs"
                  : "border-slate-200 bg-white text-slate-600 hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700",
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ChecklistBadge({
  done,
  label,
  optional = false,
}: {
  done: boolean;
  label: string;
  optional?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
        done
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : optional
            ? "border-slate-200/80 bg-slate-50 text-slate-400"
            : "border-amber-200 bg-amber-50/70 text-amber-700",
      )}
    >
      {done ? <Check className="size-3" /> : <Circle className="size-2.5 opacity-60" />}
      {label}
    </span>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2 last:border-b-0 last:pb-0">
      <dt className="shrink-0 text-slate-400">{label}</dt>
      <dd className="text-right font-semibold text-slate-700">{value}</dd>
    </div>
  );
}
