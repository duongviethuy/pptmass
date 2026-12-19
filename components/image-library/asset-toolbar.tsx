"use client";

import {
  ArrowUpDown,
  ChevronRight,
  Globe,
  LayoutGrid,
  List,
  Lock,
  LockOpen,
  Menu,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";

import {
  DRIVE_DRAG_MIME,
  parseDriveDragPayload,
  type LibraryDateFilter,
  type LibraryFormatFilter,
  type LibraryLayoutMode,
  type LibrarySortId,
  type LibraryViewId,
  type LibraryVisibilityFilter,
  type SelectedFolderScope,
  type UserLibraryFolderItem,
} from "@/components/image-library/library-types";
import { CustomSelect } from "@/components/ui/custom-select";
import { cn } from "@/lib/utils";

const VIEW_TITLES: Record<LibraryViewId, string> = {
  all: "Tất cả",
  mine: "Kho của tôi",
  public: "Kho công khai",
  recent: "Gần đây (7 ngày)",
  favorites: "Yêu thích",
};

const VISIBILITY_LABELS: Record<Exclude<LibraryVisibilityFilter, "all">, string> = {
  private: "Riêng tư",
  public: "Công khai",
};

const DATE_LABELS: Record<Exclude<LibraryDateFilter, "all">, string> = {
  "7d": "7 ngày qua",
  "30d": "30 ngày qua",
};

/**
 * Thanh ngữ cảnh & công cụ gọn gàng theo nguyên tắc Progressive Disclosure:
 * - Dòng 1: Breadcrumb (hỗ trợ thả kéo để đưa lên cấp cha) + Tên khu vực/thư mục + số kết quả.
 * - Dòng 2: Ô tìm kiếm ưu tiên + Popover Bộ lọc nâng cao + Sắp xếp + Lưới/Danh sách + Làm mới.
 * - Dòng 3 (chỉ hiện khi có lọc): Các chip bộ lọc đang bật với nút xóa từng chip / xóa tất cả.
 */
export function AssetToolbar({
  activeView,
  selectedFolder,
  onSelectFolder,
  folders,
  visibleFolderCount,
  visibleImageCount,
  query,
  onQueryChange,
  formatFilter,
  onFormatChange,
  dateFilter,
  onDateChange,
  visibilityFilter,
  onVisibilityChange,
  onClearAllFilters,
  sortBy,
  onSortChange,
  layoutMode,
  onLayoutModeChange,
  isLoading,
  onRefresh,
  onOpenMobileSidebar,
  onRequestToggleCurrentFolderVisibility,
  onDropImagesToTarget,
  onDropFolderToTarget,
}: {
  activeView: LibraryViewId;
  selectedFolder: SelectedFolderScope;
  onSelectFolder: (folder: SelectedFolderScope) => void;
  folders: UserLibraryFolderItem[];
  visibleFolderCount: number;
  visibleImageCount: number;
  query: string;
  onQueryChange: (val: string) => void;
  formatFilter: LibraryFormatFilter;
  onFormatChange: (val: LibraryFormatFilter) => void;
  dateFilter: LibraryDateFilter;
  onDateChange: (val: LibraryDateFilter) => void;
  visibilityFilter: LibraryVisibilityFilter;
  onVisibilityChange: (val: LibraryVisibilityFilter) => void;
  onClearAllFilters: () => void;
  sortBy: LibrarySortId;
  onSortChange: (val: LibrarySortId) => void;
  layoutMode: LibraryLayoutMode;
  onLayoutModeChange: (mode: LibraryLayoutMode) => void;
  isLoading: boolean;
  onRefresh: () => void;
  onOpenMobileSidebar: () => void;
  onRequestToggleCurrentFolderVisibility?: (folder: UserLibraryFolderItem) => void;
  onDropImagesToTarget?: (imageIds: string[], targetFolderId: string | null) => void;
  onDropFolderToTarget?: (sourceFolderId: string, targetFolderId: string | null) => void;
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [dragOverCrumbKey, setDragOverCrumbKey] = useState<string | null>(null);
  const filterPopoverRef = useRef<HTMLDivElement>(null);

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

  const currentFolder = useMemo(
    () => (selectedFolder !== "all" ? folders.find((f) => f.id === selectedFolder) ?? null : null),
    [folders, selectedFolder],
  );

  const breadcrumbs = useMemo(() => {
    if (selectedFolder === "all") return [];
    const byId = new Map<string, UserLibraryFolderItem>(folders.map((f) => [f.id, f]));
    const chain: Array<{ id: string; name: string }> = [];
    let cursor: string | null = selectedFolder;
    let guard = 0;
    while (cursor && guard < 20) {
      const node: UserLibraryFolderItem | undefined = byId.get(cursor);
      if (!node) break;
      chain.unshift({ id: node.id, name: node.name });
      cursor = node.parentId;
      guard += 1;
    }
    return chain;
  }, [folders, selectedFolder]);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; onRemove: () => void }> = [];
    if (visibilityFilter !== "all") {
      chips.push({
        id: "visibility",
        label: `Quyền: ${VISIBILITY_LABELS[visibilityFilter]}`,
        onRemove: () => onVisibilityChange("all"),
      });
    }
    if (formatFilter !== "all") {
      chips.push({
        id: "format",
        label: `Định dạng: ${formatFilter}`,
        onRemove: () => onFormatChange("all"),
      });
    }
    if (dateFilter !== "all") {
      chips.push({
        id: "date",
        label: DATE_LABELS[dateFilter],
        onRemove: () => onDateChange("all"),
      });
    }
    return chips;
  }, [visibilityFilter, formatFilter, dateFilter, onVisibilityChange, onFormatChange, onDateChange]);

  const activeFilterCount = activeFilterChips.length;

  function handleCrumbDragOver(e: DragEvent, crumbKey: string) {
    if (!e.dataTransfer.types.includes(DRIVE_DRAG_MIME)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    if (dragOverCrumbKey !== crumbKey) setDragOverCrumbKey(crumbKey);
  }

  function handleCrumbDragLeave(crumbKey: string) {
    if (dragOverCrumbKey === crumbKey) setDragOverCrumbKey(null);
  }

  function handleCrumbDrop(e: DragEvent, targetFolderId: string | null) {
    const payload = parseDriveDragPayload(e.dataTransfer);
    setDragOverCrumbKey(null);
    if (!payload) return;
    e.preventDefault();
    e.stopPropagation();
    if (payload.kind === "images") {
      onDropImagesToTarget?.(payload.ids, targetFolderId);
    } else if (payload.kind === "folder" && payload.id !== targetFolderId) {
      onDropFolderToTarget?.(payload.id, targetFolderId);
    }
  }

  const summaryParts: string[] = [];
  if (visibleFolderCount > 0) summaryParts.push(`${visibleFolderCount} thư mục`);
  summaryParts.push(`${visibleImageCount} ảnh`);

  return (
    <div className="space-y-3">
      {/* Breadcrumb + Current Scope Title */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Mở danh mục"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
          >
            <Menu className="size-4.5" />
          </button>

          <div className="min-w-0">
            {breadcrumbs.length > 0 ? (
              <nav aria-label="Đường dẫn thư mục" className="flex flex-wrap items-center gap-1 text-sm">
                <button
                  type="button"
                  onClick={() => onSelectFolder("all")}
                  onDragOver={(e) => handleCrumbDragOver(e, "__all__")}
                  onDragLeave={() => handleCrumbDragLeave("__all__")}
                  onDrop={(e) => handleCrumbDrop(e, null)}
                  className={cn(
                    "rounded-lg px-1.5 py-0.5 font-medium transition",
                    dragOverCrumbKey === "__all__"
                      ? "bg-violet-600 text-white ring-2 ring-violet-300"
                      : "text-slate-500 hover:bg-slate-200/60 hover:text-slate-900",
                  )}
                >
                  {VIEW_TITLES[activeView]}
                </button>
                {breadcrumbs.map((crumb, idx) => {
                  const isLast = idx === breadcrumbs.length - 1;
                  return (
                    <span key={crumb.id} className="inline-flex items-center gap-1">
                      <ChevronRight className="size-3.5 text-slate-400" />
                      <button
                        type="button"
                        onClick={() => onSelectFolder(crumb.id)}
                        onDragOver={(e) => handleCrumbDragOver(e, crumb.id)}
                        onDragLeave={() => handleCrumbDragLeave(crumb.id)}
                        onDrop={(e) => handleCrumbDrop(e, crumb.id)}
                        className={cn(
                          "max-w-52 truncate rounded-lg px-1.5 py-0.5 transition",
                          dragOverCrumbKey === crumb.id
                            ? "bg-violet-600 font-bold text-white ring-2 ring-violet-300"
                            : isLast
                              ? "font-bold text-slate-900"
                              : "font-medium text-slate-500 hover:bg-slate-200/60 hover:text-slate-900",
                        )}
                      >
                        {crumb.name}
                      </button>
                    </span>
                  );
                })}
              </nav>
            ) : (
              <h2 className="truncate text-base font-bold text-slate-900">{VIEW_TITLES[activeView]}</h2>
            )}

            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{summaryParts.join(" · ")}</span>
              {currentFolder && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                    currentFolder.visibility === "public"
                      ? "bg-violet-100/80 text-violet-800"
                      : "bg-slate-200/70 text-slate-600",
                  )}
                >
                  {currentFolder.visibility === "public" ? (
                    <>
                      <Globe className="size-3" /> Công khai
                    </>
                  ) : (
                    <>
                      <Lock className="size-3" /> Riêng tư
                    </>
                  )}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Nút đổi quyền nhanh khi đang đứng trong thư mục gốc của Admin/Moderator */}
        {currentFolder?.canChangeVisibility && onRequestToggleCurrentFolderVisibility && (
          <button
            type="button"
            onClick={() => onRequestToggleCurrentFolderVisibility(currentFolder)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800"
          >
            {currentFolder.visibility === "public" ? (
              <>
                <Lock className="size-3.5" /> Chuyển sang Riêng tư
              </>
            ) : (
              <>
                <LockOpen className="size-3.5" /> Chia sẻ Công khai
              </>
            )}
          </button>
        )}
      </div>

      {/* Compact Search & Secondary Controls Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Search Input (Primary) */}
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Tìm ảnh hoặc thư mục theo tên..."
            aria-label="Tìm ảnh hoặc thư mục"
            className="h-10 w-full rounded-xl border border-slate-200/90 bg-white pr-9 pl-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange("")}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute top-1/2 right-2.5 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        {/* Filter Popover Button */}
        <div ref={filterPopoverRef} className="relative">
          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            aria-expanded={filterOpen}
            aria-haspopup="dialog"
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition",
              filterOpen || activeFilterCount > 0
                ? "border-violet-300 bg-violet-50 text-violet-800"
                : "border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50",
            )}
          >
            <SlidersHorizontal className="size-3.5" />
            <span>Bộ lọc</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex size-4.5 items-center justify-center rounded-full bg-violet-700 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          {filterOpen && (
            <div
              role="dialog"
              aria-label="Bộ lọc nâng cao"
              className="animate-modal-panel absolute right-0 z-30 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:w-80"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">Lọc hình ảnh</span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={onClearAllFilters}
                    className="text-xs font-semibold text-violet-700 hover:underline"
                  >
                    Đặt lại
                  </button>
                )}
              </div>

              <div className="space-y-3.5 text-xs">
                <div>
                  <p className="mb-1.5 font-semibold text-slate-600">Quyền hiển thị</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "all", label: "Tất cả" },
                        { id: "private", label: "Riêng tư" },
                        { id: "public", label: "Công khai" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onVisibilityChange(opt.id)}
                        className={cn(
                          "h-8 rounded-lg border font-medium transition",
                          visibilityFilter === opt.id
                            ? "border-violet-500 bg-violet-50 font-semibold text-violet-800"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 font-semibold text-slate-600">Định dạng tệp</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "all", label: "Tất cả" },
                        { id: "JPG", label: "JPG" },
                        { id: "PNG", label: "PNG" },
                        { id: "WEBP", label: "WebP" },
                        { id: "GIF", label: "GIF" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onFormatChange(opt.id)}
                        className={cn(
                          "h-8 rounded-lg border font-medium transition",
                          formatFilter === opt.id
                            ? "border-violet-500 bg-violet-50 font-semibold text-violet-800"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 font-semibold text-slate-600">Thời gian tải lên</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "all", label: "Mọi lúc" },
                        { id: "7d", label: "7 ngày" },
                        { id: "30d", label: "30 ngày" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onDateChange(opt.id)}
                        className={cn(
                          "h-8 rounded-lg border font-medium transition",
                          dateFilter === opt.id
                            ? "border-violet-500 bg-violet-50 font-semibold text-violet-800"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sort Select */}
        <CustomSelect
          value={sortBy}
          onChange={(val) => onSortChange(val as LibrarySortId)}
          ariaLabel="Sắp xếp theo"
          align="right"
          leadingIcon={<ArrowUpDown className="size-3.5" />}
          buttonClassName="h-10 min-w-[136px] border-slate-200/90 font-semibold text-slate-700 hover:bg-slate-50"
          options={[
            { value: "newest", label: "Mới nhất" },
            { value: "oldest", label: "Cũ nhất" },
            { value: "name_asc", label: "Tên A → Z" },
            { value: "name_desc", label: "Tên Z → A" },
            { value: "size_desc", label: "Dung lượng" },
          ]}
        />

        {/* View Mode Switcher */}
        <div
          role="group"
          aria-label="Chế độ hiển thị"
          className="inline-flex h-10 items-center rounded-xl border border-slate-200/90 bg-white p-1"
        >
          <button
            type="button"
            onClick={() => onLayoutModeChange("grid")}
            title="Xem dạng lưới"
            aria-label="Xem dạng lưới"
            aria-pressed={layoutMode === "grid"}
            className={cn(
              "inline-flex size-8 items-center justify-center rounded-lg transition",
              layoutMode === "grid" ? "bg-violet-100 text-violet-800" : "text-slate-500 hover:text-slate-800",
            )}
          >
            <LayoutGrid className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => onLayoutModeChange("list")}
            title="Xem dạng danh sách"
            aria-label="Xem dạng danh sách"
            aria-pressed={layoutMode === "list"}
            className={cn(
              "inline-flex size-8 items-center justify-center rounded-lg transition",
              layoutMode === "list" ? "bg-violet-100 text-violet-800" : "text-slate-500 hover:text-slate-800",
            )}
          >
            <List className="size-4" />
          </button>
        </div>

        {/* Refresh Button */}
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          title="Làm mới"
          aria-label="Làm mới danh sách"
          className="inline-flex size-10 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
        >
          <RefreshCw className={cn("size-4", isLoading && "animate-spin")} />
        </button>
      </div>

      {/* Active Filter Chips */}
      {activeFilterChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeFilterChips.map((chip) => (
            <span
              key={chip.id}
              className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 py-1 pr-1.5 pl-2.5 text-xs font-medium text-violet-800"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                aria-label={`Bỏ lọc ${chip.label}`}
                className="inline-flex size-4 items-center justify-center rounded-full hover:bg-violet-200/70"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={onClearAllFilters}
            className="px-2 py-1 text-xs font-semibold text-slate-500 hover:text-slate-900 hover:underline"
          >
            Xóa tất cả
          </button>
        </div>
      )}
    </div>
  );
}
