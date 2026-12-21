"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Globe,
  HardDrive,
  LayoutGrid,
  Library,
  List,
  Loader2,
  Lock,
  Maximize2,
  Menu,
  Music2,
  Pencil,
  Plus,
  Search,
  SearchX,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { adminModerateSong } from "@/app/admin/actions";
import { deleteSong } from "@/app/songs/actions";
import { PdfViewer } from "@/components/pdf-viewer";
import { CustomSelect } from "@/components/ui/custom-select";
import { extractFilenameFromDisposition, triggerBlobDownload } from "@/lib/format";
import type { Song } from "@/lib/pptmass-types";
import { SONG_CATEGORY_FILTERS, SONG_PART_KIND_META } from "@/lib/song-constants";
import { cn } from "@/lib/utils";

export type SongWithLabels = Song & {
  createdAtLabel: string;
  updatedAtLabel: string;
};

type ScopeFilter = "all" | "mine" | "public" | "private";
type SongSortId = "updated_desc" | "created_desc" | "title_asc" | "title_desc";
type SongLayoutMode = "grid" | "list";
type PdfFilter = "all" | "with_pdf";

const SCOPE_ITEMS: Array<{ id: ScopeFilter; label: string; icon: typeof HardDrive }> = [
  { id: "all", label: "Tất cả", icon: Library },
  { id: "mine", label: "Của tôi", icon: HardDrive },
  { id: "public", label: "Công khai", icon: Globe },
  { id: "private", label: "Riêng tư", icon: Lock },
];

const SCOPE_TITLES: Record<ScopeFilter, string> = {
  all: "Tất cả bài hát",
  mine: "Bài hát của tôi",
  public: "Bài hát công khai",
  private: "Bài hát riêng tư",
};

/**
 * Trang quản lý Thư viện bài hát được thiết kế đồng bộ với Thư viện hình ảnh (Kho ảnh):
 * - Header đồng bộ (Quay lại trang chủ, icon badge tím nhạt, tiêu đề + mô tả, nút chính bên phải).
 * - Split workspace 2 cột nền trắng: Sidebar danh mục (sticky desktop, drawer mobile) + vùng nội dung chính.
 * - Toolbar gọn với ô tìm kiếm, bộ lọc nâng cao dạng popover, sắp xếp, chuyển đổi Lưới/Danh sách và filter chips.
 * - Click bài hát mở Side-panel xem chi tiết bên phải (desktop) / fullscreen (mobile), hỗ trợ Escape và chuyển bài trước/sau.
 */
