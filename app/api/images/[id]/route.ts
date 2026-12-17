import { NextResponse, type NextRequest } from "next/server";

import { isAdminUser, isModeratorOrAdmin } from "@/lib/auth";
import { isValidUuid } from "@/lib/format";
import {
  buildLibraryImageUrl,
  normalizeImageVisibility,
  sanitizeImageDisplayName,
  type ImageVisibility,
} from "@/lib/library-images";
import { createR2PresignedGetUrl, deleteFromR2Storage } from "@/lib/r2-storage";
import { isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 30;

type LibraryImageRow = {
  id: string;
  owner_id: string;
  object_path: string;
  display_name: string;
  visibility: ImageVisibility;
  size_bytes: number;
  mime_type: string;
  created_at: string;
  updated_at: string;
};

const PRESIGNED_URL_TTL_SECONDS = 300;

/**
 * Cổng phục vụ ảnh có kiểm quyền:
 * - Ảnh `public`: mọi người đều xem được, chuyển hướng sang R2 Presigned URL ngắn hạn.
 * - Ảnh `private`: chỉ chủ sở hữu (hoặc admin) đã đăng nhập mới truy cập được; người ngoài nhận 401/404.
 */
export async function GET(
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

    const { data, error } = await supabase
      .from("library_images")
      .select("id, owner_id, object_path, visibility")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({ error: "Hệ thống kho ảnh chưa được khởi tạo trên cơ sở dữ liệu." }, { status: 503 });
      }
      console.error("[api/images/[id]] Failed to query image:", error.code, error.message);
      return NextResponse.json({ error: "Không thể truy cập hình ảnh." }, { status: 500 });
    }

    const row = data as Pick<LibraryImageRow, "id" | "owner_id" | "object_path" | "visibility"> | null;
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
      const isOwner = row.owner_id === user.id;
      const isAdmin = isOwner ? false : await isAdminUser(user.id);
      if (!isOwner && !isAdmin) {
        return NextResponse.json({ error: "Bạn không có quyền truy cập hình ảnh riêng tư này." }, { status: 403 });
      }
    }

    const signedUrl = createR2PresignedGetUrl(row.object_path, PRESIGNED_URL_TTL_SECONDS);
    if (!signedUrl) {
      return NextResponse.json({ error: "Chưa cấu hình kho lưu trữ Cloudflare R2." }, { status: 503 });
    }

    const response = NextResponse.redirect(signedUrl, 302);
    response.headers.set(
      "Cache-Control",
      row.visibility === "public" ? "public, max-age=240, stale-while-revalidate=60" : "private, no-store",
    );
    response.headers.set("Vary", "Cookie");
    return response;
  } catch (error) {
    console.error("[api/images/[id]] Unexpected GET error:", error);
    return NextResponse.json({ error: "Không thể tải hình ảnh." }, { status: 500 });
  }
}

