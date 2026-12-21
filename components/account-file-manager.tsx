"use client";

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Music2,
  Presentation,
  Search,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { cleanupOrphanedFiles, deleteUploadedFile } from "@/app/account/actions";
import { PdfViewer } from "@/components/pdf-viewer";
import { CustomSelect } from "@/components/ui/custom-select";
import type { AccountQuotaSummary, ManagedUploadedFile } from "@/lib/account";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

export { formatFileSize };

type FileFilter = "all" | "image" | "pdf" | "orphaned";
type FileSort = "newest" | "largest" | "name";

export function AccountFileManager({
  files,
  quota = null,
  storageConfigured,
  onFilesChange,
}: {
  files: ManagedUploadedFile[];
  quota?: AccountQuotaSummary | null;
  storageConfigured: boolean;
  onFilesChange: (nextFiles: ManagedUploadedFile[]) => void;
}) {
  const [filter, setFilter] = useState<FileFilter>("all");
  const [sortBy, setSortBy] = useState<FileSort>("newest");
  const [query, setQuery] = useState("");

  const [previewFile, setPreviewFile] = useState<ManagedUploadedFile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedUploadedFile | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [showCleanupModal, setShowCleanupModal] = useState(false);
  const [isCleaning, setIsCleaning] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const summary = useMemo(() => {
    let imageCount = 0;
    let pdfCount = 0;
    let orphanedCount = 0;
    let totalBytes = 0;
    let imageBytes = 0;
    let pdfBytes = 0;
    let orphanedBytes = 0;
    let savedBytes = 0;
    let largestBytes = 0;

    for (const f of files) {
      totalBytes += f.sizeBytes;
      savedBytes += f.savedBytes ?? 0;
      if (f.sizeBytes > largestBytes) largestBytes = f.sizeBytes;
      if (f.kind === "pdf") {
        pdfCount += 1;
        pdfBytes += f.sizeBytes;
      } else {
        imageCount += 1;
        imageBytes += f.sizeBytes;
      }
      if (f.isOrphaned) {
        orphanedCount += 1;
        orphanedBytes += f.sizeBytes;
      }
    }

    return {
      totalCount: files.length,
      imageCount,
      pdfCount,
      orphanedCount,
      totalBytes,
      imageBytes,
      pdfBytes,
      orphanedBytes,
      savedBytes,
      largestBytes,
    };
  }, [files]);

  const effectiveQuotaBytes = quota?.userQuotaBytes ?? 0;
  const effectivePercent =
    effectiveQuotaBytes > 0
      ? Math.min(100, Math.round((summary.totalBytes / effectiveQuotaBytes) * 1000) / 10)
      : 0;
  const remainingBytes = effectiveQuotaBytes > 0 ? Math.max(0, effectiveQuotaBytes - summary.totalBytes) : 0;
  const quotaBarTone =
    effectivePercent >= 95
      ? "bg-rose-600"
      : effectivePercent >= 85
        ? "bg-amber-500"
        : effectivePercent >= 70
          ? "bg-sky-500"
          : "bg-violet-600";

  const filteredFiles = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase("vi-VN");
    const matched = files.filter((file) => {
      if (filter === "image" && file.kind !== "image") return false;
      if (filter === "pdf" && file.kind !== "pdf") return false;
      if (filter === "orphaned" && !file.isOrphaned) return false;
      if (!keyword) return true;

      const haystack = [file.fileName, file.extension, ...file.linkedTo.map((l) => l.title)]
        .join(" ")
        .toLocaleLowerCase("vi-VN");
      return haystack.includes(keyword);
    });

    return [...matched].sort((a, b) => {
      if (sortBy === "largest") return b.sizeBytes - a.sizeBytes;
      if (sortBy === "name") return a.fileName.localeCompare(b.fileName, "vi-VN", { sensitivity: "base" });
      return b.lastChanged.localeCompare(a.lastChanged);
    });
  }, [files, filter, sortBy, query]);

  async function handleConfirmDelete(file: ManagedUploadedFile) {
    if (isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    setFeedback(null);

    try {
      const result = await deleteUploadedFile(file.objectPath);
      if (result.status === "deleted") {
        onFilesChange(files.filter((item) => item.objectPath !== file.objectPath));
        setDeleteTarget(null);
        setFeedback({
          type: "success",
          message:
            result.unlinkedCount > 0
              ? `Đã xóa tệp "${file.fileName}" và gỡ khỏi ${result.unlinkedCount} nơi đang sử dụng.`
              : `Đã xóa vĩnh viễn tệp "${file.fileName}".`,
        });
      } else {
        setDeleteError(result.message);
      }
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleCleanupOrphans() {
    if (isCleaning) return;
    const orphanPaths = files.filter((f) => f.isOrphaned).map((f) => f.objectPath);
    if (orphanPaths.length === 0) {
      setShowCleanupModal(false);
      return;
    }

    setIsCleaning(true);
    setFeedback(null);
    try {
      const result = await cleanupOrphanedFiles(orphanPaths);
      if (result.status === "cleaned") {
        const deletedSet = new Set(result.deletedPaths);
        onFilesChange(files.filter((item) => !deletedSet.has(item.objectPath)));
        setShowCleanupModal(false);
        setFeedback({
          type: "success",
          message:
            result.deletedPaths.length > 0
              ? `Đã dọn sạch ${result.deletedPaths.length} tệp chưa sử dụng.`
              : "Không có tệp nào cần dọn.",
        });
      } else {
        setShowCleanupModal(false);
        setFeedback({ type: "error", message: result.message });
      }
    } finally {
      setIsCleaning(false);
    }
  }

  const imageRatio = summary.totalBytes > 0 ? Math.round((summary.imageBytes / summary.totalBytes) * 100) : 0;
  const pdfRatio = summary.totalBytes > 0 ? 100 - imageRatio : 0;

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold",
            feedback.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-900",
          )}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "error" ? (
              <AlertCircle className="size-4 shrink-0 text-rose-600" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
            )}
            {feedback.message}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className={cn("font-bold hover:underline", feedback.type === "error" ? "text-rose-700" : "text-emerald-700")}
          >
            Đóng
          </button>
        </div>
      )}

      {!storageConfigured && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">Chưa thể mở kho tệp</p>
            <p className="mt-0.5 text-amber-800">
              Chưa thể hiển thị danh sách ảnh và bản nhạc PDF. Vui lòng thử lại sau.
            </p>
          </div>
        </div>
      )}

      {/* Thống kê tổng dung lượng & phân bổ tệp */}
      <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white">
              <HardDrive className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Kho tệp đã tải lên</h2>
              <p className="text-xs text-slate-500">
                Tổng cộng <strong className="text-slate-800">{summary.totalCount} tệp</strong> ·{" "}
                <strong className="text-slate-800">{formatFileSize(summary.totalBytes)}</strong>
                {effectiveQuotaBytes > 0 ? (
                  <>
                    {" "}/ <strong className="text-slate-800">{formatFileSize(effectiveQuotaBytes)}</strong> (còn{" "}
                    <strong className="text-emerald-700">{formatFileSize(remainingBytes)}</strong>)
                  </>
                ) : (
                  " đã sử dụng"
                )}
              </p>
            </div>
          </div>

          {summary.orphanedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowCleanupModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
            >
              <Sparkles className="size-3.5 text-amber-600" />
              Dọn {summary.orphanedCount} tệp chưa dùng ({formatFileSize(summary.orphanedBytes)})
            </button>
          )}
        </div>

        {/* Thanh hạn mức lưu trữ (chỉ hiện khi có snapshot quota từ server) */}
        {effectiveQuotaBytes > 0 && (
          <div className="mt-4 rounded-lg border border-slate-200/80 bg-slate-50/70 p-3">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">
                Mức sử dụng hạn mức ({effectivePercent}%)
              </span>
              <span className="text-slate-500">
                {effectivePercent >= 95
                  ? "Sắp hết dung lượng — hãy dọn tệp cũ hoặc liên hệ Admin."
                  : effectivePercent >= 85
                    ? "Cảnh báo: đã dùng hơn 85% hạn mức."
                    : effectivePercent >= 70
                      ? "Lưu ý: đã dùng hơn 70% hạn mức."
                      : "Dung lượng trong ngưỡng an toàn."}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                style={{ width: `${Math.max(effectivePercent > 0 ? 2 : 0, effectivePercent)}%` }}
                className={cn("h-full transition-all", quotaBarTone)}
              />
            </div>
          </div>
        )}

        {/* Thanh phân bổ dung lượng */}
        <div className="mt-4">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            {summary.imageBytes > 0 && (
              <div
                style={{ width: `${Math.max(4, imageRatio)}%` }}
                className="bg-violet-600 transition-all"
                title={`Hình ảnh: ${formatFileSize(summary.imageBytes)}`}
              />
            )}
            {summary.pdfBytes > 0 && (
              <div
                style={{ width: `${Math.max(4, pdfRatio)}%` }}
                className="bg-rose-500 transition-all"
                title={`Bản nhạc PDF: ${formatFileSize(summary.pdfBytes)}`}
              />
            )}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <div className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/60 px-3 py-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <span className="size-2.5 rounded-sm bg-violet-600" /> Hình ảnh ({summary.imageCount})
              </span>
              <span className="text-xs font-bold text-slate-900">{formatFileSize(summary.imageBytes)}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/60 px-3 py-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <span className="size-2.5 rounded-sm bg-rose-500" /> Bản nhạc PDF ({summary.pdfCount})
              </span>
              <span className="text-xs font-bold text-slate-900">{formatFileSize(summary.pdfBytes)}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/60 px-3 py-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <span className="size-2.5 rounded-sm bg-amber-500" /> Chưa dùng ({summary.orphanedCount})
              </span>
              <span className="text-xs font-bold text-slate-900">{formatFileSize(summary.orphanedBytes)}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/60 px-3 py-2">
              <span className="text-xs font-semibold text-slate-700">Tệp lớn nhất</span>
              <span className="text-xs font-bold text-slate-900">{formatFileSize(summary.largestBytes)}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-emerald-50/60 px-3 py-2">
              <span className="text-xs font-semibold text-emerald-800">Tiết kiệm nhờ nén</span>
              <span className="text-xs font-bold text-emerald-700">
                {formatFileSize(Math.max(summary.savedBytes, quota?.userSavedBytes ?? 0))}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bộ lọc, tìm kiếm & sắp xếp */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-white p-4 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-100/80 p-1">
          {(
            [
              { id: "all", label: `Tất cả (${summary.totalCount})` },
              { id: "image", label: `Hình ảnh (${summary.imageCount})` },
              { id: "pdf", label: `Bản nhạc PDF (${summary.pdfCount})` },
              { id: "orphaned", label: `Chưa sử dụng (${summary.orphanedCount})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-semibold transition",
                  active ? "bg-white text-violet-700 shadow-2xs" : "text-slate-600 hover:text-slate-900",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[240px] flex-1 sm:w-72">
            <Search className="absolute top-2.5 left-3 size-3.5 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm tên tệp, bài lễ, bài hát..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pr-3 pl-8 text-xs outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
            />
          </div>

          <CustomSelect
            value={sortBy}
            ariaLabel="Sắp xếp tệp tin"
            align="right"
            onChange={(val) => setSortBy(val as FileSort)}
            className="min-w-[148px]"
            buttonClassName="h-8.5 rounded-lg font-semibold text-slate-700"
            options={[
              { value: "newest", label: "Mới tải lên" },
              { value: "largest", label: "Dung lượng lớn nhất" },
              { value: "name", label: "Tên tệp (A–Z)" },
            ]}
          />
        </div>
      </div>

      {/* Danh sách tệp tin */}
      {filteredFiles.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center">
          <span className="flex size-11 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
            <FolderOpen className="size-5" />
          </span>
          <p className="mt-3 text-sm font-bold text-slate-800">
            {files.length === 0 ? "Bạn chưa tải lên tệp tin nào" : "Không tìm thấy tệp tin phù hợp"}
          </p>
          <p className="mt-1 max-w-md text-xs leading-5 text-slate-500">
            {files.length === 0
              ? "Hình ảnh trong các bài trình chiếu, slide nhỏ đã lưu và bản nhạc PDF bạn tải lên sẽ xuất hiện tại đây."
              : "Thử đổi bộ lọc hoặc từ khóa tìm kiếm khác."}
          </p>
        </div>
      ) : (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredFiles.map((file) => {
            const downloadHref = `/api/account/download-file?path=${encodeURIComponent(file.objectPath)}`;
            return (
              <article
                key={file.objectPath}
                className="group flex flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs transition hover:border-violet-300 hover:shadow-sm"
              >
                {/* Khu vực xem trước */}
                {file.kind === "image" ? (
                  <button
                    type="button"
                    onClick={() => setPreviewFile(file)}
                    className="relative block aspect-[4/3] w-full overflow-hidden border-b border-slate-100 bg-white text-left"
                    title="Bấm để xem ảnh lớn"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={file.publicUrl}
                      alt={file.fileName}
                      loading="lazy"
                      className="h-full w-full object-contain p-1 transition duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="absolute top-2 left-2 flex items-center gap-1">
                      <span className="rounded bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                        {file.extension}
                      </span>
                      <span className="rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                        {formatFileSize(file.sizeBytes)}
                      </span>
                    </div>
                    <span className="absolute right-2 bottom-2 flex size-7 items-center justify-center rounded-lg bg-slate-900/70 text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100">
                      <Eye className="size-3.5" />
                    </span>
                  </button>
                ) : (
                  (() => {
                    const linkedSong = file.linkedTo.find((l) => l.kind === "song");
                    return (
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden border-b border-slate-100 bg-white text-left"
                        title="Bấm để xem trước bản nhạc PDF"
                      >
                        <div className="flex flex-col items-center gap-1.5 px-4 text-center text-rose-500">
                          <span className="flex size-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                            <FileText className="size-6" />
                          </span>
                          <span className="line-clamp-1 text-xs font-semibold text-slate-700">
                            {linkedSong ? linkedSong.title : "Bản nhạc PDF"}
                          </span>
                          <span className="text-[11px] text-slate-400">Bấm để xem trước</span>
                        </div>
                        <div className="absolute top-2 left-2 flex items-center gap-1">
                          <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                            PDF
                          </span>
                          <span className="rounded bg-slate-900/75 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                            {formatFileSize(file.sizeBytes)}
                          </span>
                        </div>
                        <span className="absolute right-2 bottom-2 flex size-7 items-center justify-center rounded-lg bg-slate-900/75 text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100">
                          <Eye className="size-3.5" />
                        </span>
                      </button>
                    );
                  })()
                )}

                {/* Thông tin & liên kết */}
                <div className="flex flex-1 flex-col p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-xs font-bold text-slate-900" title={file.fileName}>
                      {file.fileName}
                    </p>
                    <span className="shrink-0 text-[10px] font-medium text-slate-400">{file.lastChangedLabel}</span>
                  </div>

                  {/* Nguồn đang sử dụng tệp */}
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    {file.isOrphaned ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <AlertTriangle className="size-3 shrink-0" /> Chưa sử dụng
                      </span>
                    ) : (
                      file.linkedTo.map((link) => {
                        const LinkIcon =
                          link.kind === "slide"
                            ? Presentation
                            : link.kind === "song"
                              ? Music2
                              : link.kind === "avatar"
                                ? User
                                : link.kind === "library"
                                  ? ImageIcon
                                  : Layers;
                        const prefix =
                          link.kind === "slide"
                            ? "Bài trình chiếu"
                            : link.kind === "song"
                              ? "Bài hát"
                              : link.kind === "avatar"
                                ? "Hồ sơ"
                                : link.kind === "library"
                                  ? "Kho ảnh"
                                  : "Slide nhỏ đã lưu";
                        const displayLabel =
                          link.kind === "library" ? "Kho ảnh" : `${prefix}: ${link.title}`;
                        return (
                          <Link
                            key={`${link.kind}-${link.id}`}
                            href={link.href}
                            className="inline-flex max-w-full items-center gap-1 rounded-md border border-violet-200/80 bg-violet-50/70 px-2 py-0.5 text-[11px] font-semibold text-violet-700 transition hover:bg-violet-100"
                            title={displayLabel}
                          >
                            <LinkIcon className="size-3 shrink-0" />
                            <span className="truncate">{displayLabel}</span>
                          </Link>
                        );
                      })
                    )}
                  </div>

                  {/* Thanh nút thao tác */}
                  <div className="mt-auto flex items-center gap-1.5 border-t border-slate-100 pt-3">
                    {file.kind === "image" ? (
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
                      >
                        <ImageIcon className="size-3.5" /> Xem ảnh
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPreviewFile(file)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <FileText className="size-3.5" /> Xem bản nhạc
                      </button>
                    )}

                    <a
                      href={downloadHref}
                      title="Tải tệp về máy"
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
                    >
                      <Download className="size-3.5" />
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(file);
                      }}
                      title="Xóa tệp tin này"
                      aria-label={`Xóa tệp ${file.fileName}`}
                      className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-600 transition hover:bg-rose-50"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox xem trước trực tiếp (hỗ trợ cả Hình ảnh lẫn Bản nhạc PDF) */}
      {previewFile && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Xem trước ${previewFile.fileName}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) setPreviewFile(null);
          }}
        >
          <div className="animate-modal-panel flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{previewFile.fileName}</p>
                <p className="text-[11px] text-slate-400">
                  {previewFile.kind === "pdf" ? "Bản nhạc PDF" : previewFile.extension} ·{" "}
                  {formatFileSize(previewFile.sizeBytes)} · {previewFile.lastChangedLabel}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={previewFile.publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
                >
                  <ExternalLink className="size-3.5" /> Mở tab mới
                </a>
                <a
                  href={`/api/account/download-file?path=${encodeURIComponent(previewFile.objectPath)}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-violet-500"
                >
                  <Download className="size-3.5" /> Tải về
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  aria-label="Đóng xem trước"
                  className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
            {previewFile.kind === "image" ? (
              <div className="flex flex-1 items-center justify-center overflow-auto bg-black/40 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewFile.publicUrl}
                  alt={previewFile.fileName}
                  className="max-h-[76vh] max-w-full rounded-lg object-contain"
                />
              </div>
            ) : (
              (() => {
                const linkedSong = previewFile.linkedTo.find((l) => l.kind === "song");
                return linkedSong ? (
                  <PdfViewer
                    key={previewFile.objectPath}
                    src={`/api/download-song-pdf?id=${encodeURIComponent(linkedSong.id)}&inline=1`}
                    title={`Bản nhạc PDF - ${previewFile.fileName}`}
                    className="h-[78vh] w-full"
                  />
                ) : (
                  <div className="flex h-[50vh] flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center">
                    <FileText className="size-10 text-rose-500" />
                    <p className="text-sm font-bold text-slate-900">{previewFile.fileName}</p>
                    <p className="text-xs text-slate-500">
                      Tệp PDF này chưa gắn với bài hát nào. Bạn có thể tải về máy để xem.
                    </p>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* Modal xác nhận xóa 1 tệp tin */}
      {deleteTarget && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận xóa tệp tin"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isDeleting) {
              setDeleteTarget(null);
              setDeleteError(null);
            }
          }}
        >
          <div className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                  <Trash2 className="size-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900">Xóa tệp tin</h3>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{deleteTarget.fileName}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError(null);
                }}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-5">
              {deleteTarget.linkedTo.length > 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                  <p className="flex items-center gap-1.5 font-bold">
                    <Link2 className="size-3.5 shrink-0 text-amber-600" />
                    Tệp này đang được dùng trong {deleteTarget.linkedTo.length} nơi:
                  </p>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-amber-800">
                    {deleteTarget.linkedTo.map((link) => (
                      <li key={`${link.kind}-${link.id}`}>{link.title}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] text-amber-800">
                    Nếu tiếp tục xóa, tệp sẽ được tự động gỡ khỏi những nơi trên để không bị lỗi hiển thị.
                  </p>
                </div>
              ) : (
                <p className="text-xs leading-5 text-slate-600">
                  Tệp này hiện chưa được dùng trong bài trình chiếu, slide nhỏ đã lưu, kho ảnh hay bài hát nào. Xóa vĩnh viễn để giải phóng{" "}
                  <strong>{formatFileSize(deleteTarget.sizeBytes)}</strong> dung lượng lưu trữ?
                </p>
              )}

              {deleteError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{deleteError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => {
                    setDeleteTarget(null);
                    setDeleteError(null);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDelete(deleteTarget)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-60"
                >
                  {isDeleting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                  {isDeleting ? "Đang xóa..." : "Xóa"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal dọn hàng loạt tệp chưa sử dụng */}
      {showCleanupModal && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận dọn tệp chưa sử dụng"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isCleaning) setShowCleanupModal(false);
          }}
        >
          <div className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <Sparkles className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Dọn tệp chưa sử dụng</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {summary.orphanedCount} tệp · {formatFileSize(summary.orphanedBytes)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isCleaning}
                onClick={() => setShowCleanupModal(false)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <p className="text-xs leading-5 text-slate-600">
                Hệ thống sẽ kiểm tra lại lần cuối và xóa vĩnh viễn{" "}
                <strong>{summary.orphanedCount} tệp</strong> hiện không còn dùng trong bất kỳ bài trình chiếu, slide nhỏ đã lưu, kho ảnh
                hay bài hát nào của bạn.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isCleaning}
                  onClick={() => setShowCleanupModal(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isCleaning}
                  onClick={() => void handleCleanupOrphans()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-700 disabled:opacity-60"
                >
                  {isCleaning ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                  {isCleaning ? "Đang dọn dẹp..." : "Dọn sạch ngay"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
