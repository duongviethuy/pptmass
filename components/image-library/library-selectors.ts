import type {
  LibraryDateFilter,
  LibraryFormatFilter,
  LibrarySortId,
  LibraryViewId,
  LibraryVisibilityFilter,
  SelectedFolderScope,
  UserLibraryFolderItem,
  UserLibraryImageItem,
} from "@/components/image-library/library-types";

/** Đếm số lượng mục hiển thị cho từng tab điều hướng trên Sidebar thư viện ảnh. */
export function computeLibraryViewCounts(params: {
  images: UserLibraryImageItem[];
  folders: UserLibraryFolderItem[];
  foldersReady: boolean;
  foldersById: Map<string, UserLibraryFolderItem>;
  referenceNow: number;
}): Record<LibraryViewId, number> {
  const { images, folders, foldersReady, foldersById, referenceNow } = params;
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
}

/** Tính tổng số ảnh (gồm cả thư mục con) và số thư mục con trực tiếp cho từng thư mục. */
export function computeFolderCounts(
  folders: UserLibraryFolderItem[],
  images: UserLibraryImageItem[],
  foldersById: Map<string, UserLibraryFolderItem>,
): {
  folderTotalImageCounts: Map<string, number>;
  folderSubfolderCounts: Map<string, number>;
} {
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
}

/** Thu thập tập hợp ID của thư mục hiện tại và toàn bộ các thư mục con cháu bên trong. */
export function collectFolderSubtree(
  folders: UserLibraryFolderItem[],
  selectedFolder: SelectedFolderScope,
): Set<string> | null {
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
}

/** Lọc và sắp xếp danh sách thư mục hiển thị theo ngữ cảnh hiện tại (thư mục đang mở, tab và bộ lọc). */
export function filterVisibleFolders(params: {
  folders: UserLibraryFolderItem[];
  foldersReady: boolean;
  selectedFolder: SelectedFolderScope;
  activeView: LibraryViewId;
  visibilityFilter: LibraryVisibilityFilter;
  debouncedQuery: string;
}): UserLibraryFolderItem[] {
  const { folders, foldersReady, selectedFolder, activeView, visibilityFilter, debouncedQuery } = params;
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
}

/** Lọc và sắp xếp danh sách hình ảnh theo thư mục, tab, từ khóa, định dạng, thời gian và thứ tự sắp xếp. */
export function filterAndSortLibraryImages(params: {
  images: UserLibraryImageItem[];
  selectedFolder: SelectedFolderScope;
  activeFolderSubtree: Set<string> | null;
  activeView: LibraryViewId;
  visibilityFilter: LibraryVisibilityFilter;
  formatFilter: LibraryFormatFilter;
  dateFilter: LibraryDateFilter;
  debouncedQuery: string;
  foldersById: Map<string, UserLibraryFolderItem>;
  sortBy: LibrarySortId;
  referenceNow: number;
}): UserLibraryImageItem[] {
  const {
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
  } = params;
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
}

/** Trả về danh sách thư mục đích hợp lệ khi di chuyển một thư mục (loại bỏ chính nó và các thư mục con cháu). */
export function getValidMoveTargetFolders(
  ownedFolders: UserLibraryFolderItem[],
  movingFolderId: string | null,
): UserLibraryFolderItem[] {
  if (!movingFolderId) return ownedFolders;
  const forbidden = new Set<string>([movingFolderId]);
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
}