/**
 * Cập nhật tên hiển thị (`displayName`) hoặc chế độ hiển thị (`visibility`: `private` | `public`).
 * Chỉ `admin` và `moderator` mới được phép chuyển ảnh sang `public` hoặc sửa ảnh `public` của người khác.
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
    } | null;

    if (!body || (body.displayName === undefined && body.visibility === undefined)) {
      return NextResponse.json({ error: "Không có thông tin cần cập nhật." }, { status: 400 });
    }

    const { data: existing, error: fetchError } = await supabase
      .from("library_images")
      .select("id, owner_id, object_path, display_name, visibility")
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

    const row = existing as Pick<LibraryImageRow, "id" | "owner_id" | "object_path" | "display_name" | "visibility"> | null;
    if (!row) {
      return NextResponse.json({ error: "Không tìm thấy hình ảnh." }, { status: 404 });
    }

    const isOwner = row.owner_id === user.id;
    const canManagePublic = await isModeratorOrAdmin(user.id);
    const isAdmin = await isAdminUser(user.id);

    const canEditRow = isOwner || (row.visibility === "public" && canManagePublic) || isAdmin;
    if (!canEditRow) {
      return NextResponse.json({ error: "Bạn không có quyền chỉnh sửa hình ảnh này." }, { status: 403 });
    }

    const updates: Partial<Pick<LibraryImageRow, "display_name" | "visibility">> = {};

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

    if (body.visibility !== undefined) {
      if (body.visibility !== "private" && body.visibility !== "public") {
        return NextResponse.json({ error: "Chế độ hiển thị chỉ hỗ trợ private hoặc public." }, { status: 400 });
      }
      const nextVisibility = normalizeImageVisibility(body.visibility);
      if (nextVisibility !== row.visibility && !canManagePublic) {
        return NextResponse.json(
          { error: "Chỉ quản trị viên hoặc admin mới có quyền thay đổi chế độ công khai/riêng tư." },
          { status: 403 },
        );
      }
      updates.visibility = nextVisibility;
    }

    const { data: updated, error: updateError } = await supabase
      .from("library_images")
      .update(updates)
      .eq("id", id)
      .select("id, owner_id, object_path, display_name, visibility, size_bytes, updated_at")
      .single();

    if (updateError || !updated) {
      console.error("[api/images/[id]] Failed to update image:", updateError?.code, updateError?.message);
      return NextResponse.json({ error: "Không thể cập nhật thông tin hình ảnh." }, { status: 500 });
    }

    return NextResponse.json({
      image: {
        id: updated.id,
        objectPath: updated.object_path,
        displayName: updated.display_name,
        visibility: updated.visibility,
        url: buildLibraryImageUrl(updated.id),
      },
    });
  } catch (error) {
    console.error("[api/images/[id]] Unexpected PATCH error:", error);
    return NextResponse.json({ error: "Không thể cập nhật hình ảnh." }, { status: 500 });
  }
}

/** Xóa ảnh khỏi DB và Cloudflare R2 (chỉ chủ sở hữu, moderator đối với ảnh công khai, hoặc admin). */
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

    const { data: existing, error: fetchError } = await supabase
      .from("library_images")
      .select("id, owner_id, object_path, visibility")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      if (isMissingTableError(fetchError)) {
        return NextResponse.json({ error: "Bảng quản lý kho ảnh chưa được khởi tạo." }, { status: 503 });
      }
      return NextResponse.json({ error: "Không thể kiểm tra hình ảnh cần xóa." }, { status: 500 });
    }

    const row = existing as Pick<LibraryImageRow, "id" | "owner_id" | "object_path" | "visibility"> | null;
    if (!row) {
      return NextResponse.json({ error: "Không tìm thấy hình ảnh." }, { status: 404 });
    }

    const isOwner = row.owner_id === user.id;
    const canManagePublic = await isModeratorOrAdmin(user.id);
    const isAdmin = await isAdminUser(user.id);
    if (!isOwner && !(row.visibility === "public" && canManagePublic) && !isAdmin) {
      return NextResponse.json({ error: "Bạn không có quyền xóa hình ảnh này." }, { status: 403 });
    }

    const deletedR2 = await deleteFromR2Storage(row.object_path);
    if (!deletedR2) {
      return NextResponse.json({ error: "Không thể xóa tệp ảnh trên Cloudflare R2. Vui lòng thử lại." }, { status: 502 });
    }

    const { error: deleteDbError } = await supabase.from("library_images").delete().eq("id", id);
    if (deleteDbError) {
      console.error("[api/images/[id]] Deleted R2 object but failed DB row delete:", deleteDbError.code, deleteDbError.message);
      return NextResponse.json({ error: "Đã xóa tệp nhưng chưa cập nhật được danh sách." }, { status: 500 });
    }

    return NextResponse.json({ deleted: true, id, objectPath: row.object_path });
  } catch (error) {
    console.error("[api/images/[id]] Unexpected DELETE error:", error);
    return NextResponse.json({ error: "Không thể xóa hình ảnh." }, { status: 500 });
  }
}
