import type {
  UserLibraryFolderItem,
  UserLibraryImageItem,
} from "@/app/api/account/images/route";

export type { UserLibraryFolderItem, UserLibraryImageItem };

export type LibraryViewId = "all" | "mine" | "public" | "recent" | "favorites";

export type LibrarySortId = "newest" | "oldest" | "name_asc" | "name_desc" | "size_desc";

export type LibraryFormatFilter = "all" | "JPG" | "PNG" | "WEBP" | "GIF";

export type LibraryDateFilter = "all" | "7d" | "30d";

export type LibraryVisibilityFilter = "all" | "private" | "public";

export type LibraryLayoutMode = "grid" | "list";

/**
 * `"all"` = không lọc theo thư mục;
 * `"__root__"` = chỉ ảnh chưa phân vào thư mục (`folderId === null`);
 * `<uuid>` = ảnh nằm trong thư mục cụ thể.
 */
export type SelectedFolderScope = "all" | "__root__" | string;

export type UploadItemStatus = "pending" | "uploading" | "success" | "error" | "cancelled";

export type UploadQueueItem = {
  uid: string;
  file: File;
  status: UploadItemStatus;
  progress: number;
  error?: string;
  uploadedUrl?: string;
};
