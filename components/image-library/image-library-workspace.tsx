"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CheckSquare,
  FolderInput,
  FolderPlus,
  Globe,
  Images,
  Loader2,
  Lock,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type DragEvent, type FormEvent } from "react";

import { deleteUploadedFile } from "@/app/account/actions";
import { AssetGrid, type EmptyStateKind } from "@/components/image-library/asset-grid";
import { AssetPreviewDrawer } from "@/components/image-library/asset-preview-drawer";
import { AssetToolbar } from "@/components/image-library/asset-toolbar";
import { FolderGrid } from "@/components/image-library/folder-grid";
import { LibrarySidebar } from "@/components/image-library/library-sidebar";
import {
  DRIVE_DRAG_MIME,
  type LibraryDateFilter,
  type LibraryFormatFilter,
  type LibraryLayoutMode,
  type LibrarySortId,
  type LibraryViewId,
  type LibraryVisibilityFilter,
  type SelectedFolderScope,
  type UserLibraryFolderItem,
  type UserLibraryImageItem,
} from "@/components/image-library/library-types";
import { UploadDropzoneDialog } from "@/components/image-library/upload-dropzone-dialog";
import { CustomSelect } from "@/components/ui/custom-select";
import type { ImageVisibility } from "@/lib/library-images";
import { cn } from "@/lib/utils";

type LibraryPayload = {
  images: UserLibraryImageItem[];
  folders: UserLibraryFolderItem[];
  canUploadPublic: boolean;
  metadataReady: boolean;
  foldersReady: boolean;
};

type MoveDialogState =
  | { kind: "images"; ids: string[]; label: string }
  | { kind: "folder"; folder: UserLibraryFolderItem };

