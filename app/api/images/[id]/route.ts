import { unstable_rethrow } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";

import { isModeratorOrAdmin } from "@/lib/auth";
import { isValidUuid } from "@/lib/format";
import {
  buildLibraryImageUrl,
  normalizeImageVisibility,
  sanitizeImageDisplayName,
  type ImageVisibility,
} from "@/lib/library-images";
import {
  buildSafeStorageSlug,
  createR2PresignedGetUrl,
  deleteFromR2Storage,
  downloadFromR2Storage,
} from "@/lib/r2-storage";
import { lookupStorageObjectIdentity, markStorageObjectsDeletedInternal } from "@/lib/storage-quota";
import { getDefaultBucketForProvider } from "@/lib/storage/provider";
import { buildAttachmentHeaders, isMissingColumnError, isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 30;

const STORAGE_BUCKET = "mass-images";
const PRESIGNED_URL_TTL_SECONDS = 300;

type LibraryImageRow = {
  id: string;
  owner_id: string;
  folder_id?: string | null;
  object_path: string;
  display_name: string;
  visibility: ImageVisibility;
  is_favorite?: boolean | null;
  storage_provider?: "r2" | "supabase" | null;
  size_bytes: number;
  mime_type: string;
  created_at: string;
  updated_at: string;
};

/**
 * Cổng phục vụ ảnh có kiểm quyền:
 * - Ảnh `public`: mọi người đều xem được, chuyển hướng sang Presigned URL ngắn hạn (R2 hoặc Supabase Private Storage).
 * - Ảnh `private`: CHỈ chính chủ sở hữu đã đăng nhập mới truy cập được.
 * - Hỗ trợ `?download=1` để tải tệp ảnh trực tiếp về máy với đúng tên hiển thị.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Mã hình ảnh không hợp lệ." }, { status: 400 });
    }

    const wantDownload = request.nextUrl.searchParams.get("download") === "1";
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    type GetLibraryImageRow = Pick<
      LibraryImageRow,
      "id" | "owner_id" | "object_path" | "display_name" | "visibility" | "storage_provider" | "mime_type"
    >;
    let row: GetLibraryImageRow | null = null;

    const fullRes = await supabase
      .from("library_images")
      .select("id, owner_id, object_path, display_name, visibility, storage_provider, mime_type")
      .eq("id", id)
      .maybeSingle();

    if (!fullRes.error) {
      row = fullRes.data as GetLibraryImageRow | null;
    } else if (isMissingColumnError(fullRes.error)) {
      const legacyRes = await supabase
        .from("library_images")
        .select("id, owner_id, object_path, display_name, visibility, mime_type")
        .eq("id", id)
        .maybeSingle();
      if (legacyRes.error) {
        return NextResponse.json({ error: "Không thể truy cập hình ảnh." }, { status: 500 });
      }
      row = legacyRes.data
        ? { ...(legacyRes.data as Omit<GetLibraryImageRow, "storage_provider">), storage_provider: "r2" }
        : null;
    } else if (isMissingTableError(fullRes.error)) {
      return NextResponse.json({ error: "Hệ thống kho ảnh chưa được khởi tạo trên cơ sở dữ liệu." }, { status: 503 });
    } else {
      console.error("[api/images/[id]] Failed to query image:", fullRes.error.code, fullRes.error.message);
      return NextResponse.json({ error: "Không thể truy cập hình ảnh." }, { status: 500 });
    }

    if (!row) {
      return NextResponse.json(
        { error: user ? "Không tìm thấy hình ảnh hoặc bạn không có quyền xem." : "Vui lòng đăng nhập để xem hình ảnh này." },
        { status: user ? 404 : 401 },
      );
    }

    if (row.visibility !== "public") {
      if (!user) {
        return NextResponse.json({ error: "Vui lòng đăng nhập để xem hình ảnh riêng tư." }, { status: 401 });
      }
      if (row.owner_id !== user.id) {
        return NextResponse.json({ error: "Bạn không có quyền truy cập hình ảnh riêng tư này." }, { status: 403 });
      }
    }

    const provider = row.storage_provider === "supabase" ? "supabase" : "r2";

    if (wantDownload) {
      const ext = row.object_path.split(".").pop()?.toLowerCase() || "jpg";
      const baseName = row.display_name.replace(/\.[a-z0-9]{2,5}$/i, "").trim() || "hinh-anh";
      const fileName = `${baseName}.${ext}`;
      const asciiFallback = `${buildSafeStorageSlug(baseName, "hinh-anh")}.${ext}`;

      if (provider === "supabase") {
        const dl = await supabase.storage.from(STORAGE_BUCKET).download(row.object_path);
        if (dl.error || !dl.data) {
          return NextResponse.json({ error: "Không thể tải tệp ảnh từ kho lưu trữ." }, { status: 502 });
        }
        const buf = Buffer.from(await dl.data.arrayBuffer());
        return new NextResponse(new Uint8Array(buf), {
          status: 200,
          headers: buildAttachmentHeaders({
            contentType: row.mime_type || "image/jpeg",
            fileName,
            asciiFallback,
          }),
        });
      }

      const downloaded = await downloadFromR2Storage(row.object_path);
      if (!downloaded) {
        return NextResponse.json({ error: "Không thể tải tệp ảnh từ Cloudflare R2." }, { status: 502 });
      }
      return new NextResponse(new Uint8Array(downloaded.buffer), {
        status: 200,
        headers: buildAttachmentHeaders({
          contentType: downloaded.contentType || row.mime_type || "image/jpeg",
          fileName,
          asciiFallback,
        }),
      });
    }

    let signedUrl: string | null = null;
    if (provider === "supabase") {
      const signed = await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(row.object_path, PRESIGNED_URL_TTL_SECONDS);
      signedUrl = signed.data?.signedUrl ?? null;
    } else {
      signedUrl = createR2PresignedGetUrl(row.object_path, PRESIGNED_URL_TTL_SECONDS);
    }

    if (!signedUrl) {
      return NextResponse.json({ error: "Chưa cấu hình kho lưu trữ hình ảnh." }, { status: 503 });
    }

    const response = NextResponse.redirect(signedUrl, 302);
    response.headers.set(
      "Cache-Control",
      row.visibility === "public" ? "public, max-age=240, stale-while-revalidate=60" : "private, no-store",
    );
    response.headers.set("Vary", "Cookie");
    return response;
  } catch (error) {
    unstable_rethrow(error);
    console.error("[api/images/[id]] Unexpected GET error:", error);
    return NextResponse.json({ error: "Không thể tải hình ảnh." }, { status: 500 });
  }
}

/**
 * Cập nhật thông tin hình ảnh (`displayName`, `visibility`, `folderId`, `isFavorite`).
 * Chỉ CHÍNH NGƯỜI TẢI ẢNH LÊN (`owner_id === user.id`) mới có quyền cập nhật;
 * đổi chế độ sang `public` bắt buộc chủ sở hữu là `admin` hoặc `moderator`.
 */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Mã hình ảnh không hợp lệ." }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để chỉnh sửa hình ảnh." }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as {
      displayName?: unknown;
      visibility?: unknown;
      folderId?: unknown;
      isFavorite?: unknown;
    } | null;

    if (
      !body ||
      (body.displayName === undefined &&
        body.visibility === undefined &&
        body.folderId === undefined &&
        body.isFavorite === undefined)
    ) {
      return NextResponse.json({ error: "Không có thông tin cần cập nhật." }, { status: 400 });
    }

    const { data: existing, error: fetchError } = await supabase
      .from("library_images")
      .select("id, owner_id, folder_id, object_path, display_name, visibility")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      if (isMissingTableError(fetchError)) {
        return NextResponse.json(
          { error: "Bảng quản lý kho ảnh chưa được khởi tạo. Vui lòng chạy SQL migration trên Supabase." },
          { status: 503 },
        );
      }
      return NextResponse.json({ error: "Không thể kiểm tra thông tin hình ảnh." }, { status: 500 });
    }

    const row = existing as Pick<LibraryImageRow, "id" | "owner_id" | "folder_id" | "object_path" | "display_name" | "visibility"> | null;
    if (!row) {
      return NextResponse.json({ error: "Không tìm thấy hình ảnh." }, { status: 404 });
    }

    if (row.owner_id !== user.id) {
      return NextResponse.json({ error: "Chỉ người tải ảnh lên mới có quyền chỉnh sửa hình ảnh này." }, { status: 403 });
    }

    const canManagePublic = await isModeratorOrAdmin(user.id);
    const updates: Record<string, unknown> = {};

    if (body.displayName !== undefined) {
      if (typeof body.displayName !== "string") {
        return NextResponse.json({ error: "Tên hình ảnh không hợp lệ." }, { status: 400 });
      }
      const cleaned = sanitizeImageDisplayName(body.displayName, "");
      if (!cleaned) {
        return NextResponse.json({ error: "Tên hình ảnh không được để trống." }, { status: 400 });
      }
      updates.display_name = cleaned;
    }

    let effectiveFolderId: string | null = row.folder_id ?? null;
    let targetFolderVisibility: ImageVisibility | null = null;

    if (body.folderId !== undefined) {
      if (body.folderId === null || body.folderId === "") {
        updates.folder_id = null;
        effectiveFolderId = null;
      } else if (typeof body.folderId === "string" && isValidUuid(body.folderId)) {
        const { data: targetFolder, error: folderErr } = await supabase
          .from("library_folders")
          .select("id, owner_id, visibility")
          .eq("id", body.folderId)
          .maybeSingle();
        if (folderErr || !targetFolder || targetFolder.owner_id !== user.id) {
          return NextResponse.json({ error: "Thư mục đích không tồn tại hoặc không thuộc quyền của bạn." }, { status: 403 });
        }
        const folderVis = normalizeImageVisibility(targetFolder.visibility);
        if (folderVis === "public" && !canManagePublic) {
          return NextResponse.json(
            { error: "Chỉ quản trị viên hoặc admin mới có quyền chuyển ảnh vào thư mục công khai." },
            { status: 403 },
          );
        }
        updates.folder_id = targetFolder.id;
        updates.visibility = folderVis;
        effectiveFolderId = targetFolder.id;
        targetFolderVisibility = folderVis;
      } else {
        return NextResponse.json({ error: "Mã thư mục không hợp lệ." }, { status: 400 });
      }
    }

    if (body.visibility !== undefined) {
      if (body.visibility !== "private" && body.visibility !== "public") {
        return NextResponse.json({ error: "Chế độ hiển thị chỉ hỗ trợ private hoặc public." }, { status: 400 });
      }
      const nextVisibility = normalizeImageVisibility(body.visibility);
      if (effectiveFolderId !== null) {
        const lockedVisibility = targetFolderVisibility ?? row.visibility;
        if (nextVisibility !== lockedVisibility) {
          return NextResponse.json(
            {
              error:
                "Ảnh đang nằm trong thư mục nên tự động theo chế độ của thư mục đó. Hãy đổi chế độ của thư mục hoặc chuyển ảnh ra thư mục gốc.",
            },
            { status: 400 },
          );
        }
      } else {
        if (nextVisibility !== row.visibility && !canManagePublic) {
          return NextResponse.json(
            { error: "Chỉ quản trị viên hoặc admin mới có quyền thay đổi chế độ công khai/riêng tư." },
            { status: 403 },
          );
        }
        updates.visibility = nextVisibility;
      }
    }

    if (body.isFavorite !== undefined) {
      if (typeof body.isFavorite !== "boolean") {
        return NextResponse.json({ error: "Trạng thái yêu thích không hợp lệ." }, { status: 400 });
      }
      updates.is_favorite = body.isFavorite;
    }

    const { data: updated, error: updateError } = await supabase
      .from("library_images")
      .update(updates)
      .eq("id", id)
      .select("id, owner_id, object_path, display_name, visibility, size_bytes, updated_at")
      .single();

    if (updateError || !updated) {
      if (updateError && isMissingColumnError(updateError)) {
        return NextResponse.json(
          { error: "Cơ sở dữ liệu chưa chạy migration thư mục/yêu thích mới nhất. Vui lòng chạy file migration trong supabase/migrations." },
          { status: 503 },
        );
      }
      console.error("[api/images/[id]] Failed to update image:", updateError?.code, updateError?.message);
      return NextResponse.json({ error: "Không thể cập nhật thông tin hình ảnh." }, { status: 500 });
    }

    return NextResponse.json({
      image: {
        id: updated.id,
        objectPath: updated.object_path,
        displayName: updated.display_name,
        visibility: updated.visibility,
        folderId: updates.folder_id !== undefined ? updates.folder_id : undefined,
        isFavorite: updates.is_favorite !== undefined ? updates.is_favorite : undefined,
        url: buildLibraryImageUrl(updated.id),
      },
    });
  } catch (error) {
    console.error("[api/images/[id]] Unexpected PATCH error:", error);
    return NextResponse.json({ error: "Không thể cập nhật hình ảnh." }, { status: 500 });
  }
}