export default function SongLibrary({
  songs,
  currentUserId,
  canModerate = false,
  tableMissing,
  initialSelectedSongId,
}: {
  songs: SongWithLabels[];
  currentUserId?: string;
  canModerate?: boolean;
  tableMissing?: boolean;
  initialSelectedSongId?: string;
}) {
  const [songList, setSongList] = useState<SongWithLabels[]>(songs);
  const [scope, setScope] = useState<ScopeFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("Tất cả");
  const [pdfFilter, setPdfFilter] = useState<PdfFilter>("all");
  const [sortBy, setSortBy] = useState<SongSortId>("updated_desc");
  const [layoutMode, setLayoutMode] = useState<SongLayoutMode>("grid");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 180);
    return () => window.clearTimeout(timer);
  }, [query]);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterPopoverRef = useRef<HTMLDivElement>(null);

  // Chỉ tự mở panel chi tiết khi URL có ?id=...
  const [previewSongId, setPreviewSongId] = useState<string | null>(() => {
    if (initialSelectedSongId && songs.some((item) => item.id === initialSelectedSongId)) {
      return initialSelectedSongId;
    }
    return null;
  });

  const songCardRefs = useRef<Map<string, HTMLElement>>(new Map());

  useEffect(() => {
    if (!initialSelectedSongId) return;
    const el = songCardRefs.current.get(initialSelectedSongId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [initialSelectedSongId]);

  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFilterOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [filterOpen]);

  // Modal xóa bài hát (hỗ trợ 2 lựa chọn khi có PDF: tải về rồi mới xóa hoặc xóa luôn PDF)
  const [deleteTarget, setDeleteTarget] = useState<SongWithLabels | null>(null);
  const [deleteAction, setDeleteAction] = useState<"idle" | "downloading" | "deleting">("idle");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pdfFullscreen, setPdfFullscreen] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Chỉ giữ những bài do người dùng hiện tại thêm HOẶC có trạng thái công khai.
  const accessibleSongs = useMemo(
    () =>
      songList.filter((song) => {
        const isMine = Boolean(currentUserId && song.createdBy === currentUserId);
        const isPublic = song.isPublic !== false;
        return isMine || isPublic;
      }),
    [songList, currentUserId],
  );

  const scopeCounts = useMemo<Record<ScopeFilter, number>>(() => {
    let mine = 0;
    let pub = 0;
    let priv = 0;
    for (const song of accessibleSongs) {
      const isMine = Boolean(currentUserId && song.createdBy === currentUserId);
      const isPublic = song.isPublic !== false;
      if (isMine) mine += 1;
      if (isPublic) pub += 1;
      if (isMine && !isPublic) priv += 1;
    }
    return { all: accessibleSongs.length, mine, public: pub, private: priv };
  }, [accessibleSongs, currentUserId]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const cat of SONG_CATEGORY_FILTERS) map.set(cat, 0);
    for (const song of accessibleSongs) {
      map.set("Tất cả", (map.get("Tất cả") ?? 0) + 1);
      for (const cat of song.categories ?? []) {
        map.set(cat, (map.get(cat) ?? 0) + 1);
      }
    }
    return map;
  }, [accessibleSongs]);

  const filteredSongs = useMemo(() => {
    const keyword = debouncedQuery.toLocaleLowerCase("vi-VN");

    const list = accessibleSongs.filter((song) => {
      const isMine = Boolean(currentUserId && song.createdBy === currentUserId);
      const isPublic = song.isPublic !== false;

      if (scope === "mine" && !isMine) return false;
      if (scope === "public" && !isPublic) return false;
      if (scope === "private" && !(isMine && !isPublic)) return false;

      if (categoryFilter !== "Tất cả" && !(song.categories ?? []).includes(categoryFilter)) {
        return false;
      }

      if (pdfFilter === "with_pdf" && !song.pdfUrl) return false;

      if (!keyword) return true;

      const haystack = [
        song.title,
        song.author ?? "",
        song.notes ?? "",
        song.createdByName ?? "",
        ...(song.categories ?? []),
        ...(song.topics ?? []),
        ...song.parts.map((part) => part.lyrics),
      ]
        .join(" ")
        .toLocaleLowerCase("vi-VN");

      return haystack.includes(keyword);
    });

    list.sort((a, b) => {
      if (sortBy === "title_asc") return a.title.localeCompare(b.title, "vi");
      if (sortBy === "title_desc") return b.title.localeCompare(a.title, "vi");
      if (sortBy === "created_desc") return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
      return (b.updatedAt ?? b.createdAt ?? "").localeCompare(a.updatedAt ?? a.createdAt ?? "");
    });

    return list;
  }, [accessibleSongs, currentUserId, scope, categoryFilter, pdfFilter, debouncedQuery, sortBy]);

  const previewIndex = useMemo(() => {
    if (!previewSongId) return -1;
    return filteredSongs.findIndex((s) => s.id === previewSongId);
  }, [filteredSongs, previewSongId]);

  const previewSong = useMemo(() => {
    if (!previewSongId) return null;
    if (previewIndex >= 0) return filteredSongs[previewIndex] ?? null;
    return accessibleSongs.find((s) => s.id === previewSongId) ?? null;
  }, [filteredSongs, previewIndex, accessibleSongs, previewSongId]);

  // Phím tắt Escape / mũi tên trái phải cho panel chi tiết bài hát
  useEffect(() => {
    if (!previewSong || deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.key === "Escape") {
        setPreviewSongId(null);
      } else if (e.key === "ArrowLeft" && previewIndex > 0) {
        setPreviewSongId(filteredSongs[previewIndex - 1]?.id ?? null);
      } else if (e.key === "ArrowRight" && previewIndex >= 0 && previewIndex < filteredSongs.length - 1) {
        setPreviewSongId(filteredSongs[previewIndex + 1]?.id ?? null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewSong, deleteTarget, previewIndex, filteredSongs]);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; onRemove: () => void }> = [];
    if (categoryFilter !== "Tất cả") {
      chips.push({
        id: "category",
        label: `Phân loại: ${categoryFilter}`,
        onRemove: () => setCategoryFilter("Tất cả"),
      });
    }
    if (pdfFilter === "with_pdf") {
      chips.push({
        id: "pdf",
        label: "Có bản nhạc PDF",
        onRemove: () => setPdfFilter("all"),
      });
    }
    if (query.trim()) {
      chips.push({
        id: "query",
        label: `Từ khóa: "${query.trim()}"`,
        onRemove: () => setQuery(""),
      });
    }
    return chips;
  }, [categoryFilter, pdfFilter, query]);

  const activeAdvancedFilterCount = (pdfFilter !== "all" ? 1 : 0) + (categoryFilter !== "Tất cả" ? 1 : 0);

  function clearAllFilters() {
    setQuery("");
    setCategoryFilter("Tất cả");
    setPdfFilter("all");
  }

  const previewParts = previewSong?.parts ?? [];
  const isPreviewSongMine = Boolean(previewSong && currentUserId && previewSong.createdBy === currentUserId);
  const canModeratorDeletePreview = Boolean(
    previewSong && canModerate && !isPreviewSongMine && previewSong.isPublic !== false,
  );

  async function executeDelete(song: SongWithLabels, downloadFirst: boolean) {
    if (deleteAction !== "idle") return;
    setDeleteError(null);

    if (downloadFirst && song.pdfUrl) {
      setDeleteAction("downloading");
      try {
        const response = await fetch(`/api/download-song-pdf?id=${encodeURIComponent(song.id)}`);
        if (!response.ok) {
          const errJson = (await response.json().catch(() => null)) as { error?: string } | null;
          setDeleteError(errJson?.error ?? "Không thể tải bản nhạc PDF về máy. Bài hát chưa bị xóa.");
          setDeleteAction("idle");
          return;
        }

        const disposition = response.headers.get("Content-Disposition") ?? "";
        const fileName = extractFilenameFromDisposition(disposition, `${song.title}.pdf`);
        const blob = await response.blob();
        triggerBlobDownload(blob, fileName);
      } catch {
        setDeleteError("Lỗi kết nối khi tải bản nhạc PDF về máy. Bài hát chưa bị xóa.");
        setDeleteAction("idle");
        return;
      }
    }

    setDeleteAction("deleting");
    try {
      const isOwner = Boolean(currentUserId && song.createdBy === currentUserId);
      if (isOwner) {
        const result = await deleteSong(song.id);
        if (result.status === "deleted") {
          setSongList((prev) => prev.filter((item) => item.id !== song.id));
          if (previewSongId === song.id) setPreviewSongId(null);
          setDeleteTarget(null);
          setNotice(
            downloadFirst && song.pdfUrl
              ? `Đã tải bản nhạc PDF về máy và xóa bài hát "${song.title}".`
              : result.pdfDeleted
                ? `Đã xóa bài hát "${song.title}" cùng bản nhạc PDF đính kèm.`
                : `Đã xóa bài hát "${song.title}".`,
          );
        } else {
          setDeleteError(result.message);
        }
      } else if (canModerate) {
        const result = await adminModerateSong({
          songId: song.id,
          songTitle: song.title,
          action: "delete",
        });
        if (result.status === "success") {
          setSongList((prev) => prev.filter((item) => item.id !== song.id));
          if (previewSongId === song.id) setPreviewSongId(null);
          setDeleteTarget(null);
          setNotice(result.message);
        } else {
          setDeleteError(result.message);
        }
      }
    } finally {
      setDeleteAction("idle");
    }
  }

  const sidebarNav = (
    <nav aria-label="Danh mục thư viện bài hát" className="space-y-4">
      <div>
        <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Kho bài hát
        </p>
        <div className="space-y-1">
          {SCOPE_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = scope === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  setScope(item.id);
                  setMobileSidebarOpen(false);
                }}
                className={cn(
                  "flex min-h-10 w-full items-center justify-between gap-2.5 rounded-xl px-3 text-left text-[13px] font-medium transition",
                  active
                    ? "bg-violet-50 font-semibold text-violet-800 ring-1 ring-violet-200/80"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={cn(
                      "size-[18px] shrink-0",
                      active ? "text-violet-700" : "text-slate-400",
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                    active ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-500",
                  )}
                >
                  {scopeCounts[item.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-slate-100 pt-3.5">
        <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Phân loại
        </p>
        <div className="space-y-0.5">
          {SONG_CATEGORY_FILTERS.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat);
                  setMobileSidebarOpen(false);
                }}
                className={cn(
                  "flex min-h-9 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[13px] font-medium transition",
                  active
                    ? "bg-violet-50 font-semibold text-violet-800 ring-1 ring-violet-200/80"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                )}
              >
                <span className="truncate">{cat}</span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                    active ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-500",
                  )}
                >
                  {categoryCounts.get(cat) ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );

  return (
    <div className="relative mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Page Header — Synced with Image Library */}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900"
          >
            <ArrowLeft className="size-3.5" />
            Quay lại trang chủ
          </Link>
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
              <Library className="size-5" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Thư viện bài hát</h1>
              <p className="text-sm text-slate-500">
                Lưu trữ bài hát, bản nhạc PDF và lời ca để chèn nhanh khi soạn slide.
              </p>
            </div>
          </div>
        </div>

        <Link
          href="/songs/new"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-violet-800"
        >
          <Plus className="size-4" />
          <span>Tạo bài hát mới</span>
        </Link>
      </header>

      {/* Inline Feedback Toast */}
      {notice && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Đóng thông báo"
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {tableMissing && (
        <div role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
            <div className="text-xs leading-5">
              <p className="text-sm font-bold text-amber-900">Chưa thể mở thư viện bài hát</p>
              <p className="mt-1 text-amber-800">Chưa thể tải dữ liệu bài hát. Vui lòng thử lại sau.</p>
            </div>
          </div>
        </div>
      )}

      {/* Main Split Workspace: Padded White Sidebar + Padded White Content */}
      <div className="flex items-start gap-5">
        {/* Desktop Card Sidebar */}
        <aside className="hidden w-56 shrink-0 lg:block">
          <div className="sticky top-20 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
            {sidebarNav}
          </div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileSidebarOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Danh mục thư viện bài hát"
            className="animate-modal-backdrop fixed inset-0 z-50 flex bg-slate-950/45 backdrop-blur-2xs lg:hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileSidebarOpen(false);
            }}
          >
            <div className="flex h-full w-72 max-w-[84vw] flex-col bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3.5">
                <span className="text-sm font-bold text-slate-900">Danh mục</span>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Đóng danh mục"
                  className="inline-flex size-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3.5">{sidebarNav}</div>
            </div>
          </div>
        )}

        {/* Right Main Content Card */}
        <div className="min-w-0 flex-1 space-y-5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5">
          {/* Toolbar */}
          <div className="space-y-3">
            {/* Row 1: Context Heading & Count */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(true)}
                  aria-label="Mở danh mục"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 lg:hidden"
                >
                  <Menu className="size-4" />
                </button>
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <h2 className="truncate text-base font-bold text-slate-900">{SCOPE_TITLES[scope]}</h2>
                  {categoryFilter !== "Tất cả" && (
                    <>
                      <ChevronRight className="size-4 shrink-0 text-slate-300" />
                      <span className="truncate text-sm font-semibold text-violet-700">{categoryFilter}</span>
                    </>
                  )}
                  <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">
                    {filteredSongs.length} bài hát
                  </span>
                </div>
              </div>
            </div>

            {/* Row 2: Search + Filter Popover + Sort + Layout Toggle */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm tên bài, tác giả, lời hát..."
                  aria-label="Tìm kiếm bài hát"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-9 pl-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute top-1/2 right-2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              {/* Filter Popover */}
              <div ref={filterPopoverRef} className="relative">
                <button
                  type="button"
                  onClick={() => setFilterOpen((o) => !o)}
                  aria-expanded={filterOpen}
                  className={cn(
                    "inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition",
                    activeAdvancedFilterCount > 0 || filterOpen
                      ? "border-violet-300 bg-violet-50 text-violet-800"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  <SlidersHorizontal className="size-3.5" />
                  <span className="hidden sm:inline">Bộ lọc</span>
                  {activeAdvancedFilterCount > 0 && (
                    <span className="flex size-4.5 items-center justify-center rounded-full bg-violet-700 text-[10px] font-bold text-white tabular-nums">
                      {activeAdvancedFilterCount}
                    </span>
                  )}
                </button>

                {filterOpen && (
                  <div className="animate-modal-panel absolute right-0 z-30 mt-1.5 w-72 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xl">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="font-bold text-slate-900">Bộ lọc nâng cao</span>
                      {activeAdvancedFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setCategoryFilter("Tất cả");
                            setPdfFilter("all");
                          }}
                          className="font-semibold text-violet-700 hover:underline"
                        >
                          Đặt lại
                        </button>
                      )}
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label htmlFor="song-filter-category" className="mb-1 block font-semibold text-slate-600">
                          Phân loại
                        </label>
                        <CustomSelect
                          id="song-filter-category"
                          value={categoryFilter}
                          onChange={setCategoryFilter}
                          buttonClassName="h-9 bg-slate-50"
                          options={SONG_CATEGORY_FILTERS.map((cat) => ({ value: cat, label: cat }))}
                        />
                      </div>

                      <div>
                        <label htmlFor="song-filter-pdf" className="mb-1 block font-semibold text-slate-600">
                          Bản nhạc đính kèm
                        </label>
                        <CustomSelect
                          id="song-filter-pdf"
                          value={pdfFilter}
                          onChange={(val) => setPdfFilter(val as PdfFilter)}
                          buttonClassName="h-9 bg-slate-50"
                          options={[
                            { value: "all", label: "Tất cả bài hát" },
                            { value: "with_pdf", label: "Chỉ bài có bản nhạc PDF" },
                          ]}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Sort Select */}
              <CustomSelect
                value={sortBy}
                onChange={(val) => setSortBy(val as SongSortId)}
                ariaLabel="Sắp xếp bài hát"
                align="right"
                leadingIcon={<ArrowUpDown className="size-3.5" />}
                buttonClassName="h-10 min-w-[148px] font-semibold text-slate-700"
                options={[
                  { value: "updated_desc", label: "Mới cập nhật" },
                  { value: "created_desc", label: "Mới tạo" },
                  { value: "title_asc", label: "Tên A–Z" },
                  { value: "title_desc", label: "Tên Z–A" },
                ]}
              />

              {/* Grid / List Switch */}
              <div
                role="group"
                aria-label="Chế độ hiển thị"
                className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50/70 p-1"
              >
                <button
                  type="button"
                  onClick={() => setLayoutMode("grid")}
                  aria-label="Hiển thị dạng lưới"
                  aria-pressed={layoutMode === "grid"}
                  className={cn(
                    "inline-flex size-8 items-center justify-center rounded-lg transition",
                    layoutMode === "grid"
                      ? "bg-white text-violet-700 shadow-2xs"
                      : "text-slate-500 hover:text-slate-900",
                  )}
                >
                  <LayoutGrid className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLayoutMode("list")}
                  aria-label="Hiển thị dạng danh sách"
                  aria-pressed={layoutMode === "list"}
                  className={cn(
                    "inline-flex size-8 items-center justify-center rounded-lg transition",
                    layoutMode === "list"
                      ? "bg-white text-violet-700 shadow-2xs"
                      : "text-slate-500 hover:text-slate-900",
                  )}
                >
                  <List className="size-4" />
                </button>
              </div>
            </div>

            {/* Row 3: Active Filter Chips */}
            {activeFilterChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {activeFilterChips.map((chip) => (
                  <span
                    key={chip.id}
                    className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800"
                  >
                    <span>{chip.label}</span>
                    <button
                      type="button"
                      onClick={chip.onRemove}
                      aria-label={`Bỏ lọc ${chip.label}`}
                      className="rounded-full p-0.5 text-violet-600 hover:bg-violet-200/70"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-2 py-1 text-xs font-semibold text-slate-500 hover:text-slate-900 hover:underline"
                >
                  Xóa tất cả
                </button>
              </div>
            )}
          </div>

          {/* Empty State or Song Grid / List */}
          {filteredSongs.length === 0 ? (
            accessibleSongs.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300/90 bg-slate-50/40 px-6 py-14 text-center">
                <span className="flex size-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-700">
                  <Music2 className="size-7" />
                </span>
                <h3 className="mt-4 text-base font-bold text-slate-900">Bắt đầu xây dựng thư viện bài hát</h3>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                  Lưu lời bài hát và bản nhạc PDF tập trung để tìm nhanh và chèn vào bài trình chiếu.
                </p>
                <Link
                  href="/songs/new"
                  className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-700 px-5 text-xs font-bold text-white shadow-xs transition hover:bg-violet-800"
                >
                  <Plus className="size-4" /> Tạo bài hát đầu tiên
                </Link>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300/90 bg-slate-50/40 px-6 py-14 text-center">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <SearchX className="size-6" />
                </span>
                <h3 className="mt-3 text-sm font-bold text-slate-900">Không tìm thấy bài hát phù hợp</h3>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Thử đổi từ khóa tìm kiếm hoặc gỡ bớt bộ lọc đang bật.
                </p>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Xóa bộ lọc
                </button>
              </div>
            )
          ) : layoutMode === "list" ? (
            <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
              {filteredSongs.map((song) => {
                const selected = previewSong?.id === song.id;
                const isMine = Boolean(currentUserId && song.createdBy === currentUserId);
                const isPublic = song.isPublic !== false;
                const primaryCat = song.categories?.[0];

                return (
                  <button
                    key={song.id}
                    ref={(node) => {
                      if (node) songCardRefs.current.set(song.id, node);
                      else songCardRefs.current.delete(song.id);
                    }}
                    type="button"
                    onClick={() => setPreviewSongId(song.id)}
                    className={cn(
                      "flex w-full items-center gap-3 px-3.5 py-3 text-left transition first:rounded-t-2xl last:rounded-b-2xl",
                      selected ? "bg-violet-50/70" : "hover:bg-slate-50/80",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-xl",
                        song.pdfUrl ? "bg-rose-50 text-rose-600" : "bg-violet-50 text-violet-600",
                      )}
                    >
                      {song.pdfUrl ? <FileText className="size-4.5" /> : <Music2 className="size-4.5" />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900">{song.title}</span>
                        {isMine && (
                          <span
                            title="Bài hát của bạn"
                            className="inline-flex shrink-0 items-center text-violet-600"
                          >
                            <UserCheck className="size-3.5" />
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="truncate">{song.author || "Chưa rõ tác giả"}</span>
                        <span>· {song.parts.length} phần lời</span>
                        {primaryCat && (
                          <span className="hidden rounded-full bg-violet-50 px-2 py-0.2 text-[11px] font-medium text-violet-700 sm:inline">
                            {primaryCat}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5 text-xs text-slate-400">
                      <span className="hidden tabular-nums md:inline">{song.updatedAtLabel}</span>
                      <span
                        title={isPublic ? "Công khai" : "Riêng tư"}
                        aria-label={isPublic ? "Công khai" : "Riêng tư"}
                        className={cn(
                          "inline-flex items-center",
                          isPublic ? "text-violet-700" : "text-slate-400",
                        )}
                      >
                        {isPublic ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredSongs.map((song) => {
                const selected = previewSong?.id === song.id;
                const isMine = Boolean(currentUserId && song.createdBy === currentUserId);
                const isPublic = song.isPublic !== false;
                const categories = song.categories ?? [];
                const topics = song.topics ?? [];

                return (
                  <article
                    key={song.id}
                    ref={(node) => {
                      if (node) songCardRefs.current.set(song.id, node);
                      else songCardRefs.current.delete(song.id);
                    }}
                    className={cn(
                      "group flex flex-col rounded-2xl border bg-white transition",
                      selected
                        ? "border-violet-500 ring-2 ring-violet-500/20"
                        : "border-slate-200/80 hover:border-slate-300 hover:shadow-sm",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewSongId(song.id)}
                      className="flex flex-1 flex-col gap-3.5 p-4 text-left focus:outline-none sm:p-5"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className={cn(
                              "flex size-10 shrink-0 items-center justify-center rounded-xl transition",
                              song.pdfUrl
                                ? "bg-rose-50 text-rose-600 group-hover:bg-rose-100/80"
                                : "bg-violet-50 text-violet-700 group-hover:bg-violet-100/80",
                            )}
                          >
                            {song.pdfUrl ? <FileText className="size-5" /> : <Music2 className="size-5" />}
                          </span>
                          <div className="min-w-0">
                            <h3 className="line-clamp-1 text-sm font-bold text-slate-900 group-hover:text-violet-700">
                              {song.title}
                            </h3>
                            <p className="mt-0.5 truncate text-xs text-slate-500">
                              {song.author || "Chưa rõ tác giả"}
                            </p>
                          </div>
                        </div>

                        <span
                          title={isPublic ? "Công khai" : "Riêng tư"}
                          aria-label={isPublic ? "Công khai" : "Riêng tư"}
                          className={cn(
                            "mt-0.5 inline-flex shrink-0 items-center",
                            isPublic ? "text-violet-700" : "text-slate-400",
                          )}
                        >
                          {isPublic ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
                        </span>
                      </div>

                      {(categories.length > 0 || topics.length > 0) && (
                        <div className="flex flex-wrap gap-1.5">
                          {categories.slice(0, 2).map((cat) => (
                            <span
                              key={`c-${cat}`}
                              className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700"
                            >
                              {cat}
                            </span>
                          ))}
                          {topics.slice(0, 1).map((top) => (
                            <span
                              key={`t-${top}`}
                              className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800"
                            >
                              {top}
                            </span>
                          ))}
                          {categories.length + topics.length > 3 && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                              +{categories.length + topics.length - 3}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                        <span className="flex items-center gap-1.5 truncate">
                          <span>{song.parts.length} phần lời</span>
                          {song.pdfUrl && (
                            <span className="rounded bg-rose-50 px-1.5 py-0.2 font-semibold text-rose-700">
                              PDF
                            </span>
                          )}
                          {isMine && (
                            <span
                              title="Bài hát của bạn"
                              className="inline-flex items-center text-violet-700"
                            >
                              <UserCheck className="size-3" />
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 tabular-nums text-slate-400">
                          {song.updatedAtLabel.split(" · ")[1] ?? song.updatedAtLabel}
                        </span>
                      </div>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Side-panel (Desktop) / Fullscreen (Mobile) Song Preview Drawer */}
      {previewSong && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Chi tiết bài hát ${previewSong.title}`}
          className="animate-modal-backdrop fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewSongId(null);
          }}
        >
          <aside className="flex h-full w-full flex-col bg-white shadow-2xl sm:max-w-xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
                  <Music2 className="size-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-slate-900">{previewSong.title}</h3>
                  <p className="truncate text-xs text-slate-500">
                    {previewSong.author ? `Tác giả: ${previewSong.author}` : "Chưa rõ tác giả"} ·{" "}
                    {previewParts.length} phần lời
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {filteredSongs.length > 1 && previewIndex >= 0 && (
                  <div className="mr-1 hidden items-center gap-0.5 rounded-lg border border-slate-200 p-0.5 sm:flex">
                    <button
                      type="button"
                      disabled={previewIndex <= 0}
                      onClick={() => setPreviewSongId(filteredSongs[previewIndex - 1]?.id ?? null)}
                      aria-label="Bài trước"
                      className="inline-flex size-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                    >
                      <ChevronLeft className="size-4" />
                    </button>
                    <span className="px-1.5 text-[11px] font-semibold tabular-nums text-slate-500">
                      {previewIndex + 1}/{filteredSongs.length}
                    </span>
                    <button
                      type="button"
                      disabled={previewIndex >= filteredSongs.length - 1}
                      onClick={() => setPreviewSongId(filteredSongs[previewIndex + 1]?.id ?? null)}
                      aria-label="Bài tiếp theo"
                      className="inline-flex size-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                    >
                      <ChevronRight className="size-4" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setPreviewSongId(null)}
                  aria-label="Đóng chi tiết bài hát"
                  className="inline-flex size-9 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 sm:px-5">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold",
                    previewSong.isPublic !== false
                      ? "bg-violet-50 text-violet-700"
                      : "bg-slate-200/70 text-slate-700",
                  )}
                >
                  {previewSong.isPublic !== false ? <Globe className="size-3" /> : <Lock className="size-3" />}
                  {previewSong.isPublic !== false ? "Công khai" : "Riêng tư"}
                </span>
                {previewSong.createdByName && (
                  <span className="text-slate-500">· {previewSong.createdByName}</span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {isPreviewSongMine ? (
                  <>
                    <Link
                      href={`/songs/${previewSong.id}/edit`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <Pencil className="size-3.5" /> Sửa
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(previewSong);
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                    >
                      <Trash2 className="size-3.5" /> Xóa
                    </button>
                  </>
                ) : canModeratorDeletePreview ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(previewSong);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                  >
                    <Trash2 className="size-3.5" /> Xóa (Quản trị)
                  </button>
                ) : null}
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {/* Tags & Notes */}
              {((previewSong.categories?.length ?? 0) > 0 ||
                (previewSong.topics?.length ?? 0) > 0 ||
                previewSong.notes) && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(previewSong.categories ?? []).map((cat) => (
                      <span
                        key={`pc-${cat}`}
                        className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700"
                      >
                        {cat}
                      </span>
                    ))}
                    {(previewSong.topics ?? []).map((top) => (
                      <span
                        key={`pt-${top}`}
                        className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800"
                      >
                        {top}
                      </span>
                    ))}
                  </div>
                  {previewSong.notes && (
                    <p className="text-xs italic text-slate-500">Ghi chú: {previewSong.notes}</p>
                  )}
                </div>
              )}

              {/* PDF Preview */}
              {previewSong.pdfUrl && (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700">
                      <FileText className="size-3.5 shrink-0" /> Bản nhạc PDF
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPdfFullscreen(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50"
                      >
                        <Maximize2 className="size-3" /> Mở lớn
                      </button>
                      <a
                        href={`/api/download-song-pdf?id=${encodeURIComponent(previewSong.id)}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-700 transition hover:bg-violet-100"
                      >
                        <Download className="size-3" /> Tải về
                      </a>
                    </div>
                  </div>
                  <PdfViewer
                    key={`${previewSong.id}:${previewSong.pdfUrl}`}
                    src={`/api/download-song-pdf?id=${encodeURIComponent(previewSong.id)}&inline=1`}
                    title={`Bản nhạc PDF - ${previewSong.title}`}
                    hashParams="toolbar=0&navpanes=0&view=FitH"
                    className="h-[460px]"
                    fullscreen={pdfFullscreen}
                    onFullscreenChange={setPdfFullscreen}
                  />
                </div>
              )}

              {/* Lyrics Parts */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Lời bài hát ({previewParts.length} phần)
                </h4>
                {previewParts.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-6 text-center text-xs text-slate-400">
                    Bài hát này chưa có phần lời.
                  </p>
                ) : (
                  previewParts.map((part) => (
                    <div
                      key={part.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                    >
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold",
                          SONG_PART_KIND_META[part.kind].badgeClass ?? "bg-slate-100 text-slate-700",
                        )}
                      >
                        {part.label}
                      </span>
                      <p className="mt-1.5 whitespace-pre-line text-xs leading-5 text-slate-700">{part.lyrics}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="border-t border-slate-100 pt-3 text-[11px] text-slate-400">
                Tạo: {previewSong.createdAtLabel} · Cập nhật: {previewSong.updatedAtLabel}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Modal xác nhận xóa bài hát (khi có PDF: cho chọn Tải PDF về rồi xóa HOẶC Xóa luôn PDF) */}
      {deleteTarget && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-2xs"
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận xóa bài hát"
          onClick={(event) => {
            if (event.target === event.currentTarget && deleteAction === "idle") {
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
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Xóa bài hát</h2>
                  <p className="mt-0.5 text-xs text-slate-500">&ldquo;{deleteTarget.title}&rdquo;</p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleteAction !== "idle"}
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
              {deleteTarget.pdfUrl ? (
                <>
                  <p className="text-xs leading-5 text-slate-600">
                    Bài hát này có đính kèm một <strong>bản nhạc PDF</strong>. Bạn muốn xử lý bản nhạc này thế nào trước khi xóa?
                  </p>

                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={deleteAction !== "idle"}
                      onClick={() => void executeDelete(deleteTarget, true)}
                      className="flex w-full items-center gap-3 rounded-xl border border-violet-200 bg-violet-50/70 px-4 py-3 text-left transition hover:border-violet-400 hover:bg-violet-50 disabled:opacity-60"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-700 text-white">
                        {deleteAction === "downloading" ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Download className="size-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900">
                          {deleteAction === "downloading" ? "Đang tải bản nhạc về máy..." : "Tải bản nhạc về máy rồi mới xóa"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Lưu bản sao PDF về máy tính trước, sau đó xóa bài hát này khỏi thư viện.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={deleteAction !== "idle"}
                      onClick={() => void executeDelete(deleteTarget, false)}
                      className="flex w-full items-center gap-3 rounded-xl border border-rose-200 bg-rose-50/60 px-4 py-3 text-left transition hover:border-rose-400 hover:bg-rose-50 disabled:opacity-60"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white">
                        {deleteAction === "deleting" ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Trash2 className="size-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-rose-900">
                          {deleteAction === "deleting" ? "Đang xóa bài hát..." : "Xóa luôn bài hát và bản nhạc PDF"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-rose-700/80">
                          Tệp này sẽ bị xóa vĩnh viễn khỏi thư viện.
                        </p>
                      </div>
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs leading-5 text-slate-600">
                  Bạn có chắc muốn xóa bài hát <strong>{deleteTarget.title}</strong>? Không thể khôi phục sau khi xóa.
                </p>
              )}

              {deleteError && (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                  <span>{deleteError}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={deleteAction !== "idle"}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError(null);
                }}
                className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Hủy
              </button>
              {!deleteTarget.pdfUrl && (
                <button
                  type="button"
                  disabled={deleteAction !== "idle"}
                  onClick={() => void executeDelete(deleteTarget, false)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-60"
                >
                  {deleteAction === "deleting" ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                  {deleteAction === "deleting" ? "Đang xóa..." : "Xóa bài hát"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
