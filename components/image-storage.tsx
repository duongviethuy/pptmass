"use client";

import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, Upload, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type DragEvent } from "react";

import { deleteUploadedFile } from "@/app/account/actions";
import { AssetGrid } from "@/components/image-library/asset-grid";
import { AssetPreviewDrawer } from "@/components/image-library/asset-preview-drawer";
import { AssetToolbar } from "@/components/image-library/asset-toolbar";
import { LibrarySidebar } from "@/components/image-library/library-sidebar";
import type {
  LibraryDateFilter,
  LibraryFormatFilter,
  LibraryLayoutMode,
  LibrarySortId,
  LibraryViewId,
  LibraryVisibilityFilter,
  SelectedFolderScope,
  UserLibraryFolderItem,
  UserLibraryImageItem,
} from "@/components/image-library/library-types";
import { UploadDropzoneDialog } from "@/components/image-library/upload-dropzone-dialog";
import type { ImageVisibility } from "@/lib/library-images";

type LibraryPayload = {
  images: UserLibraryImageItem[];
  folders: UserLibraryFolderItem[];
  canUploadPublic: boolean;
  metadataReady: boolean;
  foldersReady: boolean;
};

async function fetchLibraryData(): Promise<LibraryPayload> {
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
    throw new Error(payload?.error ?? "Không thể tải thư viện hình ảnh.");
  }

  return {
    images: Array.isArray(payload?.images) ? payload.images : [],
    folders: Array.isArray(payload?.folders) ? payload.folders : [],
    canUploadPublic: Boolean(payload?.canUploadPublic),
    metadataReady: payload?.metadataReady !== false,
    foldersReady: payload?.foldersReady !== false,
  };
}

/**
 * Hệ thống Quản lý Tài nguyên Hình ảnh tập trung (Image Library):
 * - Phân loại theo Bộ sưu tập (Tất cả, Ảnh của tôi, Công khai, Gần đây, Yêu thích) & cây Thư mục đa cấp.
 * - Tải lên nhiều ảnh kéo-thả kèm thanh tiến trình thực, hủy tải, thử lại, kiểm tra Magic Bytes & tự cuộn ngược file mồ côi.
 * - Hỗ trợ xem Lưới / Danh sách, chọn nhiều ảnh thao tác hàng loạt (di chuyển, yêu thích, xóa).
 * - Đổi tên hoặc di chuyển thư mục KHÔNG đổi object_path trên R2, bảo toàn 100% các slide đã lưu.
 */
