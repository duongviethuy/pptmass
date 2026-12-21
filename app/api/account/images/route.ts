import { unstable_rethrow } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";

import { getCurrentUser, getUserRole, resolveProfileDisplayNames } from "@/lib/auth";
import { formatDateTimeVi } from "@/lib/format";
import {
  buildLibraryImageUrl,
  sanitizeImageDisplayName,
  type ImageVisibility,
} from "@/lib/library-images";
import { isR2StorageConfigured, listR2FilesRecursive } from "@/lib/r2-storage";
import { isMissingColumnError, isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

export type UserLibraryFolderItem = {
  id: string;
  parentId: string | null;
  name: string;
  visibility: ImageVisibility;
  ownerId: string;
  ownerName: string;
  isOwner: boolean;
  canManage: boolean;
  canChangeVisibility: boolean;
  createdAt: string;
};

export type UserLibraryImageItem = {
  id: string | null;
  folderId: string | null;
  objectPath: string;
  publicUrl: string;
  fileName: string;
  displayName: string;
  visibility: ImageVisibility;
  isFavorite: boolean;
  mimeType: string;
  format: string;
  width: number | null;
  height: number | null;
  ownerId: string;
  ownerName: string;
  isOwner: boolean;
  canRename: boolean;
  canChangeVisibility: boolean;
  canMove: boolean;
  canDelete: boolean;
  sizeBytes: number;
  createdAt: string;
  lastChanged: string;
  lastChangedLabel: string;
};

type LibraryImageDbRow = {
  id: string;
  owner_id: string;
  folder_id?: string | null;
  object_path: string;
  display_name: string;
  visibility: ImageVisibility;
  is_favorite?: boolean | null;
  size_bytes: number;
  mime_type?: string | null;
  width?: number | null;
  height?: number | null;
  created_at: string;
  updated_at: string;
};

type LibraryFolderDbRow = {
  id: string;
  owner_id: string;
  parent_id: string | null;
  name: string;
  visibility: ImageVisibility;
  created_at: string;
};

function inferFormatLabel(mimeType?: string | null, fileName?: string): string {
  const mime = (mimeType ?? "").toLowerCase();
  if (mime.includes("png")) return "PNG";
  if (mime.includes("webp")) return "WEBP";
  if (mime.includes("gif")) return "GIF";
  if (mime.includes("avif")) return "AVIF";
  if (mime.includes("jpeg") || mime.includes("jpg")) return "JPG";

  const ext = (fileName ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (ext === "png") return "PNG";
  if (ext === "webp") return "WEBP";
  if (ext === "gif") return "GIF";
  if (ext === "avif") return "AVIF";
  return "JPG";
}

/**
 * Trả về danh sách hình ảnh và cây thư mục của người dùng hiện tại (ảnh `private` của chính mình + toàn bộ ảnh `public`).
 * Tự động đồng bộ (lazy backfill) ảnh cũ đã tải lên `users/{userId}/` trên R2 vào bảng `public.library_images`.
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để xem thư viện ảnh." }, { status: 401 });
    }

    const forceSyncR2 = request.nextUrl.searchParams.get("sync") === "1";
    const r2Ready = isR2StorageConfigured();

    // Chạy song song 4 truy vấn độc lập để loại bỏ waterfall
    const [role, currentUserProfile, foldersRes, fullQuery] = await Promise.all([
      getUserRole(user.id),
      getCurrentUser(),
      supabase
        .from("library_folders")
        .select("id, owner_id, parent_id, name, visibility, created_at")
        .or(`visibility.eq.public,owner_id.eq.${user.id}`)
        .order("name", { ascending: true }),
      supabase
        .from("library_images")
        .select("id, owner_id, folder_id, object_path, display_name, visibility, is_favorite, size_bytes, mime_type, width, height, created_at, updated_at")
        .or(`visibility.eq.public,owner_id.eq.${user.id}`)
        .order("created_at", { ascending: false }),
    ]);

    const currentDisplayName =
      currentUserProfile?.name?.trim() ||
      (typeof user.user_metadata?.display_name === "string" ? user.user_metadata.display_name.trim() : "") ||
      user.email?.split("@")[0] ||
      "Thành viên";
    const canUploadPublic = role === "admin" || role === "moderator";

    let foldersReady = true;
    let rawFolderRows: LibraryFolderDbRow[] = [];
    if (foldersRes.error) {
      if (isMissingTableError(foldersRes.error)) {
        foldersReady = false;
      } else {
        console.error("[api/account/images] Failed to query library_folders:", foldersRes.error.code, foldersRes.error.message);
      }
    } else {
      rawFolderRows = (foldersRes.data ?? []) as LibraryFolderDbRow[];
    }

    // Đọc danh sách ảnh (ưu tiên đầy đủ cột mở rộng, fallback về cột cơ bản nếu chưa chạy migration mới)
    let extendedColumnsReady = true;
    let dbRows: LibraryImageDbRow[] | null = null;
    let dbError: { code?: string; message?: string } | null = null;

    if (!fullQuery.error) {
      dbRows = (fullQuery.data ?? []) as LibraryImageDbRow[];
    } else if (isMissingColumnError(fullQuery.error)) {
      extendedColumnsReady = false;
      const legacyQuery = await supabase
        .from("library_images")
        .select("id, owner_id, object_path, display_name, visibility, size_bytes, mime_type, width, height, created_at, updated_at")
        .or(`visibility.eq.public,owner_id.eq.${user.id}`)
        .order("created_at", { ascending: false });
      dbRows = (legacyQuery.data ?? null) as LibraryImageDbRow[] | null;
      dbError = legacyQuery.error;
    } else {
      dbError = fullQuery.error;
    }

    // Dự phòng nếu bảng `library_images` chưa được chạy SQL migration trên Supabase
    if (dbError || !dbRows) {
      if (dbError && !isMissingTableError(dbError)) {
        console.error("[api/account/images] Failed to query library_images:", dbError.code, dbError.message);
      }

      const rawFiles = r2Ready ? await listR2FilesRecursive(`users/${user.id}`) : [];
      const avatarPath = `users/${user.id}/avatar.jpg`;
      const fallbackImages: UserLibraryImageItem[] = rawFiles
        .filter(
          (item) =>
            !item.fileName.toLowerCase().endsWith(".pdf") &&
            item.objectPath !== avatarPath &&
            !item.objectPath.startsWith(`users/${user.id}/avatar.`),
        )
        .sort((a, b) => b.lastChanged.localeCompare(a.lastChanged))
        .map((item) => ({
          id: null,
          folderId: null,
          objectPath: item.objectPath,
          publicUrl: item.publicUrl,
          fileName: item.fileName,
          displayName: item.fileName,
          visibility: "private",
          isFavorite: false,
          mimeType: item.contentType || "image/jpeg",
          format: inferFormatLabel(item.contentType, item.fileName),
          width: null,
          height: null,
          ownerId: user.id,
          ownerName: currentDisplayName,
          isOwner: true,
          canRename: false,
          canChangeVisibility: false,
          canMove: false,
          canDelete: true,
          sizeBytes: item.sizeBytes,
          createdAt: item.lastChanged,
          lastChanged: item.lastChanged,
          lastChangedLabel: item.lastChanged ? formatDateTimeVi(item.lastChanged) : "",
        }));

      return NextResponse.json(
        {
          images: fallbackImages,
          folders: [] as UserLibraryFolderItem[],
          role,
          canUploadPublic,
          metadataReady: false,
          foldersReady: false,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    let rows = dbRows;
    // Chỉ quét đồng bộ R2 khi user chưa có ảnh nào trong `library_images` hoặc chủ động yêu cầu `?sync=1`
    const hasOwnLibraryImages = rows.some((row) => row.owner_id === user.id);
    if (r2Ready && (forceSyncR2 || !hasOwnLibraryImages)) {
      const knownPaths = new Set(rows.map((row) => row.object_path));
      const rawUserFiles = await listR2FilesRecursive(`users/${user.id}`);
      const avatarPath = `users/${user.id}/avatar.jpg`;
      const missingFiles = rawUserFiles.filter(
        (item) =>
          !knownPaths.has(item.objectPath) &&
          !item.fileName.toLowerCase().endsWith(".pdf") &&
          item.objectPath !== avatarPath &&
          !item.objectPath.startsWith(`users/${user.id}/avatar.`),
      );

      if (missingFiles.length > 0) {
        const toInsert = missingFiles.map((item) => ({
          owner_id: user.id,
          object_path: item.objectPath,
          display_name: sanitizeImageDisplayName(item.fileName, item.fileName),
          visibility: "private" as const,
          size_bytes: item.sizeBytes,
          mime_type: item.contentType || "image/jpeg",
        }));

        const selectCols = extendedColumnsReady
          ? "id, owner_id, folder_id, object_path, display_name, visibility, is_favorite, size_bytes, mime_type, width, height, created_at, updated_at"
          : "id, owner_id, object_path, display_name, visibility, size_bytes, mime_type, width, height, created_at, updated_at";

        const { data: insertedRows, error: backfillError } = await supabase
          .from("library_images")
          .upsert(toInsert, { onConflict: "object_path", ignoreDuplicates: true })
          .select(selectCols);

        if (!backfillError && insertedRows && insertedRows.length > 0) {
          rows = [...(insertedRows as unknown as LibraryImageDbRow[]), ...rows].sort((a, b) =>
            b.created_at.localeCompare(a.created_at),
          );
        }
      }
    }

    const ownerNamesMap = await resolveProfileDisplayNames(
      [...rows.map((row) => row.owner_id), ...rawFolderRows.map((f) => f.owner_id)],
      [{ id: user.id, name: currentDisplayName }],
    );

    const folders: UserLibraryFolderItem[] = rawFolderRows.map((f) => {
      const isOwner = f.owner_id === user.id;
      const parentId = f.parent_id ?? null;
      return {
        id: f.id,
        parentId,
        name: f.name,
        visibility: f.visibility,
        ownerId: f.owner_id,
        ownerName: ownerNamesMap.get(f.owner_id) || (isOwner ? currentDisplayName : "Quản trị viên"),
        isOwner,
        canManage: isOwner,
        canChangeVisibility: isOwner && canUploadPublic && parentId === null,
        createdAt: f.created_at,
      };
    });

    const images: UserLibraryImageItem[] = rows.map((row) => {
      const isOwner = row.owner_id === user.id;
      const fileName = row.object_path.split("/").pop() ?? row.display_name;
      const timestamp = row.updated_at || row.created_at;
      const ownerName = ownerNamesMap.get(row.owner_id) || (isOwner ? currentDisplayName : "Quản trị viên");
      const mimeType = row.mime_type || "image/jpeg";
      const folderId = row.folder_id ?? null;

      return {
        id: row.id,
        folderId,
        objectPath: row.object_path,
        publicUrl: buildLibraryImageUrl(row.id),
        fileName,
        displayName: row.display_name,
        visibility: row.visibility,
        isFavorite: Boolean(row.is_favorite),
        mimeType,
        format: inferFormatLabel(mimeType, fileName),
        width: typeof row.width === "number" ? row.width : null,
        height: typeof row.height === "number" ? row.height : null,
        ownerId: row.owner_id,
        ownerName,
        isOwner,
        canRename: isOwner,
        canChangeVisibility: isOwner && canUploadPublic && folderId === null,
        canMove: isOwner && foldersReady && extendedColumnsReady,
        canDelete: isOwner,
        sizeBytes: Number(row.size_bytes) || 0,
        createdAt: row.created_at,
        lastChanged: timestamp,
        lastChangedLabel: timestamp ? formatDateTimeVi(timestamp) : "",
      };
    });

    return NextResponse.json(
      {
        images,
        folders,
        role,
        canUploadPublic,
        metadataReady: true,
        foldersReady: foldersReady && extendedColumnsReady,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("[api/account/images] Failed to list user images:", error);
    return NextResponse.json({ error: "Không thể tải thư viện ảnh của bạn." }, { status: 500 });
  }
}