/** Xóa ảnh khỏi DB và kho lưu trữ vật lý (chỉ CHÍNH NGƯỜI TẢI ẢNH LÊN mới có quyền xóa ở kho ảnh). */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Mã hình ảnh không hợp lệ." }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để xóa hình ảnh." }, { status: 401 });
    }

    type DeleteLibraryImageRow = Pick<
      LibraryImageRow,
      "id" | "owner_id" | "object_path" | "visibility" | "storage_provider"
    >;
    let row: DeleteLibraryImageRow | null = null;
    const fullFetch = await supabase
      .from("library_images")
      .select("id, owner_id, object_path, visibility, storage_provider")
      .eq("id", id)
      .maybeSingle();

    if (!fullFetch.error) {
      row = fullFetch.data as DeleteLibraryImageRow | null;
    } else if (isMissingColumnError(fullFetch.error)) {
      const legacyFetch = await supabase
        .from("library_images")
        .select("id, owner_id, object_path, visibility")
        .eq("id", id)
        .maybeSingle();
      if (legacyFetch.error) {
        return NextResponse.json({ error: "Không thể kiểm tra hình ảnh cần xóa." }, { status: 500 });
      }
      row = legacyFetch.data
        ? { ...(legacyFetch.data as Omit<DeleteLibraryImageRow, "storage_provider">), storage_provider: "r2" }
        : null;
    } else if (isMissingTableError(fullFetch.error)) {
      return NextResponse.json({ error: "Bảng quản lý kho ảnh chưa được khởi tạo." }, { status: 503 });
    } else {
      return NextResponse.json({ error: "Không thể kiểm tra hình ảnh cần xóa." }, { status: 500 });
    }

    if (!row) {
      return NextResponse.json({ error: "Không tìm thấy hình ảnh." }, { status: 404 });
    }

    if (row.owner_id !== user.id) {
      return NextResponse.json({ error: "Chỉ người tải ảnh lên mới có quyền xóa hình ảnh này." }, { status: 403 });
    }

    const provider = row.storage_provider === "supabase" ? "supabase" : "r2";
    const ledgerIdentity = await lookupStorageObjectIdentity(supabase, user.id, row.object_path);
    const bucket = ledgerIdentity?.bucket ?? getDefaultBucketForProvider(provider);

    let storageDeleted = false;
    if (provider === "supabase") {
      const rm = await supabase.storage.from(bucket).remove([row.object_path]);
      storageDeleted = !rm.error;
    } else {
      storageDeleted = await deleteFromR2Storage(row.object_path);
    }

    if (!storageDeleted) {
      return NextResponse.json({ error: "Không thể xóa tệp ảnh trên kho lưu trữ. Vui lòng thử lại." }, { status: 502 });
    }

    const { error: deleteDbError } = await supabase.from("library_images").delete().eq("id", id);
    if (deleteDbError) {
      console.error("[api/images/[id]] Deleted storage object but failed DB row delete:", deleteDbError.code, deleteDbError.message);
      return NextResponse.json({ error: "Đã xóa tệp nhưng chưa cập nhật được danh sách." }, { status: 500 });
    }

    const ledgerRes = await markStorageObjectsDeletedInternal({
      ownerId: user.id,
      identities: [{ provider, bucket, objectPath: row.object_path }],
    });

    return NextResponse.json({
      deleted: true,
      id,
      objectPath: row.object_path,
      ledgerSynced: ledgerRes.ok,
    });
  } catch (error) {
    console.error("[api/images/[id]] Unexpected DELETE error:", error);
    return NextResponse.json({ error: "Không thể xóa hình ảnh." }, { status: 500 });
  }
}
