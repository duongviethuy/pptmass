"use client";

import {
  AlertTriangle,
  CheckSquare,
  ChevronRight,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Globe,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  LockOpen,
  RefreshCw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useState, type DragEvent } from "react";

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
import { cn } from "@/lib/utils";

const VIEW_TITLES: Record<LibraryViewId, string> = {
  all: "Tất cả tài nguyên",
  mine: "Ảnh của tôi",
  public: "Ảnh công khai",
  recent: "Tải lên gần đây (7 ngày)",
  favorites: "Ảnh yêu thích",
};

export function AssetToolbar({
  activeView,
  selectedFolder,
  onSelectFolder,
  folders,
  foldersReady,
  filteredCount,
  totalCount,
  query,
  onQueryChange,
  formatFilter,
  onFormatChange,
  dateFilter,
  onDateChange,
  visibilityFilter,
  onVisibilityChange,
  sortBy,
  onSortChange,
  layoutMode,
  onLayoutModeChange,
  isLoading,
  onRefresh,
  onOpenUpload,
  onOpenCreateFolder,
  onRequestToggleCurrentFolderVisibility,
  onOpenMobileSidebar,
  isSelectionMode,
  onToggleSelectionMode,
  selectedCount,
  selectableVisibleCount,
  onSelectAllVisible,
  onClearSelection,
  onBulkMove,
  onBulkFavorite,
  onBulkDelete,
  onDropImagesToTarget,
  onDropFolderToTarget,
}: {
  activeView: LibraryViewId;
  selectedFolder: SelectedFolderScope;
  onSelectFolder: (folder: SelectedFolderScope) => void;
  folders: UserLibraryFolderItem[];
  foldersReady: boolean;
  filteredCount: number;
  totalCount: number;
  query: string;
  onQueryChange: (val: string) => void;
  formatFilter: LibraryFormatFilter;
  onFormatChange: (val: LibraryFormatFilter) => void;
  dateFilter: LibraryDateFilter;
  onDateChange: (val: LibraryDateFilter) => void;
  visibilityFilter: LibraryVisibilityFilter;
  onVisibilityChange: (val: LibraryVisibilityFilter) => void;
  sortBy: LibrarySortId;
  onSortChange: (val: LibrarySortId) => void;
  layoutMode: LibraryLayoutMode;
  onLayoutModeChange: (mode: LibraryLayoutMode) => void;
  isLoading: boolean;
  onRefresh: () => void;
  onOpenUpload: () => void;
  onOpenCreateFolder: () => void;
  onRequestToggleCurrentFolderVisibility?: (folder: UserLibraryFolderItem) => void;
  onOpenMobileSidebar: () => void;
  isSelectionMode: boolean;
  onToggleSelectionMode: () => void;
  selectedCount: number;
  selectableVisibleCount: number;
  onSelectAllVisible: () => void;
  onClearSelection: () => void;
  onBulkMove: (folderId: string | null) => Promise<void>;
  onBulkFavorite: (isFavorite: boolean) => Promise<void>;
  onBulkDelete: () => Promise<void>;
  onDropImagesToTarget?: (imageIds: string[], targetFolderId: string | null) => void;
  onDropFolderToTarget?: (sourceFolderId: string, targetFolderId: string | null) => void;
}) {
  const [bulkMoveModalOpen, setBulkMoveModalOpen] = useState(false);
  const [bulkTargetFolderId, setBulkTargetFolderId] = useState<string>("");
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [isRunningBulk, setIsRunningBulk] = useState(false);
  const [dragOverCrumbKey, setDragOverCrumbKey] = useState<string | null>(null);

  const ownedFolders = useMemo(() => folders.filter((f) => f.isOwner), [folders]);
  const currentFolder = useMemo(
    () =>
      selectedFolder !== "all" && selectedFolder !== "__root__"
        ? folders.find((f) => f.id === selectedFolder) ?? null
        : null,
    [folders, selectedFolder],
  );
  const canCreateSubfolderHere = foldersReady && (!currentFolder || currentFolder.isOwner);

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

  return (
    <div className="space-y-3">
      {/* Header Row: Breadcrumbs / Title + Upload CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3.5 shadow-2xs">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 lg:hidden"
          >
            <FolderOpen className="size-3.5 text-violet-700" /> Danh mục
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1 text-xs font-semibold text-slate-500">
              <button
                type="button"
                onClick={() => onSelectFolder("all")}
                onDragOver={(e) => handleCrumbDragOver(e, "__all__")}
                onDragLeave={() => handleCrumbDragLeave("__all__")}
                onDrop={(e) => handleCrumbDrop(e, null)}
                className={cn(
                  "rounded-md px-1.5 py-0.5 font-bold transition",
                  dragOverCrumbKey === "__all__"
                    ? "bg-violet-600 text-white ring-2 ring-violet-300"
                    : "text-slate-700 hover:bg-slate-100 hover:text-violet-700",
                )}
              >
                {VIEW_TITLES[activeView]}
              </button>
              {breadcrumbs.map((crumb) => (
                <span key={crumb.id} className="inline-flex items-center gap-1">
                  <ChevronRight className="size-3.5 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => onSelectFolder(crumb.id)}
                    onDragOver={(e) => handleCrumbDragOver(e, crumb.id)}
                    onDragLeave={() => handleCrumbDragLeave(crumb.id)}
                    onDrop={(e) => handleCrumbDrop(e, crumb.id)}
                    className={cn(
                      "max-w-44 truncate rounded-md px-1.5 py-0.5 font-bold transition",
                      dragOverCrumbKey === crumb.id
                        ? "bg-violet-600 text-white ring-2 ring-violet-300"
                        : "text-violet-800 hover:bg-violet-50 hover:underline",
                    )}
                  >
                    {crumb.name}
                  </button>
                </span>
              ))}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span>
                Hiển thị <strong className="font-bold text-slate-800">{filteredCount}</strong> / {totalCount} hình ảnh
              </span>
              {currentFolder && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                    currentFolder.visibility === "public"
                      ? "bg-violet-100 text-violet-800"
                      : "bg-slate-100 text-slate-600",
                  )}
                >
                  {currentFolder.visibility === "public" ? <Globe className="size-2.5" /> : <Lock className="size-2.5" />}
                  {currentFolder.visibility === "public"
                    ? "Thư mục Công khai · Mọi ảnh bên trong đều công khai"
                    : "Thư mục Riêng tư · Chỉ mình bạn xem được"}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentFolder?.canChangeVisibility && onRequestToggleCurrentFolderVisibility && (
            <button
              type="button"
              onClick={() => onRequestToggleCurrentFolderVisibility(currentFolder)}
              className={cn(
                "inline-flex h-9.5 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition",
                currentFolder.visibility === "public"
                  ? "border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100"
                  : "border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800",
              )}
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

          {canCreateSubfolderHere && (
            <button
              type="button"
              onClick={onOpenCreateFolder}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50/60 hover:text-violet-800"
            >
              <FolderPlus className="size-3.5 text-amber-500" />
              <span>Thư mục mới</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSelectionMode}
            disabled={!isSelectionMode && selectableVisibleCount === 0}
            title={isSelectionMode ? "Thoát chế độ chọn nhiều" : "Chọn nhiều tệp ảnh để thao tác hàng loạt"}
            className={cn(
              "inline-flex h-9.5 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition disabled:opacity-45",
              isSelectionMode
                ? "border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100"
                : "border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:bg-slate-50",
            )}
          >
            <CheckSquare className="size-3.5" />
            <span>{isSelectionMode ? "Hủy chọn nhiều" : "Chọn nhiều tệp"}</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            title="Làm mới danh sách"
            className="inline-flex h-9.5 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-violet-300 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={cn("size-3.5", isLoading && "animate-spin")} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex h-9.5 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-violet-800"
          >
            <Upload className="size-3.5" />
            Tải ảnh lên
          </button>
        </div>
      </div>

      {/* Search, Filters, Sort & View Mode Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-2xs">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Tìm theo tên ảnh, tệp gốc, người tải lên..."
            aria-label="Tìm kiếm hình ảnh"
            className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/60 pr-8 pl-9 text-xs font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange("")}
              aria-label="Xóa từ khóa"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <select
          value={visibilityFilter}
          aria-label="Lọc chế độ hiển thị"
          onChange={(e) => onVisibilityChange(e.target.value as LibraryVisibilityFilter)}
          className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-violet-400"
        >
          <option value="all">Mọi chế độ</option>
          <option value="private">Riêng tư</option>
          <option value="public">Công khai</option>
        </select>

        <select
          value={formatFilter}
          aria-label="Lọc định dạng"
          onChange={(e) => onFormatChange(e.target.value as LibraryFormatFilter)}
          className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-violet-400"
        >
          <option value="all">Mọi định dạng</option>
          <option value="JPG">JPG / JPEG</option>
          <option value="PNG">PNG</option>
          <option value="WEBP">WebP</option>
          <option value="GIF">GIF</option>
        </select>

        <select
          value={dateFilter}
          aria-label="Lọc thời gian tải lên"
          onChange={(e) => onDateChange(e.target.value as LibraryDateFilter)}
          className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-violet-400"
        >
          <option value="all">Mọi thời gian</option>
          <option value="7d">7 ngày qua</option>
          <option value="30d">30 ngày qua</option>
        </select>

        <select
          value={sortBy}
          aria-label="Sắp xếp"
          onChange={(e) => onSortChange(e.target.value as LibrarySortId)}
          className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-violet-400"
        >
          <option value="newest">Mới nhất</option>
          <option value="oldest">Cũ nhất</option>
          <option value="name_asc">Tên A → Z</option>
          <option value="name_desc">Tên Z → A</option>
          <option value="size_desc">Dung lượng giảm dần</option>
        </select>

        <div
          role="group"
          aria-label="Chế độ xem lưới hoặc danh sách"
          className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5"
        >
          <button
            type="button"
            onClick={() => onLayoutModeChange("grid")}
            title="Xem dạng lưới"
            className={cn(
              "inline-flex size-8 items-center justify-center rounded-lg transition",
              layoutMode === "grid" ? "bg-white text-violet-700 shadow-2xs" : "text-slate-500 hover:text-slate-800",
            )}
          >
            <LayoutGrid className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onLayoutModeChange("list")}
            title="Xem dạng bảng danh sách"
            className={cn(
              "inline-flex size-8 items-center justify-center rounded-lg transition",
              layoutMode === "list" ? "bg-white text-violet-700 shadow-2xs" : "text-slate-500 hover:text-slate-800",
            )}
          >
            <List className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Contextual Multi-select Bulk Bar */}
      {(isSelectionMode || selectedCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-200 bg-violet-50/90 px-4 py-2.5 text-xs shadow-xs">
          <div className="flex items-center gap-3">
            <span className="font-extrabold text-violet-950">
              {selectedCount > 0 ? `Đã chọn ${selectedCount} ảnh của bạn` : "Chọn các ảnh của bạn để thao tác hàng loạt"}
            </span>
            {selectableVisibleCount > selectedCount && (
              <button
                type="button"
                onClick={onSelectAllVisible}
                className="inline-flex items-center gap-1 font-bold text-violet-700 hover:underline"
              >
                <CheckSquare className="size-3.5" /> Chọn tất cả ({selectableVisibleCount})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {foldersReady && (
              <button
                type="button"
                disabled={isRunningBulk || selectedCount === 0}
                onClick={() => {
                  setBulkTargetFolderId("");
                  setBulkMoveModalOpen(true);
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-violet-200 bg-white px-2.5 font-bold text-slate-700 hover:border-violet-400 hover:text-violet-800 disabled:opacity-45"
              >
                <FolderInput className="size-3.5" /> Di chuyển
              </button>
            )}

            <button
              type="button"
              disabled={isRunningBulk || selectedCount === 0}
              onClick={() => {
                setIsRunningBulk(true);
                void onBulkFavorite(true).finally(() => setIsRunningBulk(false));
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-violet-200 bg-white px-2.5 font-bold text-slate-700 hover:border-amber-300 hover:text-amber-700 disabled:opacity-45"
            >
              <Star className="size-3.5 text-amber-500" /> Yêu thích
            </button>

            <button
              type="button"
              disabled={isRunningBulk || selectedCount === 0}
              onClick={() => setBulkDeleteModalOpen(true)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-45"
            >
              <Trash2 className="size-3.5" /> Xóa ({selectedCount})
            </button>

            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex h-8 items-center rounded-lg px-2 font-semibold text-slate-600 hover:bg-violet-100"
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {/* Bulk Move Dialog */}
      {bulkMoveModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isRunningBulk) setBulkMoveModalOpen(false);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-slate-900">Di chuyển {selectedCount} ảnh sang thư mục</h3>
              <button
                type="button"
                onClick={() => setBulkMoveModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="p-5 text-xs">
              <label className="mb-1.5 block font-semibold text-slate-700">Chọn thư mục đích</label>
              <select
                value={bulkTargetFolderId}
                onChange={(e) => setBulkTargetFolderId(e.target.value)}
                className="h-9.5 w-full rounded-xl border border-slate-200 bg-white px-3 font-medium text-slate-900 outline-none focus:border-violet-400"
              >
                <option value="">Chưa phân loại (Thư mục gốc)</option>
                {ownedFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.visibility === "public" ? "Công khai" : "Riêng tư"})
                  </option>
                ))}
              </select>
              <p className="mt-2 text-[11px] text-slate-500">
                Ảnh di chuyển vào thư mục sẽ tự động áp dụng chế độ Công khai hoặc Riêng tư của thư mục đó. Đường dẫn ảnh trên slide không thay đổi.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={() => setBulkMoveModalOpen(false)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={() => {
                  setIsRunningBulk(true);
                  void onBulkMove(bulkTargetFolderId || null)
                    .then(() => setBulkMoveModalOpen(false))
                    .finally(() => setIsRunningBulk(false));
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-60"
              >
                {isRunningBulk && <Loader2 className="size-3.5 animate-spin" />}
                Xác nhận di chuyển
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Dialog */}
      {bulkDeleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isRunningBulk) setBulkDeleteModalOpen(false);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Xóa {selectedCount} ảnh đã chọn?</h3>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    Các tệp ảnh này sẽ bị xóa vĩnh viễn khỏi bộ nhớ lưu trữ R2. Nếu một bài trình chiếu cũ đang tham chiếu tới ảnh này, slide đó sẽ không còn tải được ảnh.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={() => setBulkDeleteModalOpen(false)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={() => {
                  setIsRunningBulk(true);
                  void onBulkDelete()
                    .then(() => setBulkDeleteModalOpen(false))
                    .finally(() => setIsRunningBulk(false));
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {isRunningBulk && <Loader2 className="size-3.5 animate-spin" />}
                Xóa vĩnh viễn
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
