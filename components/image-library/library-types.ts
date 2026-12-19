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
 * `"all"` = đang ở cấp gốc của bộ sưu tập hiện tại;
 * `<uuid>` = đang mở bên trong thư mục có mã tương ứng.
 */
export type SelectedFolderScope = "all" | string;

export type UploadItemStatus = "pending" | "uploading" | "success" | "error" | "cancelled";

export type UploadQueueItem = {
  uid: string;
  file: File;
  status: UploadItemStatus;
  progress: number;
  error?: string;
  uploadedUrl?: string;
};

/** Dữ liệu kéo-thả nội bộ kiểu Google Drive giữa ảnh, thư mục và breadcrumb. */
export const DRIVE_DRAG_MIME = "application/x-pptmass-drive-item";

export type DriveDragPayload =
  | { kind: "images"; ids: string[] }
  | { kind: "folder"; id: string };

export function parseDriveDragPayload(dataTransfer: DataTransfer): DriveDragPayload | null {
  const raw = dataTransfer.getData(DRIVE_DRAG_MIME);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.kind === "folder" && typeof obj.id === "string" && obj.id) {
      return { kind: "folder", id: obj.id };
    }
    if (obj.kind === "images" && Array.isArray(obj.ids)) {
      const ids = obj.ids.filter((v): v is string => typeof v === "string" && v.length > 0);
      if (ids.length > 0) return { kind: "images", ids };
    }
  } catch {
    return null;
  }
  return null;
}