export default function ImageStorage() {
  const [images, setImages] = useState<UserLibraryImageItem[]>([]);
  const [folders, setFolders] = useState<UserLibraryFolderItem[]>([]);
  const [canUploadPublic, setCanUploadPublic] = useState(false);
  const [metadataReady, setMetadataReady] = useState(true);
  const [foldersReady, setFoldersReady] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  // Navigation & Filters
  const [activeView, setActiveView] = useState<LibraryViewId>("all");
  const [selectedFolder, setSelectedFolder] = useState<SelectedFolderScope>("all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState<LibraryFormatFilter>("all");
  const [dateFilter, setDateFilter] = useState<LibraryDateFilter>("all");
  const [visibilityFilter, setVisibilityFilter] = useState<LibraryVisibilityFilter>("all");
  const [sortBy, setSortBy] = useState<LibrarySortId>("newest");
  const [layoutMode, setLayoutMode] = useState<LibraryLayoutMode>("grid");

  // Selection, Modals & Feedback
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [uploadDialogState, setUploadDialogState] = useState<{ open: boolean; files?: File[] }>({ open: false });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<UserLibraryImageItem | null>(null);
  const [busyMap, setBusyMap] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [referenceNow, setReferenceNow] = useState<number>(() => Date.now());

  // Debounce search 200ms
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  const notifySuccess = useCallback((msg: string) => {
    setError(null);
    setNotice(msg);
  }, []);

  const notifyError = useCallback((msg: string) => {
    setNotice(null);
    setError(msg);
  }, []);

  const loadLibrary = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchLibraryData();
      setImages(data.images);
      setFolders(data.folders);
      setCanUploadPublic(data.canUploadPublic);
      setMetadataReady(data.metadataReady);
      setFoldersReady(data.foldersReady);
      setReferenceNow(Date.now());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể tải thư viện hình ảnh.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchLibraryData();
        if (cancelled) return;
        setImages(data.images);
        setFolders(data.folders);
        setCanUploadPublic(data.canUploadPublic);
        setMetadataReady(data.metadataReady);
        setFoldersReady(data.foldersReady);
        setReferenceNow(Date.now());
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Không thể tải thư viện hình ảnh.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const foldersById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  const viewCounts = useMemo<Record<LibraryViewId, number>>(() => {
    const sevenDaysAgo = referenceNow - 7 * 24 * 60 * 60 * 1000;
    let mine = 0;
    let pub = 0;
    let recent = 0;
    let favorites = 0;
    for (const img of images) {
      if (img.isOwner) mine += 1;
      if (img.visibility === "public") pub += 1;
      const ts = Date.parse(img.createdAt || img.lastChanged);
      if (!Number.isNaN(ts) && ts >= sevenDaysAgo) recent += 1;
      if (img.isOwner && img.isFavorite) favorites += 1;
    }
    return { all: images.length, mine, public: pub, recent, favorites };
  }, [images, referenceNow]);

  const { folderImageCounts, rootUncategorizedCount } = useMemo(() => {
    const map = new Map<string, number>();
    let rootCount = 0;
    for (const img of images) {
      if (img.folderId && foldersById.has(img.folderId)) {
        map.set(img.folderId, (map.get(img.folderId) ?? 0) + 1);
      } else if (img.isOwner) {
        rootCount += 1;
      }
    }
    return { folderImageCounts: map, rootUncategorizedCount: rootCount };
  }, [images, foldersById]);

  // Tập thư mục con khi đang chọn một thư mục cha
  const activeFolderSubtree = useMemo(() => {
    if (selectedFolder === "all" || selectedFolder === "__root__") return null;
    const set = new Set<string>([selectedFolder]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const f of folders) {
        if (f.parentId && set.has(f.parentId) && !set.has(f.id)) {
          set.add(f.id);
          changed = true;
        }
      }
    }
    return set;
  }, [folders, selectedFolder]);

  const filteredAndSorted = useMemo(() => {
    const now = referenceNow;
    const needle = debouncedQuery.toLocaleLowerCase("vi");

    const list = images.filter((item) => {
      // 1. Folder scope
      if (selectedFolder === "__root__") {
        if (!item.isOwner || (item.folderId && foldersById.has(item.folderId))) return false;
      } else if (activeFolderSubtree) {
        if (!item.folderId || !activeFolderSubtree.has(item.folderId)) return false;
      } else {
        // 2. Collection view (when not filtering inside a specific folder)
        if (activeView === "mine" && !item.isOwner) return false;
        if (activeView === "public" && item.visibility !== "public") return false;
        if (activeView === "favorites" && !(item.isOwner && item.isFavorite)) return false;
        if (activeView === "recent") {
          const ts = Date.parse(item.createdAt || item.lastChanged);
          if (Number.isNaN(ts) || ts < now - 7 * 24 * 60 * 60 * 1000) return false;
        }
      }

      // 3. Toolbar filters
      if (visibilityFilter !== "all" && item.visibility !== visibilityFilter) return false;
      if (formatFilter !== "all" && item.format !== formatFilter) return false;
      if (dateFilter !== "all") {
        const days = dateFilter === "7d" ? 7 : 30;
        const ts = Date.parse(item.createdAt || item.lastChanged);
        if (Number.isNaN(ts) || ts < now - days * 24 * 60 * 60 * 1000) return false;
      }

      // 4. Search query
      if (!needle) return true;
      const folderName = item.folderId ? foldersById.get(item.folderId)?.name ?? "" : "";
      return [item.displayName, item.fileName, item.ownerName, item.format, folderName]
        .join(" ")
        .toLocaleLowerCase("vi")
        .includes(needle);
    });

    list.sort((a, b) => {
      if (sortBy === "oldest") return (a.createdAt || a.lastChanged).localeCompare(b.createdAt || b.lastChanged);
      if (sortBy === "name_asc") return a.displayName.localeCompare(b.displayName, "vi");
      if (sortBy === "name_desc") return b.displayName.localeCompare(a.displayName, "vi");
      if (sortBy === "size_desc") return b.sizeBytes - a.sizeBytes;
      return (b.createdAt || b.lastChanged).localeCompare(a.createdAt || a.lastChanged);
    });

    return list;
  }, [
    images,
    selectedFolder,
    activeFolderSubtree,
    activeView,
    visibilityFilter,
    formatFilter,
    dateFilter,
    debouncedQuery,
    foldersById,
    sortBy,
    referenceNow,
  ]);

  const selectableVisibleIds = useMemo(
    () => filteredAndSorted.filter((i) => i.isOwner && i.id).map((i) => i.id!),
    [filteredAndSorted],
  );

  const previewItem = useMemo(
    () => (previewItemId ? images.find((i) => (i.id ?? i.objectPath) === previewItemId) ?? null : null),
    [images, previewItemId],
  );

  const setItemBusy = useCallback((key: string, busy: boolean) => {
    setBusyMap((prev) => ({ ...prev, [key]: busy }));
  }, []);

  // Folder Operations
  async function handleCreateFolder(name: string, parentId: string | null) {
    const res = await fetch("/api/account/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, parentId }),
    });
    const payload = (await res.json().catch(() => null)) as {
      folder?: UserLibraryFolderItem;
      error?: string;
    } | null;
    if (!res.ok || !payload?.folder) {
      throw new Error(payload?.error ?? "Không thể tạo thư mục.");
    }
    setFolders((prev) => [...prev, payload.folder!]);
    setSelectedFolder(payload.folder.id);
    notifySuccess(`Đã tạo thư mục "${payload.folder.name}".`);
  }

  async function handleRenameFolder(folderId: string, nextName: string) {
    const res = await fetch(`/api/account/folders/${encodeURIComponent(folderId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: nextName }),
    });
    const payload = (await res.json().catch(() => null)) as {
      folder?: UserLibraryFolderItem;
      error?: string;
    } | null;
    if (!res.ok || !payload?.folder) {
      throw new Error(payload?.error ?? "Không thể đổi tên thư mục.");
    }
    setFolders((prev) => prev.map((f) => (f.id === folderId ? payload.folder! : f)));
    notifySuccess("Đã cập nhật tên thư mục.");
  }

  async function handleDeleteFolder(folderId: string) {
    const res = await fetch(`/api/account/folders/${encodeURIComponent(folderId)}`, {
      method: "DELETE",
    });
    const payload = (await res.json().catch(() => null)) as {
      deletedFolderIds?: string[];
      error?: string;
    } | null;
    if (!res.ok) {
      throw new Error(payload?.error ?? "Không thể xóa thư mục.");
    }
    const removedSet = new Set(payload?.deletedFolderIds ?? [folderId]);
    setFolders((prev) => prev.filter((f) => !removedSet.has(f.id)));
    setImages((prev) =>
      prev.map((img) => (img.folderId && removedSet.has(img.folderId) ? { ...img, folderId: null } : img)),
    );
    if (removedSet.has(selectedFolder)) {
      setSelectedFolder("all");
    }
    notifySuccess("Đã xóa thư mục. Các hình ảnh bên trong đã chuyển về mục Chưa phân loại.");
  }

  // Single Asset Operations
  async function handleRenameAsset(item: UserLibraryImageItem, nextName: string) {
    if (!item.id || !item.canRename) return;
    const key = item.id;
    setItemBusy(key, true);
    try {
      const res = await fetch(`/api/images/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: nextName }),
      });
      const payload = (await res.json().catch(() => null)) as {
        image?: { displayName?: string };
        error?: string;
      } | null;
      if (!res.ok) throw new Error(payload?.error ?? "Không thể đổi tên hình ảnh.");
      const updatedName = payload?.image?.displayName ?? nextName;
      setImages((prev) => prev.map((i) => (i.id === item.id ? { ...i, displayName: updatedName } : i)));
      notifySuccess("Đã đổi tên hình ảnh.");
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể đổi tên hình ảnh.");
    } finally {
      setItemBusy(key, false);
    }
  }

  async function handleMoveSingleAsset(item: UserLibraryImageItem, nextFolderId: string | null) {
    if (!item.id || !item.canMove) return;
    const key = item.id;
    setItemBusy(key, true);
    try {
      const res = await fetch(`/api/images/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: nextFolderId }),
      });
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(payload?.error ?? "Không thể di chuyển hình ảnh.");
      setImages((prev) => prev.map((i) => (i.id === item.id ? { ...i, folderId: nextFolderId } : i)));
      notifySuccess("Đã chuyển thư mục cho hình ảnh.");
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể di chuyển hình ảnh.");
    } finally {
      setItemBusy(key, false);
    }
  }

  async function handleToggleFavorite(item: UserLibraryImageItem) {
    if (!item.id || !item.isOwner) return;
    const key = item.id;
    const nextFav = !item.isFavorite;
    setItemBusy(key, true);
    try {
      const res = await fetch(`/api/images/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: nextFav }),
      });
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(payload?.error ?? "Không thể cập nhật trạng thái yêu thích.");
      setImages((prev) => prev.map((i) => (i.id === item.id ? { ...i, isFavorite: nextFav } : i)));
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể cập nhật trạng thái yêu thích.");
    } finally {
      setItemBusy(key, false);
    }
  }

  async function handleToggleVisibility(item: UserLibraryImageItem) {
    if (!item.id || !item.canChangeVisibility) return;
    const key = item.id;
    const nextVis: ImageVisibility = item.visibility === "public" ? "private" : "public";
    setItemBusy(key, true);
    try {
      const res = await fetch(`/api/images/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: nextVis }),
      });
      const payload = (await res.json().catch(() => null)) as {
        image?: { visibility?: ImageVisibility };
        error?: string;
      } | null;
      if (!res.ok) throw new Error(payload?.error ?? "Không thể đổi chế độ hiển thị.");
      const applied = payload?.image?.visibility ?? nextVis;
      setImages((prev) => prev.map((i) => (i.id === item.id ? { ...i, visibility: applied } : i)));
      notifySuccess(
        applied === "public"
          ? `Đã chuyển "${item.displayName}" sang Công khai.`
          : `Đã chuyển "${item.displayName}" sang Riêng tư.`,
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể đổi chế độ hiển thị.");
    } finally {
      setItemBusy(key, false);
    }
  }

  async function confirmDeleteSingle() {
    if (!deletingTarget || !deletingTarget.canDelete) return;
    const key = deletingTarget.id ?? deletingTarget.objectPath;
    setItemBusy(key, true);
    try {
      if (deletingTarget.id) {
        const res = await fetch(`/api/images/${encodeURIComponent(deletingTarget.id)}`, { method: "DELETE" });
        const payload = (await res.json().catch(() => null)) as { error?: string } | null;
        if (!res.ok) throw new Error(payload?.error ?? "Không thể xóa hình ảnh.");
      } else {
        const result = await deleteUploadedFile(deletingTarget.objectPath);
        if (result.status !== "deleted") {
          throw new Error(result.status === "error" ? result.message : "Không thể xóa hình ảnh.");
        }
      }

      setImages((prev) => prev.filter((i) => (i.id ?? i.objectPath) !== key));
      if (deletingTarget.id) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(deletingTarget.id!);
          return next;
        });
      }
      if (previewItemId === key) setPreviewItemId(null);
      setDeletingTarget(null);
      notifySuccess("Đã xóa hình ảnh khỏi kho lưu trữ.");
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể xóa hình ảnh.");
    } finally {
      setItemBusy(key, false);
    }
  }

  // Bulk Operations
  async function handleBulkMove(folderId: string | null) {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    try {
      const res = await fetch("/api/images/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "move", ids, folderId }),
      });
      const payload = (await res.json().catch(() => null)) as { movedIds?: string[]; error?: string } | null;
      if (!res.ok) throw new Error(payload?.error ?? "Không thể di chuyển các ảnh đã chọn.");
      const movedSet = new Set(payload?.movedIds ?? ids);
      setImages((prev) => prev.map((i) => (i.id && movedSet.has(i.id) ? { ...i, folderId } : i)));
      setSelectedIds(new Set());
      notifySuccess(`Đã di chuyển ${movedSet.size} ảnh sang thư mục mới.`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể di chuyển hàng loạt.");
    }
  }

  async function handleBulkFavorite(isFavorite: boolean) {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    try {
      const res = await fetch("/api/images/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "favorite", ids, isFavorite }),
      });
      const payload = (await res.json().catch(() => null)) as { updatedIds?: string[]; error?: string } | null;
      if (!res.ok) throw new Error(payload?.error ?? "Không thể gắn dấu sao hàng loạt.");
      const updatedSet = new Set(payload?.updatedIds ?? ids);
      setImages((prev) => prev.map((i) => (i.id && updatedSet.has(i.id) ? { ...i, isFavorite } : i)));
      setSelectedIds(new Set());
      notifySuccess(`Đã cập nhật trạng thái yêu thích cho ${updatedSet.size} ảnh.`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể cập nhật yêu thích.");
    }
  }

  async function handleBulkDelete() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    try {
      const res = await fetch("/api/images/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", ids }),
      });
      const payload = (await res.json().catch(() => null)) as {
        deletedIds?: string[];
        failedIds?: string[];
        error?: string;
      } | null;
      if (!res.ok) throw new Error(payload?.error ?? "Không thể xóa các ảnh đã chọn.");
      const deletedSet = new Set(payload?.deletedIds ?? []);
      setImages((prev) => prev.filter((i) => !(i.id && deletedSet.has(i.id))));
      setSelectedIds(new Set());
      if (payload?.failedIds && payload.failedIds.length > 0) {
        notifyError(`Đã xóa ${deletedSet.size} ảnh, còn ${payload.failedIds.length} ảnh chưa thể xóa.`);
      } else {
        notifySuccess(`Đã xóa ${deletedSet.size} ảnh khỏi kho lưu trữ.`);
      }
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể xóa hàng loạt.");
    }
  }

  // Workspace Drag & Drop
  function handleWorkspaceDragOver(e: DragEvent<HTMLDivElement>) {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    setIsWorkspaceDragOver(true);
  }

  function handleWorkspaceDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsWorkspaceDragOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      setUploadDialogState({ open: true, files });
    }
  }

  const defaultUploadFolderId =
    selectedFolder !== "all" && selectedFolder !== "__root__" && foldersById.get(selectedFolder)?.isOwner
      ? selectedFolder
      : null;

  return (
    <div
      onDragOver={handleWorkspaceDragOver}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsWorkspaceDragOver(false);
      }}
      onDrop={handleWorkspaceDrop}
      className="relative mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8"
    >
      {/* Drag & Drop Global Overlay */}
      {isWorkspaceDragOver && !uploadDialogState.open && (
        <div
          onDragLeave={() => setIsWorkspaceDragOver(false)}
          className="fixed inset-0 z-40 flex items-center justify-center bg-violet-950/35 p-6 backdrop-blur-2xs"
        >
          <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-violet-500 bg-white px-10 py-10 text-center shadow-2xl">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
              <Upload className="size-7" />
            </span>
            <p className="mt-3 text-base font-extrabold text-slate-900">Thả tệp ảnh vào đây để tải lên</p>
            <p className="mt-1 text-xs text-slate-500">Hỗ trợ tải nhiều ảnh cùng lúc vào thư mục đang mở</p>
          </div>
        </div>
      )}

      {/* Page Heading */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-violet-700">
            Quản lý tài nguyên tập trung
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-[-0.03em] text-slate-950">Thư viện hình ảnh</h1>
        </div>

        {(notice || error) && (
          <div
            role="status"
            className={
              error
                ? "flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-800"
                : "flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800"
            }
          >
            {error ? <AlertCircle className="size-4 shrink-0" /> : <CheckCircle2 className="size-4 shrink-0" />}
            <span>{error ?? notice}</span>
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setError(null);
              }}
              aria-label="Đóng thông báo"
              className="ml-1 opacity-70 hover:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}
      </div>

      {(!metadataReady || !foldersReady) && !isLoading && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          Để sử dụng đầy đủ tính năng cây Thư mục đa cấp và gắn dấu sao Yêu thích, vui lòng chạy file migration{" "}
          <code className="font-mono font-bold">supabase/migrations/20261219_admin_and_image_library.sql</code> trong Supabase SQL Editor.
        </div>
      )}

      {/* Main Split Workspace: Left Sidebar + Right Asset Content */}
      <div className="flex items-start gap-5">
        <LibrarySidebar
          activeView={activeView}
          onSelectView={setActiveView}
          selectedFolder={selectedFolder}
          onSelectFolder={setSelectedFolder}
          folders={folders}
          foldersReady={foldersReady}
          viewCounts={viewCounts}
          folderImageCounts={folderImageCounts}
          rootUncategorizedCount={rootUncategorizedCount}
          onCreateFolder={handleCreateFolder}
          onRenameFolder={handleRenameFolder}
          onDeleteFolder={handleDeleteFolder}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <div className="min-w-0 flex-1 space-y-4">
          <AssetToolbar
            activeView={activeView}
            selectedFolder={selectedFolder}
            onSelectFolder={setSelectedFolder}
            folders={folders}
            foldersReady={foldersReady}
            filteredCount={filteredAndSorted.length}
            totalCount={images.length}
            query={query}
            onQueryChange={setQuery}
            formatFilter={formatFilter}
            onFormatChange={setFormatFilter}
            dateFilter={dateFilter}
            onDateChange={setDateFilter}
            visibilityFilter={visibilityFilter}
            onVisibilityChange={setVisibilityFilter}
            sortBy={sortBy}
            onSortChange={setSortBy}
            layoutMode={layoutMode}
            onLayoutModeChange={setLayoutMode}
            isLoading={isLoading}
            onRefresh={() => void loadLibrary()}
            onOpenUpload={() => setUploadDialogState({ open: true })}
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
            selectedCount={selectedIds.size}
            selectableVisibleCount={selectableVisibleIds.length}
            onSelectAllVisible={() => setSelectedIds(new Set(selectableVisibleIds))}
            onClearSelection={() => setSelectedIds(new Set())}
            onBulkMove={handleBulkMove}
            onBulkFavorite={handleBulkFavorite}
            onBulkDelete={handleBulkDelete}
          />

          <AssetGrid
            items={filteredAndSorted}
            totalCount={images.length}
            isLoading={isLoading}
            layoutMode={layoutMode}
            foldersById={foldersById}
            selectedIds={selectedIds}
            onToggleSelect={(id) => {
              setSelectedIds((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              });
            }}
            onOpenPreview={(item) => setPreviewItemId(item.id ?? item.objectPath)}
            onRename={handleRenameAsset}
            onToggleFavorite={handleToggleFavorite}
            onToggleVisibility={handleToggleVisibility}
            onRequestDelete={(item) => setDeletingTarget(item)}
            onOpenUpload={() => setUploadDialogState({ open: true })}
            busyMap={busyMap}
          />
        </div>
      </div>

      {/* Asset Preview Drawer/Dialog */}
      {previewItem && (
        <AssetPreviewDrawer
          key={previewItem.id ?? previewItem.objectPath}
          item={previewItem}
          folders={folders}
          foldersReady={foldersReady}
          isBusy={Boolean(busyMap[previewItem.id ?? previewItem.objectPath])}
          onClose={() => setPreviewItemId(null)}
          onRename={handleRenameAsset}
          onMoveFolder={handleMoveSingleAsset}
          onToggleFavorite={handleToggleFavorite}
          onToggleVisibility={handleToggleVisibility}
          onRequestDelete={(item) => setDeletingTarget(item)}
        />
      )}

      {/* Multi-file Upload Dialog */}
      {uploadDialogState.open && (
        <UploadDropzoneDialog
          initialFiles={uploadDialogState.files}
          defaultFolderId={defaultUploadFolderId}
          folders={folders}
          foldersReady={foldersReady}
          canUploadPublic={canUploadPublic}
          metadataReady={metadataReady}
          onClose={() => setUploadDialogState({ open: false })}
          onUploadedAny={async () => {
            await loadLibrary();
            notifySuccess("Đã tải hình ảnh mới lên kho tài nguyên.");
          }}
        />
      )}

      {/* Single Item Delete Confirmation Dialog */}
      {deletingTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            const key = deletingTarget.id ?? deletingTarget.objectPath;
            if (e.target === e.currentTarget && !busyMap[key]) setDeletingTarget(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Xóa hình ảnh &ldquo;{deletingTarget.displayName}&rdquo;?
                  </h3>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    Tệp ảnh sẽ bị xóa vĩnh viễn khỏi Cloudflare R2. Hãy chắc chắn ảnh này không còn đang dùng trong bài trình chiếu quan trọng.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={Boolean(busyMap[deletingTarget.id ?? deletingTarget.objectPath])}
                onClick={() => setDeletingTarget(null)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={Boolean(busyMap[deletingTarget.id ?? deletingTarget.objectPath])}
                onClick={() => void confirmDeleteSingle()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {busyMap[deletingTarget.id ?? deletingTarget.objectPath] && (
                  <Loader2 className="size-3.5 animate-spin" />
                )}
                Xóa hình ảnh
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
