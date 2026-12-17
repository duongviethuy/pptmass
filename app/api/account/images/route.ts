import { NextResponse } from "next/server";

import { getUserRole, type UserRole } from "@/lib/auth";
import { formatDateTimeVi } from "@/lib/format";
import {
  buildLibraryImageUrl,
  sanitizeImageDisplayName,
  type ImageVisibility,
} from "@/lib/library-images";
import { isR2StorageConfigured, listR2FilesRecursive } from "@/lib/r2-storage";
import { isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

export type UserLibraryImageItem = {
  id: string | null;
  objectPath: string;
  publicUrl: string;
  fileName: string;
  displayName: string;
  visibility: ImageVisibility;
  isOwner: boolean;
  canRename: boolean;
  canChangeVisibility: boolean;
  canDelete: boolean;
  sizeBytes: number;
  lastChanged: string;
  lastChangedLabel: string;
};

type LibraryImageDbRow = {
  id: string;
  owner_id: string;
  object_path: string;
  display_name: string;
  visibility: ImageVisibility;
  size_bytes: number;
  created_at: string;
  updated_at: string;
};

/**
 * Trả về danh sách hình ảnh trong kho của người dùng (ảnh `private` của chính mình + toàn bộ ảnh `public`).
 * Tự động đồng bộ (lazy backfill) ảnh cũ đã tải lên `users/{userId}/` trên R2 vào bảng `public.library_images`.
 */
export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để xem thư viện ảnh." }, { status: 401 });
    }

    const role: UserRole = await getUserRole(user.id);
    const canUploadPublic = role === "admin" || role === "moderator";
    const isAdmin = role === "admin";

    if (!isR2StorageConfigured()) {
      return NextResponse.json({
        images: [] as UserLibraryImageItem[],
        role,
        canUploadPublic,
        metadataReady: true,
      });
    }

    const { data: dbRows, error: dbError } = await supabase
      .from("library_images")
      .select("id, owner_id, object_path, display_name, visibility, size_bytes, created_at, updated_at")
      .order("created_at", { ascending: false });

    // Dự phòng nếu bảng `library_images` chưa được chạy SQL migration trên Supabase
    if (dbError) {
      if (!isMissingTableError(dbError)) {
        console.error("[api/account/images] Failed to query library_images:", dbError.code, dbError.message);
      }

      const rawFiles = await listR2FilesRecursive(`users/${user.id}`);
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
          objectPath: item.objectPath,
          publicUrl: item.publicUrl,
          fileName: item.fileName,
          displayName: item.fileName,
          visibility: "private",
          isOwner: true,
          canRename: false,
          canChangeVisibility: false,
          canDelete: true,
          sizeBytes: item.sizeBytes,
          lastChanged: item.lastChanged,
          lastChangedLabel: item.lastChanged ? formatDateTimeVi(item.lastChanged) : "",
        }));

      return NextResponse.json(
        { images: fallbackImages, role, canUploadPublic, metadataReady: false },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    let rows = (dbRows ?? []) as LibraryImageDbRow[];
    const knownPaths = new Set(rows.map((row) => row.object_path));

    // Đồng bộ tự động các ảnh cũ trong `users/{user.id}/` trên R2 chưa có bản ghi metadata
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

      const { data: insertedRows, error: backfillError } = await supabase
        .from("library_images")
        .upsert(toInsert, { onConflict: "object_path", ignoreDuplicates: true })
        .select("id, owner_id, object_path, display_name, visibility, size_bytes, created_at, updated_at");

      if (!backfillError && insertedRows && insertedRows.length > 0) {
        rows = [...(insertedRows as LibraryImageDbRow[]), ...rows].sort((a, b) =>
          b.created_at.localeCompare(a.created_at),
        );
      }
    }

    const images: UserLibraryImageItem[] = rows.map((row) => {
      const isOwner = row.owner_id === user.id;
      const canEdit = isOwner || (row.visibility === "public" && canUploadPublic) || isAdmin;
      const fileName = row.object_path.split("/").pop() ?? row.display_name;
      const timestamp = row.updated_at || row.created_at;

      return {
        id: row.id,
        objectPath: row.object_path,
        publicUrl: buildLibraryImageUrl(row.id),
        fileName,
        displayName: row.display_name,
        visibility: row.visibility,
        isOwner,
        canRename: canEdit,
        canChangeVisibility: canUploadPublic && canEdit,
        canDelete: canEdit,
        sizeBytes: Number(row.size_bytes) || 0,
        lastChanged: timestamp,
        lastChangedLabel: timestamp ? formatDateTimeVi(timestamp) : "",
      };
    });

    return NextResponse.json(
      { images, role, canUploadPublic, metadataReady: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[api/account/images] Failed to list user images:", error);
    return NextResponse.json({ error: "Không thể tải thư viện ảnh của bạn." }, { status: 500 });
  }
}
