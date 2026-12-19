"use client";

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FolderPlus,
  Globe,
  Loader2,
  Lock,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type DragEvent, type FormEvent } from "react";

import { deleteUploadedFile } from "@/app/account/actions";
import { AssetGrid } from "@/components/image-library/asset-grid";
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
import type { ImageVisibility } from "@/lib/library-images";
import { cn } from "@/lib/utils";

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
 * Hệ thống Quản lý Kho Hình ảnh kiểu Google Drive:
 * - Hiển thị trực tiếp Thư mục và Tệp hình ảnh ở vùng xem chính, bấm vào thư mục để duyệt sâu kèm breadcrumb.
 * - Phân quyền 2 chế độ: Công khai hoàn toàn (`public`) và Riêng tư (`private`).
 * - Chỉ Admin / Quản trị viên (moderator) mới được tạo hoặc chuyển thư mục sang Công khai; người dùng thường ẩn hoàn toàn tùy chọn chia sẻ công khai.
 * - Kế thừa tuyệt đối: thư mục Công khai thì toàn bộ thư mục con & ảnh bên trong đều Công khai, và ngược lại.
 * - Đổi tên, đổi chế độ hoặc di chuyển thư mục KHÔNG đổi object_path trên R2, bảo toàn 100% các slide đã lưu.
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
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [uploadDialogState, setUploadDialogState] = useState<{
    open: boolean;
    files?: File[];
    folderId?: string | null;
  }>({ open: false });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<UserLibraryImageItem | null>(null);
  const [busyMap, setBusyMap] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [referenceNow, setReferenceNow] = useState<number>(() => Date.now());

  // Folder Modals (Create / Rename / Toggle Visibility / Delete)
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
  const ownedFolders = useMemo(() => folders.filter((f) => f.isOwner), [folders]);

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

  // Tính tổng số ảnh (kể cả trong thư mục con) và số thư mục con trực tiếp cho từng thư mục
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

  // Tập thư mục con khi đang chọn một thư mục cha (dùng khi tìm kiếm trong nhánh thư mục)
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

  // Danh sách Thư mục hiển thị trực tiếp ở vùng xem chính (kiểu Google Drive)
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
      // Đang mở 1 thư mục cụ thể: hiện các thư mục con trực tiếp bên trong nó
      list = folders.filter((f) => f.parentId === selectedFolder && matchesFilters(f));
    } else {
      // Ở cấp gốc: chỉ hiện thư mục trong các view chính (Tất cả / Ảnh của tôi / Ảnh công khai)
      if (activeView === "recent" || activeView === "favorites") return [];
      list = folders.filter((f) => {
        if (f.parentId !== null) return false;
        if (activeView === "mine" && !f.isOwner) return false;
        if (activeView === "public" && f.visibility !== "public") return false;
        return matchesFilters(f);
      });
    }

    return [...list].sort((a, b) => {
      // Ưu tiên thư mục Công khai hoặc sắp xếp theo tên
      if (a.visibility !== b.visibility) return a.visibility === "public" ? -1 : 1;
      return a.name.localeCompare(b.name, "vi");
    });
  }, [folders, foldersReady, selectedFolder, activeView, visibilityFilter, debouncedQuery]);

  // Danh sách Hình ảnh hiển thị ở vùng xem chính (kiểu Google Drive)
  const filteredAndSorted = useMemo(() => {
    const now = referenceNow;
    const needle = debouncedQuery.toLocaleLowerCase("vi");
    const isSearchingOrFilteringFlat = Boolean(needle) || formatFilter !== "all" || dateFilter !== "all";

    const list = images.filter((item) => {
      // 1. Folder scope
      if (activeFolderSubtree) {
        if (isSearchingOrFilteringFlat) {
          // Khi đang tìm kiếm/lọc bên trong thư mục: tìm xuyên suốt nhánh con
          if (!item.folderId || !activeFolderSubtree.has(item.folderId)) return false;
        } else {
          // Mặc định kiểu Google Drive: chỉ hiện ảnh nằm trực tiếp trong thư mục đang mở
          if (item.folderId !== selectedFolder) return false;
        }
      } else {
        // 2. Collection view (ở cấp gốc)
        if (activeView === "mine" && !item.isOwner) return false;
        if (activeView === "public" && item.visibility !== "public") return false;
        if (activeView === "favorites" && !(item.isOwner && item.isFavorite)) return false;
        if (activeView === "recent") {
          const ts = Date.parse(item.createdAt || item.lastChanged);
          if (Number.isNaN(ts) || ts < now - 7 * 24 * 60 * 60 * 1000) return false;
        }

        // Kiểu Google Drive: ở view Tất cả / Ảnh của tôi / Ảnh công khai khi không tìm kiếm,
        // chỉ hiện ảnh cấp gốc (chưa nằm trong thư mục) ở dưới khu vực Thư mục
        if (
          !isSearchingOrFilteringFlat &&
          (activeView === "all" || activeView === "mine" || activeView === "public") &&
          item.folderId &&
          foldersById.has(item.folderId)
        ) {
          return false;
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
      notifySuccess(
        `Đã tạo thư mục "${payload.folder.name}" (${payload.folder.visibility === "public" ? "Công khai" : "Riêng tư"}).`,
      );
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
      notifySuccess("Đã cập nhật tên thư mục.");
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
      notifySuccess("Đã xóa thư mục. Các hình ảnh bên trong đã chuyển về mục Chưa phân loại.");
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

  // Bulk & Drag-and-Drop Move Operations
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
      if (!res.ok) throw new Error(payload?.error ?? "Không thể di chuyển các ảnh đã chọn.");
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
      setSelectedIds(new Set());
      setIsSelectionMode(false);
      notifySuccess(
        targetName
          ? `Đã di chuyển ${movedSet.size} ảnh vào "${targetName}"${nextVis ? ` (${nextVis === "public" ? "Công khai" : "Riêng tư"})` : ""}.`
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
        notifyError("Bạn chỉ có thể di chuyển vào thư mục thuộc quyền sở hữu của mình.");
        return;
      }
      // Chống thả vào thư mục con của chính nó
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
          : `Đã đưa thư mục "${source.name}" ra cấp gốc.`,
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể di chuyển thư mục.");
    } finally {
      setItemBusy(sourceFolderId, false);
      if (targetParentId) setItemBusy(targetParentId, false);
    }
  }

  async function handleBulkMove(folderId: string | null) {
    await handleMoveImagesByIds(Array.from(selectedIds), folderId);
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
      setIsSelectionMode(false);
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
      setIsSelectionMode(false);
      if (payload?.failedIds && payload.failedIds.length > 0) {
        notifyError(`Đã xóa ${deletedSet.size} ảnh, còn ${payload.failedIds.length} ảnh chưa thể xóa.`);
      } else {
        notifySuccess(`Đã xóa ${deletedSet.size} ảnh khỏi kho lưu trữ.`);
      }
    } catch (err) {
      notifyError(err instanceof Error ? err.message : "Không thể xóa hàng loạt.");
    }
  }

  // Workspace Drag & Drop (chỉ kích hoạt overlay khi kéo tệp thật từ máy tính)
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

  const currentFolder =
    selectedFolder !== "all" ? foldersById.get(selectedFolder) ?? null : null;
  const defaultUploadFolderId = currentFolder?.isOwner ? currentFolder.id : null;
  const canCreateFolderHere = foldersReady && (!currentFolder || currentFolder.isOwner);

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

      {/* Main Split Workspace: Left Sidebar + Right Google-Drive View */}
      <div className="flex items-start gap-5">
        <LibrarySidebar
          activeView={activeView}
          onSelectView={setActiveView}
          selectedFolder={selectedFolder}
          onSelectFolder={setSelectedFolder}
          foldersReady={foldersReady}
          canCreateFolderHere={canCreateFolderHere}
          viewCounts={viewCounts}
          onRequestCreateFolder={() => openCreateFolderModal(defaultUploadFolderId)}
          onOpenUpload={() => setUploadDialogState({ open: true, folderId: defaultUploadFolderId })}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <div className="min-w-0 flex-1 space-y-5">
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
            onOpenUpload={() => setUploadDialogState({ open: true, folderId: defaultUploadFolderId })}
            onOpenCreateFolder={() => openCreateFolderModal(defaultUploadFolderId)}
            onRequestToggleCurrentFolderVisibility={(folder) => {
              setFolderModalError(null);
              setTogglingVisibilityFolder(folder);
            }}
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
            isSelectionMode={isSelectionMode}
            onToggleSelectionMode={() => {
              setIsSelectionMode((prev) => {
                if (prev) setSelectedIds(new Set());
                return !prev;
              });
            }}
            selectedCount={selectedIds.size}
            selectableVisibleCount={selectableVisibleIds.length}
            onSelectAllVisible={() => setSelectedIds(new Set(selectableVisibleIds))}
            onClearSelection={() => {
              setSelectedIds(new Set());
              setIsSelectionMode(false);
            }}
            onBulkMove={handleBulkMove}
            onBulkFavorite={handleBulkFavorite}
            onBulkDelete={handleBulkDelete}
            onDropImagesToTarget={(ids, targetFolderId) => void handleMoveImagesByIds(ids, targetFolderId)}
            onDropFolderToTarget={(sourceFolderId, targetParentId) =>
              void handleMoveFolderToParent(sourceFolderId, targetParentId)
            }
          />

          {/* Folders Section (Google Drive Style) */}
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
                setIsSelectionMode(false);
              }}
              onRequestRename={(folder) => {
                setFolderModalError(null);
                setRenamingFolder({ folder, value: folder.name });
              }}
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

          {/* Files / Images Section */}
          {(isLoading || filteredAndSorted.length > 0 || visibleFolders.length === 0) && (
            <section className="space-y-2.5">
              {!isLoading && visibleFolders.length > 0 && filteredAndSorted.length > 0 && (
                <h2 className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Tệp hình ảnh ({filteredAndSorted.length})
                </h2>
              )}
              <AssetGrid
                items={filteredAndSorted}
                totalCount={images.length}
                isLoading={isLoading}
                layoutMode={layoutMode}
                foldersById={foldersById}
                isSelectionMode={isSelectionMode}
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
                onOpenUpload={() => setUploadDialogState({ open: true, folderId: defaultUploadFolderId })}
                onOpenCreateFolder={() => openCreateFolderModal(defaultUploadFolderId)}
                canCreateFolderHere={canCreateFolderHere}
                busyMap={busyMap}
              />
            </section>
          )}
        </div>
      </div>

      {/* Asset Preview Drawer/Dialog */}
      {previewItem && (
        <AssetPreviewDrawer
          key={previewItem.id ?? previewItem.objectPath}
          item={previewItem}
          isBusy={Boolean(busyMap[previewItem.id ?? previewItem.objectPath])}
          onClose={() => setPreviewItemId(null)}
          onRename={handleRenameAsset}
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
            notifySuccess("Đã tải hình ảnh mới lên kho tài nguyên.");
          }}
        />
      )}

      {/* Create Folder Modal */}
      {createFolderModal.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-folder-title"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) {
              setCreateFolderModal((prev) => ({ ...prev, open: false }));
            }
          }}
        >
          <form
            onSubmit={(e) => void handleCreateFolderSubmit(e)}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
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
                  className="h-9.5 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Vị trí thư mục</label>
                <select
                  value={createFolderModal.parentId ?? ""}
                  onChange={(e) => {
                    const nextParentId = e.target.value || null;
                    const nextParent = nextParentId ? foldersById.get(nextParentId) ?? null : null;
                    setCreateFolderModal((prev) => ({
                      ...prev,
                      parentId: nextParentId,
                      visibility: nextParent ? nextParent.visibility : prev.visibility,
                    }));
                  }}
                  className="h-9.5 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-800 outline-none focus:border-violet-400"
                >
                  <option value="">Thư mục gốc (Cấp cao nhất)</option>
                  {ownedFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                      {canUploadPublic ? ` (${f.visibility === "public" ? "Công khai" : "Riêng tư"})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Chỉ Admin / Quản trị viên mới thấy lựa chọn chế độ Công khai / Riêng tư */}
              {canUploadPublic && (
                <div>
                  <label className="mb-1.5 block font-semibold text-slate-700">Chế độ chia sẻ thư mục</label>
                  {createModalParentFolder ? (
                    <div
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-3 py-2.5 font-semibold",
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
                        Thư mục con tự động kế thừa chế độ{" "}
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
                        <span className="text-[11px] text-slate-500">Chỉ mình bạn xem được thư mục và ảnh bên trong.</span>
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
                          <Globe className="size-3.5" /> Công khai hoàn toàn
                        </span>
                        <span className="text-[11px] text-slate-500">Mọi ảnh tải vào đều công khai cho toàn hệ thống.</span>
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

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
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
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) setRenamingFolder(null);
          }}
        >
          <form
            onSubmit={(e) => void handleRenameFolderSubmit(e)}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 id="rename-folder-title" className="text-sm font-bold text-slate-900">
                Đổi tên thư mục
              </h3>
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => setRenamingFolder(null)}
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
                className="h-9.5 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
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
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) setTogglingVisibilityFolder(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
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
                      ? `Chuyển thư mục "${togglingVisibilityFolder.name}" sang Riêng tư?`
                      : `Chia sẻ Công khai thư mục "${togglingVisibilityFolder.name}"?`}
                  </h3>
                  <p className="mt-1.5 leading-relaxed text-slate-600">
                    {togglingVisibilityFolder.visibility === "public" ? (
                      <>
                        Toàn bộ{" "}
                        <strong className="text-slate-900">
                          {folderTotalImageCounts.get(togglingVisibilityFolder.id) ?? 0} hình ảnh
                        </strong>{" "}
                        và các thư mục con bên trong sẽ tự động chuyển sang <strong>Riêng tư</strong> — chỉ mình bạn nhìn thấy.
                      </>
                    ) : (
                      <>
                        Toàn bộ{" "}
                        <strong className="text-slate-900">
                          {folderTotalImageCounts.get(togglingVisibilityFolder.id) ?? 0} hình ảnh
                        </strong>{" "}
                        và các thư mục con bên trong sẽ tự động chuyển sang <strong>Công khai hoàn toàn</strong> để mọi người dùng trong hệ thống có thể xem và sử dụng.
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
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) setDeletingFolder(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Xóa thư mục &ldquo;{deletingFolder.name}&rdquo;?</h3>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    Thư mục và các thư mục con của nó sẽ bị gỡ bỏ. <strong>Không có tệp ảnh nào bị xóa</strong> — mọi hình ảnh bên trong sẽ tự động chuyển về mục <em>Chưa phân loại</em> và các slide đang dùng ảnh vẫn hoạt động bình thường.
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