async function fetchLibraryData(signal?: AbortSignal): Promise<LibraryPayload> {
  const response = await fetch("/api/account/images", { cache: "no-store", signal });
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
 * Trang quản lý Thư viện Hình ảnh của PPTMass:
 * - Bố cục Visual-first tối giản: Header gọn (1 vị trí chính cho Tải ảnh lên / Thư mục mới), Sidebar thu gọn được, Toolbar ít nhiễu với bộ lọc nâng cao dạng popover + filter chips.
 * - Thư mục hiển thị trực tiếp ở vùng chính với đầy đủ kéo-thả lẫn menu thay thế, đồng bộ phân quyền Công khai/Riêng tư (chỉ Admin/Moderator được chia sẻ công khai).
 * - Xem chi tiết dạng Side-panel (desktop) / Fullscreen (mobile) có chuyển ảnh trước/sau.
 * - Chọn nhiều tự nhiên qua checkbox kèm thanh thao tác nổi (sticky bulk bar) ở cạnh dưới.
 */
export default function ImageLibraryWorkspace() {
  const [images, setImages] = useState<UserLibraryImageItem[]>([]);
  const [folders, setFolders] = useState<UserLibraryFolderItem[]>([]);
  const [canUploadPublic, setCanUploadPublic] = useState(false);
  const [metadataReady, setMetadataReady] = useState(true);
  const [foldersReady, setFoldersReady] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  // Navigation & Filters
  const [activeView, setActiveView] = useState<LibraryViewId>("all");
  const [selectedFolder, setSelectedFolder] = useState<SelectedFolderScope>("all");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState<LibraryFormatFilter>("all");
  const [dateFilter, setDateFilter] = useState<LibraryDateFilter>("all");
  const [visibilityFilter, setVisibilityFilter] = useState<LibraryVisibilityFilter>("all");
  const [sortBy, setSortBy] = useState<LibrarySortId>("newest");
  const [layoutMode, setLayoutMode] = useState<LibraryLayoutMode>("grid");

  // Selection, Preview, Upload & Feedback
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [uploadDialogState, setUploadDialogState] = useState<{
    open: boolean;
    files?: File[];
    folderId?: string | null;
  }>({ open: false });
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);
  const [busyMap, setBusyMap] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [referenceNow, setReferenceNow] = useState<number>(() => Date.now());

  // Action Modals
  const [deletingTarget, setDeletingTarget] = useState<UserLibraryImageItem | null>(null);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [isRunningBulk, setIsRunningBulk] = useState(false);
  const [moveDialog, setMoveDialog] = useState<MoveDialogState | null>(null);
  const [moveTargetFolderId, setMoveTargetFolderId] = useState<string>("");

  // Folder Modals
  const [createFolderModal, setCreateFolderModal] = useState<{
    open: boolean;
    parentId: string | null;
    name: string;
    visibility: ImageVisibility;
  }>({ open: false, parentId: null, name: "", visibility: "private" });
  const [renamingFolder, setRenamingFolder] = useState<{ folder: UserLibraryFolderItem; value: string } | null>(null);
  const [togglingVisibilityFolder, setTogglingVisibilityFolder] = useState<UserLibraryFolderItem | null>(null);
  const [deletingFolder, setDeletingFolder] = useState<UserLibraryFolderItem | null>(null);
  const [folderModalSubmitting, setFolderModalSubmitting] = useState(false);
  const [folderModalError, setFolderModalError] = useState<string | null>(null);

  // Debounce search 200ms
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Tự động ẩn thông báo thành công sau 4.5s
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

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
    const controller = new AbortController();
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchLibraryData(controller.signal);
        if (cancelled) return;
        setImages(data.images);
        setFolders(data.folders);
        setCanUploadPublic(data.canUploadPublic);
        setMetadataReady(data.metadataReady);
        setFoldersReady(data.foldersReady);
        setReferenceNow(Date.now());
        setError(null);
      } catch (err) {
        if (cancelled || controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Không thể tải thư viện hình ảnh.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const foldersById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const ownedFolders = useMemo(() => folders.filter((f) => f.isOwner), [folders]);

  const viewCounts = useMemo<Record<LibraryViewId, number>>(() => {
    const sevenDaysAgo = referenceNow - 7 * 24 * 60 * 60 * 1000;
    let allTop = 0;
    let mineTop = 0;
    let publicTop = 0;
    let recent = 0;
    let favorites = 0;

    if (foldersReady) {
      for (const f of folders) {
        if (f.parentId !== null) continue;
        allTop += 1;
        if (f.isOwner) mineTop += 1;
        if (f.visibility === "public") publicTop += 1;
      }
    }

    for (const img of images) {
      const isRootImage = !img.folderId || !foldersById.has(img.folderId);
      if (isRootImage) {
        allTop += 1;
        if (img.isOwner) mineTop += 1;
        if (img.visibility === "public") publicTop += 1;
      }
      const ts = Date.parse(img.createdAt || img.lastChanged);
      if (!Number.isNaN(ts) && ts >= sevenDaysAgo) recent += 1;
      if (img.isOwner && img.isFavorite) favorites += 1;
    }

    return { all: allTop, mine: mineTop, public: publicTop, recent, favorites };
  }, [images, folders, foldersReady, foldersById, referenceNow]);

  const { folderTotalImageCounts, folderSubfolderCounts } = useMemo(() => {
    const directImgCounts = new Map<string, number>();
    const childrenByParent = new Map<string, string[]>();
    const subCounts = new Map<string, number>();

    for (const f of folders) {
      if (f.parentId && foldersById.has(f.parentId)) {
        const arr = childrenByParent.get(f.parentId) ?? [];
        arr.push(f.id);
        childrenByParent.set(f.parentId, arr);
        subCounts.set(f.parentId, (subCounts.get(f.parentId) ?? 0) + 1);
      }
    }

    for (const img of images) {
      if (img.folderId && foldersById.has(img.folderId)) {
        directImgCounts.set(img.folderId, (directImgCounts.get(img.folderId) ?? 0) + 1);
      }
    }

    const totalImgCounts = new Map<string, number>();
    const computeSubtreeImages = (folderId: string, visited = new Set<string>()): number => {
      if (totalImgCounts.has(folderId)) return totalImgCounts.get(folderId)!;
      if (visited.has(folderId)) return 0;
      visited.add(folderId);
      let total = directImgCounts.get(folderId) ?? 0;
      for (const childId of childrenByParent.get(folderId) ?? []) {
        total += computeSubtreeImages(childId, visited);
      }
      totalImgCounts.set(folderId, total);
      return total;
    };

    for (const f of folders) {
      computeSubtreeImages(f.id);
    }

    return {
      folderTotalImageCounts: totalImgCounts,
      folderSubfolderCounts: subCounts,
    };
  }, [folders, images, foldersById]);

  const activeFolderSubtree = useMemo(() => {
    if (selectedFolder === "all") return null;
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

  const hasActiveSearchOrFilter = Boolean(
    debouncedQuery || visibilityFilter !== "all" || formatFilter !== "all" || dateFilter !== "all",
  );

  const visibleFolders = useMemo(() => {
    if (!foldersReady) return [];
    const needle = debouncedQuery.toLocaleLowerCase("vi");

    const matchesFilters = (folder: UserLibraryFolderItem) => {
      if (visibilityFilter !== "all" && folder.visibility !== visibilityFilter) return false;
      if (needle) {
        const hay = `${folder.name} ${folder.ownerName}`.toLocaleLowerCase("vi");
        if (!hay.includes(needle)) return false;
      }
      return true;
    };

    let list: UserLibraryFolderItem[] = [];
    if (selectedFolder !== "all") {
      list = folders.filter((f) => f.parentId === selectedFolder && matchesFilters(f));
    } else {
      if (activeView === "recent" || activeView === "favorites") return [];
      list = folders.filter((f) => {
        if (f.parentId !== null) return false;
        if (activeView === "mine" && !f.isOwner) return false;
        if (activeView === "public" && f.visibility !== "public") return false;
        return matchesFilters(f);
      });
    }

    return [...list].sort((a, b) => {
      if (a.visibility !== b.visibility) return a.visibility === "public" ? -1 : 1;
      return a.name.localeCompare(b.name, "vi");
    });
  }, [folders, foldersReady, selectedFolder, activeView, visibilityFilter, debouncedQuery]);

  const filteredAndSorted = useMemo(() => {
    const now = referenceNow;
    const needle = debouncedQuery.toLocaleLowerCase("vi");
    const isSearchingOrFilteringFlat = Boolean(needle) || formatFilter !== "all" || dateFilter !== "all";

    const list = images.filter((item) => {
      if (activeFolderSubtree) {
        if (isSearchingOrFilteringFlat) {
          if (!item.folderId || !activeFolderSubtree.has(item.folderId)) return false;
        } else {
          if (item.folderId !== selectedFolder) return false;
        }
      } else {
        if (activeView === "mine" && !item.isOwner) return false;
        if (activeView === "public" && item.visibility !== "public") return false;
        if (activeView === "favorites" && !(item.isOwner && item.isFavorite)) return false;
        if (activeView === "recent") {
          const ts = Date.parse(item.createdAt || item.lastChanged);
          if (Number.isNaN(ts) || ts < now - 7 * 24 * 60 * 60 * 1000) return false;
        }

        if (
          !isSearchingOrFilteringFlat &&
          (activeView === "all" || activeView === "mine" || activeView === "public") &&
          item.folderId &&
          foldersById.has(item.folderId)
        ) {
          return false;
        }
      }

      if (visibilityFilter !== "all" && item.visibility !== visibilityFilter) return false;
      if (formatFilter !== "all" && item.format !== formatFilter) return false;
      if (dateFilter !== "all") {
        const days = dateFilter === "7d" ? 7 : 30;
        const ts = Date.parse(item.createdAt || item.lastChanged);
        if (Number.isNaN(ts) || ts < now - days * 24 * 60 * 60 * 1000) return false;
      }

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

  // Kiểm tra trạng thái yêu thích chung của các ảnh đang chọn (để bật nút Yêu thích / Bỏ yêu thích phù hợp)
  const allSelectedAreFavorites = useMemo(() => {
    if (selectedIds.size === 0) return false;
    let matched = 0;
    for (const img of images) {
      if (img.id && selectedIds.has(img.id)) {
        if (!img.isFavorite) return false;
        matched += 1;
      }
    }
    return matched > 0;
  }, [images, selectedIds]);

  const previewIndex = useMemo(() => {
    if (!previewItemId) return -1;
    return filteredAndSorted.findIndex((i) => (i.id ?? i.objectPath) === previewItemId);
  }, [filteredAndSorted, previewItemId]);

  const previewItem = useMemo(() => {
    if (!previewItemId) return null;
    if (previewIndex >= 0) return filteredAndSorted[previewIndex] ?? null;
    return images.find((i) => (i.id ?? i.objectPath) === previewItemId) ?? null;
  }, [filteredAndSorted, previewIndex, images, previewItemId]);

  const currentFolder = selectedFolder !== "all" ? foldersById.get(selectedFolder) ?? null : null;
  const defaultUploadFolderId = currentFolder?.isOwner ? currentFolder.id : null;
  const canCreateFolderHere = foldersReady && (!currentFolder || currentFolder.isOwner);

  const emptyStateKind: EmptyStateKind = hasActiveSearchOrFilter
    ? "no-results"
    : currentFolder
      ? "empty-folder"
      : "empty-library";

  const setItemBusy = useCallback((key: string, busy: boolean) => {
    setBusyMap((prev) => ({ ...prev, [key]: busy }));
  }, []);

  function clearAllFilters() {
    setQuery("");
    setDebouncedQuery("");
    setVisibilityFilter("all");
    setFormatFilter("all");
    setDateFilter("all");
  }

  // Open Folder Modals
  function openCreateFolderModal(parentId: string | null) {
    setFolderModalError(null);
    const parentFolder = parentId ? foldersById.get(parentId) ?? null : null;
    setCreateFolderModal({
      open: true,
      parentId,
      name: "",
      visibility: parentFolder ? parentFolder.visibility : "private",
    });
  }

  function openMoveImagesDialog(ids: string[], label: string, currentFolderId: string | null = null) {
    setMoveTargetFolderId(currentFolderId ?? "");
    setMoveDialog({ kind: "images", ids, label });
  }

  function openMoveFolderDialog(folder: UserLibraryFolderItem) {
    setMoveTargetFolderId(folder.parentId ?? "");
    setMoveDialog({ kind: "folder", folder });
  }

  // Danh sách thư mục đích hợp lệ khi di chuyển 1 thư mục (loại trừ chính nó và con cháu)
  const validMoveTargetFolders = useMemo(() => {
    if (!moveDialog) return ownedFolders;
    if (moveDialog.kind === "images") return ownedFolders;

    const forbidden = new Set<string>([moveDialog.folder.id]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const f of ownedFolders) {
        if (f.parentId && forbidden.has(f.parentId) && !forbidden.has(f.id)) {
          forbidden.add(f.id);
          changed = true;
        }
      }
    }
    return ownedFolders.filter((f) => !forbidden.has(f.id));
  }, [moveDialog, ownedFolders]);

  // Folder Operations
  async function handleCreateFolderSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = createFolderModal.name.trim();
    if (!trimmed || folderModalSubmitting) return;
    setFolderModalSubmitting(true);
    setFolderModalError(null);
    try {
      const parentFolder = createFolderModal.parentId ? foldersById.get(createFolderModal.parentId) ?? null : null;
      const effectiveVis: ImageVisibility = parentFolder
        ? parentFolder.visibility
        : canUploadPublic
          ? createFolderModal.visibility
          : "private";

      const res = await fetch("/api/account/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          parentId: createFolderModal.parentId,
          visibility: effectiveVis,
        }),
      });
      const payload = (await res.json().catch(() => null)) as {
        folder?: UserLibraryFolderItem;
        error?: string;
      } | null;
      if (!res.ok || !payload?.folder) {
        throw new Error(payload?.error ?? "Không thể tạo thư mục.");
      }
      setFolders((prev) => [...prev, payload.folder!]);
      setCreateFolderModal({ open: false, parentId: null, name: "", visibility: "private" });
      notifySuccess(`Đã tạo thư mục "${payload.folder.name}".`);
    } catch (err) {
      setFolderModalError(err instanceof Error ? err.message : "Không thể tạo thư mục.");
    } finally {
      setFolderModalSubmitting(false);
    }
  }

  async function handleRenameFolderSubmit(e: FormEvent) {
    e.preventDefault();
    if (!renamingFolder || folderModalSubmitting) return;
    const trimmed = renamingFolder.value.trim();
    if (!trimmed) return;
    setFolderModalSubmitting(true);
    setFolderModalError(null);
    try {
      const res = await fetch(`/api/account/folders/${encodeURIComponent(renamingFolder.folder.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const payload = (await res.json().catch(() => null)) as {
        folder?: UserLibraryFolderItem;
        error?: string;
      } | null;
      if (!res.ok || !payload?.folder) {
        throw new Error(payload?.error ?? "Không thể đổi tên thư mục.");
      }
      setFolders((prev) => prev.map((f) => (f.id === renamingFolder.folder.id ? payload.folder! : f)));
      setRenamingFolder(null);
      notifySuccess("Đã đổi tên thư mục.");
    } catch (err) {
      setFolderModalError(err instanceof Error ? err.message : "Không thể đổi tên thư mục.");
    } finally {
      setFolderModalSubmitting(false);
    }
  }

  async function handleConfirmToggleFolderVisibility() {
    if (!togglingVisibilityFolder || folderModalSubmitting) return;
    const target = togglingVisibilityFolder;
    const nextVis: ImageVisibility = target.visibility === "public" ? "private" : "public";
    setFolderModalSubmitting(true);
    setFolderModalError(null);
    setItemBusy(target.id, true);
    try {
      const res = await fetch(`/api/account/folders/${encodeURIComponent(target.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: nextVis }),
      });
      const payload = (await res.json().catch(() => null)) as {
        folder?: UserLibraryFolderItem;
        affectedFolderIds?: string[];
        error?: string;
      } | null;
      if (!res.ok || !payload?.folder) {
        throw new Error(payload?.error ?? "Không thể thay đổi chế độ hiển thị của thư mục.");
      }

      const affectedSet = new Set(payload.affectedFolderIds ?? [target.id]);
      setFolders((prev) =>
        prev.map((f) => {
          if (f.id === target.id) return payload.folder!;
          if (affectedSet.has(f.id)) return { ...f, visibility: nextVis };
          return f;
        }),
      );
      setImages((prev) =>
        prev.map((img) =>
          img.folderId && affectedSet.has(img.folderId) ? { ...img, visibility: nextVis } : img,
        ),
      );
      setTogglingVisibilityFolder(null);
      notifySuccess(
        nextVis === "public"
          ? `Đã chia sẻ Công khai thư mục "${target.name}" cùng toàn bộ hình ảnh bên trong.`
          : `Đã chuyển thư mục "${target.name}" cùng toàn bộ hình ảnh bên trong sang Riêng tư.`,
      );
    } catch (err) {
      setFolderModalError(err instanceof Error ? err.message : "Không thể đổi chế độ thư mục.");
    } finally {
      setFolderModalSubmitting(false);
      setItemBusy(target.id, false);
    }
  }

  async function handleConfirmDeleteFolder() {
    if (!deletingFolder || folderModalSubmitting) return;
    const folderId = deletingFolder.id;
    setFolderModalSubmitting(true);
    setFolderModalError(null);
    setItemBusy(folderId, true);
    try {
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
        prev.map((img) =>
          img.folderId && removedSet.has(img.folderId)
            ? {
                ...img,
                folderId: null,
                canChangeVisibility: img.isOwner && canUploadPublic,
              }
            : img,
        ),
      );
      if (removedSet.has(selectedFolder)) {
        setSelectedFolder("all");
      }
      setDeletingFolder(null);
      notifySuccess("Đã xóa thư mục. Các hình ảnh bên trong đã được chuyển ra thư mục gốc.");
    } catch (err) {
      setFolderModalError(err instanceof Error ? err.message : "Không thể xóa thư mục.");
    } finally {
      setFolderModalSubmitting(false);
      setItemBusy(folderId, false);
    }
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
      if (!res.ok) throw new Error(payload?.error ?? "Không thể cập nhật yêu thích.");
      setImages((prev) => prev.map((i) => (i.id === item.id ? { ...i, isFavorite: nextFav } : i)));
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể cập nhật yêu thích.");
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
          ? `Đã chia sẻ công khai "${item.displayName}".`
          : `Đã chuyển "${item.displayName}" sang riêng tư.`,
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
      notifySuccess("Đã xóa hình ảnh.");
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể xóa hình ảnh.");
    } finally {
      setItemBusy(key, false);
    }
  }

  // Move & Bulk Operations
  async function handleMoveImagesByIds(imageIds: string[], folderId: string | null) {
    const ownedTargets = images.filter(
      (i) => i.id && i.isOwner && imageIds.includes(i.id) && i.folderId !== folderId,
    );
    const ids = ownedTargets.map((i) => i.id!);
    if (ids.length === 0) return;

    if (folderId) setItemBusy(folderId, true);
    try {
      const res = await fetch("/api/images/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "move", ids, folderId }),
      });
      const payload = (await res.json().catch(() => null)) as {
        movedIds?: string[];
        appliedVisibility?: ImageVisibility | null;
        error?: string;
      } | null;
      if (!res.ok) throw new Error(payload?.error ?? "Không thể di chuyển hình ảnh.");
      const movedSet = new Set(payload?.movedIds ?? ids);
      const nextVis = payload?.appliedVisibility ?? null;
      const targetName = folderId ? foldersById.get(folderId)?.name : null;

      setImages((prev) =>
        prev.map((i) => {
          if (!i.id || !movedSet.has(i.id)) return i;
          return {
            ...i,
            folderId,
            visibility: nextVis ?? i.visibility,
            canChangeVisibility: i.isOwner && canUploadPublic && folderId === null,
          };
        }),
      );
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of movedSet) next.delete(id);
        return next;
      });
      notifySuccess(
        targetName
          ? `Đã di chuyển ${movedSet.size} ảnh vào "${targetName}".`
          : `Đã đưa ${movedSet.size} ảnh ra thư mục gốc.`,
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể di chuyển ảnh.");
    } finally {
      if (folderId) setItemBusy(folderId, false);
    }
  }

  async function handleMoveFolderToParent(sourceFolderId: string, targetParentId: string | null) {
    const source = foldersById.get(sourceFolderId);
    if (!source || !source.isOwner) return;
    if (source.id === targetParentId || source.parentId === targetParentId) return;

    if (targetParentId) {
      const target = foldersById.get(targetParentId);
      if (!target || !target.isOwner) {
        notifyError("Bạn chỉ có thể di chuyển vào thư mục của mình.");
        return;
      }
      let cursor: string | null = targetParentId;
      let guard = 0;
      while (cursor && guard < 50) {
        if (cursor === sourceFolderId) {
          notifyError("Không thể di chuyển thư mục vào thư mục con của chính nó.");
          return;
        }
        cursor = foldersById.get(cursor)?.parentId ?? null;
        guard += 1;
      }
    }

    setItemBusy(sourceFolderId, true);
    if (targetParentId) setItemBusy(targetParentId, true);
    try {
      const res = await fetch(`/api/account/folders/${encodeURIComponent(sourceFolderId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentId: targetParentId }),
      });
      const payload = (await res.json().catch(() => null)) as {
        folder?: UserLibraryFolderItem;
        affectedFolderIds?: string[];
        visibilityChanged?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !payload?.folder) {
        throw new Error(payload?.error ?? "Không thể di chuyển thư mục.");
      }

      const updatedFolder = payload.folder;
      const affectedSet = new Set(payload.affectedFolderIds ?? [updatedFolder.id]);

      setFolders((prev) =>
        prev.map((f) => {
          if (f.id === updatedFolder.id) return updatedFolder;
          if (payload.visibilityChanged && affectedSet.has(f.id)) {
            return { ...f, visibility: updatedFolder.visibility };
          }
          return f;
        }),
      );

      if (payload.visibilityChanged) {
        setImages((prev) =>
          prev.map((img) =>
            img.folderId && affectedSet.has(img.folderId)
              ? { ...img, visibility: updatedFolder.visibility }
              : img,
          ),
        );
      }

      const targetName = targetParentId ? foldersById.get(targetParentId)?.name : null;
      notifySuccess(
        targetName
          ? `Đã di chuyển thư mục "${source.name}" vào "${targetName}".`
          : `Đã đưa thư mục "${source.name}" ra thư mục gốc.`,
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể di chuyển thư mục.");
    } finally {
      setItemBusy(sourceFolderId, false);
      if (targetParentId) setItemBusy(targetParentId, false);
    }
  }

  async function handleConfirmMoveDialog() {
    if (!moveDialog || isRunningBulk) return;
    setIsRunningBulk(true);
    try {
      const targetId = moveTargetFolderId || null;
      if (moveDialog.kind === "images") {
        await handleMoveImagesByIds(moveDialog.ids, targetId);
      } else {
        await handleMoveFolderToParent(moveDialog.folder.id, targetId);
      }
      setMoveDialog(null);
    } finally {
      setIsRunningBulk(false);
    }
  }

  async function handleBulkFavorite(isFavorite: boolean) {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || isRunningBulk) return;
    setIsRunningBulk(true);
    try {
      const res = await fetch("/api/images/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "favorite", ids, isFavorite }),
      });
      const payload = (await res.json().catch(() => null)) as { updatedIds?: string[]; error?: string } | null;
      if (!res.ok) throw new Error(payload?.error ?? "Không thể cập nhật yêu thích.");
      const updatedSet = new Set(payload?.updatedIds ?? ids);
      setImages((prev) => prev.map((i) => (i.id && updatedSet.has(i.id) ? { ...i, isFavorite } : i)));
      setSelectedIds(new Set());
      notifySuccess(
        isFavorite
          ? `Đã thêm ${updatedSet.size} ảnh vào Yêu thích.`
          : `Đã bỏ ${updatedSet.size} ảnh khỏi Yêu thích.`,
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể cập nhật yêu thích.");
    } finally {
      setIsRunningBulk(false);
    }
  }

  async function handleBulkDelete() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || isRunningBulk) return;
    setIsRunningBulk(true);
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
      setBulkDeleteModalOpen(false);
      if (payload?.failedIds && payload.failedIds.length > 0) {
        notifyError(`Đã xóa ${deletedSet.size} ảnh, còn ${payload.failedIds.length} ảnh chưa thể xóa.`);
      } else {
        notifySuccess(`Đã xóa ${deletedSet.size} ảnh.`);
      }
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể xóa hàng loạt.");
    } finally {
      setIsRunningBulk(false);
    }
  }

  // Workspace Drag & Drop (tệp ảnh từ máy tính)
  function handleWorkspaceDragOver(e: DragEvent<HTMLDivElement>) {
    if (e.dataTransfer.types.includes(DRIVE_DRAG_MIME)) return;
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    setIsWorkspaceDragOver(true);
  }

  function handleWorkspaceDrop(e: DragEvent<HTMLDivElement>) {
    if (e.dataTransfer.types.includes(DRIVE_DRAG_MIME)) return;
    e.preventDefault();
    setIsWorkspaceDragOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      setUploadDialogState({ open: true, files, folderId: defaultUploadFolderId });
    }
  }

  const createModalParentFolder = createFolderModal.parentId
    ? foldersById.get(createFolderModal.parentId) ?? null
    : null;

  return (
    <div
      onDragOver={handleWorkspaceDragOver}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsWorkspaceDragOver(false);
      }}
      onDrop={handleWorkspaceDrop}
      className={cn(
        "relative mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8",
        selectedIds.size > 0 && "pb-28",
      )}
    >
      {/* Global Drag & Drop Overlay */}
      {isWorkspaceDragOver && !uploadDialogState.open && (
        <div
          onDragLeave={() => setIsWorkspaceDragOver(false)}
          className="fixed inset-0 z-40 flex items-center justify-center bg-violet-950/35 p-6 backdrop-blur-2xs"
        >
          <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-violet-500 bg-white px-10 py-10 text-center shadow-2xl">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
              <Upload className="size-7" />
            </span>
            <p className="mt-3 text-base font-bold text-slate-900">Thả ảnh vào đây để tải lên</p>
            <p className="mt-1 text-xs text-slate-500">
              {currentFolder?.isOwner
                ? `Ảnh sẽ được lưu vào thư mục "${currentFolder.name}"`
                : "Hỗ trợ tải nhiều ảnh cùng lúc"}
            </p>
          </div>
        </div>
      )}

      {/* Clean Page Header — Synced with Song Library & Saved Sections */}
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
              <Images className="size-5" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Thư viện hình ảnh</h1>
              <p className="text-sm text-slate-500">
                Lưu trữ, sắp xếp theo thư mục và dùng lại trong trình soạn bài trình chiếu.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canCreateFolderHere && (
            <button
              type="button"
              onClick={() => openCreateFolderModal(defaultUploadFolderId)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-950"
            >
              <FolderPlus className="size-4 text-amber-500" />
              <span>Thư mục mới</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setUploadDialogState({ open: true, folderId: defaultUploadFolderId })}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-violet-800"
          >
            <Upload className="size-4" />
            <span>Tải ảnh lên</span>
          </button>
        </div>
      </header>

      {/* Inline Feedback Toast */}
      {(notice || error) && (
        <div
          role="status"
          className={cn(
            "mb-4 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold",
            error
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
          )}
        >
          <span className="flex items-center gap-2">
            {error ? <AlertCircle className="size-4 shrink-0" /> : <CheckCircle2 className="size-4 shrink-0" />}
            <span>{error ?? notice}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setNotice(null);
              setError(null);
            }}
            aria-label="Đóng thông báo"
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Workspace: Padded White Sidebar + Padded White Content */}
      <div className="flex items-start gap-5">
        <LibrarySidebar
          activeView={activeView}
          onSelectView={(v) => {
            setActiveView(v);
            setSelectedIds(new Set());
          }}
          selectedFolder={selectedFolder}
          onSelectFolder={(f) => {
            setSelectedFolder(f);
            setSelectedIds(new Set());
          }}
          viewCounts={viewCounts}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <div className="min-w-0 flex-1 space-y-5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5">
          <AssetToolbar
            activeView={activeView}
            selectedFolder={selectedFolder}
            onSelectFolder={(f) => {
              setSelectedFolder(f);
              setSelectedIds(new Set());
            }}
            folders={folders}
            visibleFolderCount={visibleFolders.length}
            visibleImageCount={filteredAndSorted.length}
            query={query}
            onQueryChange={setQuery}
            formatFilter={formatFilter}
            onFormatChange={setFormatFilter}
            dateFilter={dateFilter}
            onDateChange={setDateFilter}
            visibilityFilter={visibilityFilter}
            onVisibilityChange={setVisibilityFilter}
            onClearAllFilters={clearAllFilters}
            sortBy={sortBy}
            onSortChange={setSortBy}
            layoutMode={layoutMode}
            onLayoutModeChange={setLayoutMode}
            isLoading={isLoading}
            onRefresh={() => void loadLibrary()}
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
            onRequestToggleCurrentFolderVisibility={(folder) => {
              setFolderModalError(null);
              setTogglingVisibilityFolder(folder);
            }}
            onDropImagesToTarget={(ids, targetFolderId) => void handleMoveImagesByIds(ids, targetFolderId)}
            onDropFolderToTarget={(sourceFolderId, targetParentId) =>
              void handleMoveFolderToParent(sourceFolderId, targetParentId)
            }
          />

          {/* Folders Section */}
          {!isLoading && visibleFolders.length > 0 && (
            <FolderGrid
              folders={visibleFolders}
              layoutMode={layoutMode}
              folderTotalImageCounts={folderTotalImageCounts}
              folderSubfolderCounts={folderSubfolderCounts}
              busyMap={busyMap}
              onOpenFolder={(folderId) => {
                setSelectedFolder(folderId);
                setSelectedIds(new Set());
              }}
              onRequestRename={(folder) => {
                setFolderModalError(null);
                setRenamingFolder({ folder, value: folder.name });
              }}
              onRequestMove={openMoveFolderDialog}
              onRequestToggleVisibility={(folder) => {
                setFolderModalError(null);
                setTogglingVisibilityFolder(folder);
              }}
              onRequestDelete={(folder) => {
                setFolderModalError(null);
                setDeletingFolder(folder);
              }}
              onDropImagesToFolder={(ids, targetFolderId) => void handleMoveImagesByIds(ids, targetFolderId)}
              onDropFolderToFolder={(sourceFolderId, targetFolderId) =>
                void handleMoveFolderToParent(sourceFolderId, targetFolderId)
              }
              onDropFilesToFolder={(files, targetFolderId) =>
                setUploadDialogState({ open: true, files, folderId: targetFolderId })
              }
            />
          )}

          {/* Images Section */}
          {(isLoading || filteredAndSorted.length > 0 || visibleFolders.length === 0) && (
            <section className="space-y-2.5">
              {!isLoading && visibleFolders.length > 0 && filteredAndSorted.length > 0 && (
                <h3 className="px-1 text-xs font-semibold text-slate-500">Hình ảnh</h3>
              )}
              <AssetGrid
                items={filteredAndSorted}
                isLoading={isLoading}
                layoutMode={layoutMode}
                selectedIds={selectedIds}
                emptyStateKind={emptyStateKind}
                currentFolder={currentFolder}
                canCreateFolderHere={canCreateFolderHere}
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
                onRequestMove={(item) => {
                  if (item.id) openMoveImagesDialog([item.id], item.displayName, item.folderId);
                }}
                onToggleFavorite={handleToggleFavorite}
                onToggleVisibility={handleToggleVisibility}
                onRequestDelete={(item) => setDeletingTarget(item)}
                onOpenUpload={() => setUploadDialogState({ open: true, folderId: defaultUploadFolderId })}
                onOpenCreateFolder={() => openCreateFolderModal(defaultUploadFolderId)}
                onClearFilters={clearAllFilters}
                busyMap={busyMap}
              />
            </section>
          )}
        </div>
      </div>

      {/* Sticky Contextual Bulk Actions Bar (Bottom) */}
      {selectedIds.size > 0 && (
        <div
          role="region"
          aria-label="Thao tác hàng loạt cho ảnh đã chọn"
          className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-xl backdrop-blur-sm sm:bottom-5"
          style={{ paddingBottom: "max(0.625rem, env(safe-area-inset-bottom))" }}
        >
          <div className="flex items-center gap-3 text-xs">
            <span className="font-bold text-slate-900">
              Đã chọn {selectedIds.size}
              {selectableVisibleIds.length > 0 ? ` / ${selectableVisibleIds.length}` : ""} ảnh
            </span>
            {selectableVisibleIds.length > selectedIds.size && (
              <button
                type="button"
                onClick={() => setSelectedIds(new Set(selectableVisibleIds))}
                className="inline-flex items-center gap-1 font-semibold text-violet-700 hover:underline"
              >
                <CheckSquare className="size-3.5" /> Chọn tất cả
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {foldersReady && (
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={() => openMoveImagesDialog(Array.from(selectedIds), `${selectedIds.size} ảnh đã chọn`)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <FolderInput className="size-3.5" /> Di chuyển
              </button>
            )}

            <button
              type="button"
              disabled={isRunningBulk}
              onClick={() => void handleBulkFavorite(!allSelectedAreFavorites)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Star
                className={cn("size-3.5", allSelectedAreFavorites ? "fill-amber-400 text-amber-500" : "text-amber-500")}
              />
              {allSelectedAreFavorites ? "Bỏ yêu thích" : "Yêu thích"}
            </button>

            <button
              type="button"
              disabled={isRunningBulk}
              onClick={() => setBulkDeleteModalOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
            >
              <Trash2 className="size-3.5" /> Xóa
            </button>

            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              aria-label="Bỏ chọn tất cả"
              className="inline-flex size-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}

      {/* Side-panel (Desktop) / Fullscreen (Mobile) Image Preview Drawer */}
      {previewItem && (
        <AssetPreviewDrawer
          key={previewItem.id ?? previewItem.objectPath}
          item={previewItem}
          hasPrev={previewIndex > 0}
          hasNext={previewIndex >= 0 && previewIndex < filteredAndSorted.length - 1}
          currentIndex={Math.max(0, previewIndex)}
          totalItems={previewIndex >= 0 ? filteredAndSorted.length : 1}
          isBusy={Boolean(busyMap[previewItem.id ?? previewItem.objectPath])}
          onClose={() => setPreviewItemId(null)}
          onPrev={() => {
            if (previewIndex > 0) {
              const prev = filteredAndSorted[previewIndex - 1];
              if (prev) setPreviewItemId(prev.id ?? prev.objectPath);
            }
          }}
          onNext={() => {
            if (previewIndex >= 0 && previewIndex < filteredAndSorted.length - 1) {
              const next = filteredAndSorted[previewIndex + 1];
              if (next) setPreviewItemId(next.id ?? next.objectPath);
            }
          }}
          onRename={handleRenameAsset}
          onRequestMove={(item) => {
            if (item.id) openMoveImagesDialog([item.id], item.displayName, item.folderId);
          }}
          onToggleFavorite={handleToggleFavorite}
          onToggleVisibility={handleToggleVisibility}
          onRequestDelete={(item) => setDeletingTarget(item)}
        />
      )}

      {/* Multi-file Upload Dialog */}
      {uploadDialogState.open && (
        <UploadDropzoneDialog
          initialFiles={uploadDialogState.files}
          defaultFolderId={uploadDialogState.folderId ?? defaultUploadFolderId}
          folders={folders}
          foldersReady={foldersReady}
          canUploadPublic={canUploadPublic}
          metadataReady={metadataReady}
          onClose={() => setUploadDialogState({ open: false })}
          onUploadedAny={async () => {
            await loadLibrary();
            notifySuccess("Đã tải hình ảnh mới lên thư viện.");
          }}
        />
      )}

      {/* Unified Move Dialog (Single Image / Bulk Images / Folder) */}
      {moveDialog && (
        <div
          role="dialog"
          aria-modal="true"
          className="animate-modal-backdrop fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isRunningBulk) setMoveDialog(null);
          }}
        >
          <div className="animate-modal-panel w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl border-b border-slate-100 px-5 py-4">
              <h3 className="truncate text-sm font-bold text-slate-900">
                {moveDialog.kind === "folder"
                  ? `Di chuyển thư mục "${moveDialog.folder.name}"`
                  : `Di chuyển ${moveDialog.label}`}
              </h3>
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={() => setMoveDialog(null)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="p-5 text-xs">
              <label htmlFor="move-target-select" className="mb-1.5 block font-semibold text-slate-700">
                Chọn thư mục đích
              </label>
              <CustomSelect
                id="move-target-select"
                value={moveTargetFolderId}
                onChange={setMoveTargetFolderId}
                options={[
                  { value: "", label: "Thư mục gốc (Cấp cao nhất)" },
                  ...validMoveTargetFolders.map((f) => ({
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
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                Khi di chuyển vào thư mục, quyền Công khai/Riêng tư sẽ tự động đồng bộ theo thư mục đích. Các bài trình chiếu đang dùng ảnh này không bị ảnh hưởng.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 rounded-b-2xl border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={() => setMoveDialog(null)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={() => void handleConfirmMoveDialog()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-60"
              >
                {isRunningBulk && <Loader2 className="size-3.5 animate-spin" />}
                Xác nhận di chuyển
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Folder Modal */}
      {createFolderModal.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-folder-title"
          className="animate-modal-backdrop fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) {
              setCreateFolderModal((prev) => ({ ...prev, open: false }));
            }
          }}
        >
          <form
            onSubmit={(e) => void handleCreateFolderSubmit(e)}
            className="animate-modal-panel w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between rounded-t-2xl border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                  <FolderPlus className="size-4" />
                </span>
                <h3 id="create-folder-title" className="text-sm font-bold text-slate-900">
                  Tạo thư mục mới
                </h3>
              </div>
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => setCreateFolderModal((prev) => ({ ...prev, open: false }))}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Tên thư mục *</label>
                <input
                  autoFocus
                  required
                  maxLength={80}
                  value={createFolderModal.name}
                  onChange={(e) => setCreateFolderModal((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="VD: Mùa Giáng Sinh, Ảnh Bìa Lễ..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <div>
                <label htmlFor="create-folder-parent" className="mb-1 block font-semibold text-slate-700">
                  Đặt trong
                </label>
                <CustomSelect
                  id="create-folder-parent"
                  value={createFolderModal.parentId ?? ""}
                  onChange={(val) => {
                    const nextParentId = val || null;
                    const nextParent = nextParentId ? foldersById.get(nextParentId) ?? null : null;
                    setCreateFolderModal((prev) => ({
                      ...prev,
                      parentId: nextParentId,
                      visibility: nextParent ? nextParent.visibility : prev.visibility,
                    }));
                  }}
                  options={[
                    { value: "", label: "Thư mục gốc (Cấp cao nhất)" },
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

              {canUploadPublic && (
                <div>
                  <label className="mb-1.5 block font-semibold text-slate-700">Chế độ chia sẻ</label>
                  {createModalParentFolder ? (
                    <div
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-3 py-2.5 font-medium",
                        createModalParentFolder.visibility === "public"
                          ? "border-violet-200 bg-violet-50 text-violet-800"
                          : "border-slate-200 bg-slate-50 text-slate-700",
                      )}
                    >
                      {createModalParentFolder.visibility === "public" ? (
                        <Globe className="size-4 shrink-0" />
                      ) : (
                        <Lock className="size-4 shrink-0" />
                      )}
                      <span>
                        Tự động kế thừa chế độ{" "}
                        <strong>{createModalParentFolder.visibility === "public" ? "Công khai" : "Riêng tư"}</strong>{" "}
                        của thư mục cha.
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setCreateFolderModal((prev) => ({ ...prev, visibility: "private" }))}
                        className={cn(
                          "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition",
                          createFolderModal.visibility === "private"
                            ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900/15"
                            : "border-slate-200 bg-white hover:bg-slate-50",
                        )}
                      >
                        <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                          <Lock className="size-3.5" /> Riêng tư
                        </span>
                        <span className="text-[11px] text-slate-500">Chỉ mình bạn xem được.</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCreateFolderModal((prev) => ({ ...prev, visibility: "public" }))}
                        className={cn(
                          "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition",
                          createFolderModal.visibility === "public"
                            ? "border-violet-600 bg-violet-50/70 ring-1 ring-violet-500/20"
                            : "border-slate-200 bg-white hover:bg-slate-50",
                        )}
                      >
                        <span className="inline-flex items-center gap-1.5 font-bold text-violet-800">
                          <Globe className="size-3.5" /> Công khai
                        </span>
                        <span className="text-[11px] text-slate-500">Mọi ảnh bên trong đều công khai.</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {folderModalError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {folderModalError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 rounded-b-2xl border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => setCreateFolderModal((prev) => ({ ...prev, open: false }))}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={folderModalSubmitting || !createFolderModal.name.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {folderModalSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                Tạo thư mục
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Folder Modal */}
      {renamingFolder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-folder-title"
          className="animate-modal-backdrop fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) setRenamingFolder(null);
          }}
        >
          <form
            onSubmit={(e) => void handleRenameFolderSubmit(e)}
            className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 id="rename-folder-title" className="text-sm font-bold text-slate-900">
                Đổi tên thư mục
              </h3>
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => setRenamingFolder(null)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <input
                autoFocus
                required
                maxLength={80}
                value={renamingFolder.value}
                onChange={(e) => setRenamingFolder((prev) => (prev ? { ...prev, value: e.target.value } : null))}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
              {folderModalError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {folderModalError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => setRenamingFolder(null)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={folderModalSubmitting || !renamingFolder.value.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {folderModalSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                Lưu tên mới
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Toggle Folder Visibility Modal (Admin / Moderator only) */}
      {togglingVisibilityFolder && (
        <div
          role="dialog"
          aria-modal="true"
          className="animate-modal-backdrop fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) setTogglingVisibilityFolder(null);
          }}
        >
          <div className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl",
                    togglingVisibilityFolder.visibility === "public"
                      ? "bg-slate-100 text-slate-700"
                      : "bg-violet-100 text-violet-700",
                  )}
                >
                  {togglingVisibilityFolder.visibility === "public" ? (
                    <Lock className="size-5" />
                  ) : (
                    <Globe className="size-5" />
                  )}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {togglingVisibilityFolder.visibility === "public"
                      ? `Chuyển "${togglingVisibilityFolder.name}" sang Riêng tư?`
                      : `Chia sẻ Công khai "${togglingVisibilityFolder.name}"?`}
                  </h3>
                  <p className="mt-1.5 leading-relaxed text-slate-600">
                    {togglingVisibilityFolder.visibility === "public" ? (
                      <>
                        Toàn bộ{" "}
                        <strong className="text-slate-900">
                          {folderTotalImageCounts.get(togglingVisibilityFolder.id) ?? 0} hình ảnh
                        </strong>{" "}
                        và thư mục con bên trong sẽ chuyển sang <strong>Riêng tư</strong> — chỉ mình bạn nhìn thấy.
                      </>
                    ) : (
                      <>
                        Toàn bộ{" "}
                        <strong className="text-slate-900">
                          {folderTotalImageCounts.get(togglingVisibilityFolder.id) ?? 0} hình ảnh
                        </strong>{" "}
                        và thư mục con bên trong sẽ chuyển sang <strong>Công khai</strong> để mọi người dùng có thể xem và sử dụng.
                      </>
                    )}
                  </p>
                </div>
              </div>
              {folderModalError && (
                <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {folderModalError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => setTogglingVisibilityFolder(null)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => void handleConfirmToggleFolderVisibility()}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-50",
                  togglingVisibilityFolder.visibility === "public"
                    ? "bg-slate-900 hover:bg-slate-800"
                    : "bg-violet-700 hover:bg-violet-800",
                )}
              >
                {folderModalSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                {togglingVisibilityFolder.visibility === "public" ? "Chuyển sang Riêng tư" : "Xác nhận Công khai"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Folder Modal */}
      {deletingFolder && (
        <div
          role="dialog"
          aria-modal="true"
          className="animate-modal-backdrop fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) setDeletingFolder(null);
          }}
        >
          <div className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Xóa thư mục &ldquo;{deletingFolder.name}&rdquo;?</h3>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    Thư mục và các thư mục con của nó sẽ bị gỡ bỏ. <strong>Không có ảnh nào bị xóa</strong> — các hình ảnh bên trong sẽ được chuyển ra thư mục gốc.
                  </p>
                </div>
              </div>
              {folderModalError && (
                <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {folderModalError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => setDeletingFolder(null)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => void handleConfirmDeleteFolder()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {folderModalSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                Xóa thư mục
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Confirmation Dialog */}
      {bulkDeleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="animate-modal-backdrop fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isRunningBulk) setBulkDeleteModalOpen(false);
          }}
        >
          <div className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Xóa vĩnh viễn {selectedIds.size} ảnh đã chọn?</h3>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    Các tệp ảnh sẽ bị xóa vĩnh viễn khỏi kho lưu trữ. Nếu bài trình chiếu cũ đang dùng ảnh này, ảnh trên slide đó sẽ không còn hiển thị.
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
                onClick={() => void handleBulkDelete()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {isRunningBulk && <Loader2 className="size-3.5 animate-spin" />}
                Xóa vĩnh viễn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Item Delete Confirmation Dialog */}
      {deletingTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="animate-modal-backdrop fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            const key = deletingTarget.id ?? deletingTarget.objectPath;
            if (e.target === e.currentTarget && !busyMap[key]) setDeletingTarget(null);
          }}
        >
          <div className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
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
                    Tệp ảnh sẽ bị xóa vĩnh viễn khỏi kho lưu trữ. Hãy chắc chắn ảnh này không còn đang dùng trong bài trình chiếu quan trọng.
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
