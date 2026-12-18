import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { isValidUuid } from "@/lib/format";
import { checkRateLimit } from "@/lib/rate-limit";
import { isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

const updateFolderSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Tên thư mục không được để trống." })
    .max(80, { error: "Tên thư mục tối đa 80 ký tự." })
    .transform((val) => val.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim())
    .refine((val) => val.length > 0, { error: "Tên thư mục không hợp lệ." })
    .optional(),
  parentId: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine((val) => !val || isValidUuid(val), { error: "Thư mục cha không hợp lệ." }),
});

/** PATCH /api/account/folders/[id] — Đổi tên hoặc di chuyển thư mục (chống chu trình thư mục con). */
export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Mã thư mục không hợp lệ." }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để chỉnh sửa thư mục." }, { status: 401 });
    }

    const rate = checkRateLimit(`folder-mutate:${user.id}`, { limit: 40, windowMs: 60_000 });
    if (!rate.allowed) {
      return NextResponse.json({ error: "Thao tác quá nhanh. Vui lòng thử lại sau." }, { status: 429 });
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = updateFolderSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu thư mục không hợp lệ." },
        { status: 400 },
      );
    }

    const { data: existing, error: fetchErr } = await supabase
      .from("library_folders")
      .select("id, owner_id, parent_id, name")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      if (isMissingTableError(fetchErr)) {
        return NextResponse.json({ error: "Bảng thư mục chưa được khởi tạo." }, { status: 503 });
      }
      return NextResponse.json({ error: "Không thể đọc thông tin thư mục." }, { status: 500 });
    }
    if (!existing || existing.owner_id !== user.id) {
      return NextResponse.json({ error: "Không tìm thấy thư mục hoặc bạn không có quyền sửa." }, { status: 403 });
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) {
      updates.name = parsed.data.name;
    }

    if (parsed.data.parentId !== undefined) {
      const nextParent = parsed.data.parentId || null;
      if (nextParent === id) {
        return NextResponse.json({ error: "Không thể di chuyển thư mục vào chính nó." }, { status: 400 });
      }

      if (nextParent) {
        const { data: allOwnFolders } = await supabase
          .from("library_folders")
          .select("id, parent_id, owner_id")
          .eq("owner_id", user.id);

        const folderMap = new Map<string, string | null>();
        for (const f of (allOwnFolders ?? []) as Array<{ id: string; parent_id: string | null }>) {
          folderMap.set(f.id, f.parent_id);
        }

        if (!folderMap.has(nextParent)) {
          return NextResponse.json({ error: "Thư mục cha không tồn tại hoặc không thuộc quyền của bạn." }, { status: 403 });
        }

        // Kiểm tra chu trình: đi ngược từ nextParent lên gốc xem có đụng `id` không
        let cursor: string | null = nextParent;
        let guard = 0;
        while (cursor && guard < 50) {
          if (cursor === id) {
            return NextResponse.json({ error: "Không thể di chuyển thư mục vào thư mục con của nó." }, { status: 400 });
          }
          cursor = folderMap.get(cursor) ?? null;
          guard += 1;
        }
      }
      updates.parent_id = nextParent;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "Không có thay đổi nào cần lưu." }, { status: 400 });
    }

    const { data: updated, error: updateErr } = await supabase
      .from("library_folders")
      .update(updates)
      .eq("id", id)
      .select("id, parent_id, name, visibility, created_at")
      .single();

    if (updateErr || !updated) {
      console.error("[api/account/folders/[id]] Failed to update folder:", updateErr?.code, updateErr?.message);
      return NextResponse.json({ error: "Không thể cập nhật thư mục." }, { status: 500 });
    }

    return NextResponse.json({
      folder: {
        id: updated.id,
        parentId: updated.parent_id ?? null,
        name: updated.name,
        visibility: updated.visibility,
        isOwner: true,
        canManage: true,
        createdAt: updated.created_at,
      },
    });
  } catch (error) {
    console.error("[api/account/folders/[id]] Unexpected PATCH error:", error);
    return NextResponse.json({ error: "Không thể cập nhật thư mục." }, { status: 500 });
  }
}

/**
 * DELETE /api/account/folders/[id] — Xóa thư mục của chính chủ sở hữu.
 * Các ảnh bên trong KHÔNG bị xóa vật lý mà tự động trở về thư mục gốc (`folder_id = null` nhờ `ON DELETE SET NULL`).
 */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isValidUuid(id)) {
      return NextResponse.json({ error: "Mã thư mục không hợp lệ." }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để xóa thư mục." }, { status: 401 });
    }

    const { data: existing, error: fetchErr } = await supabase
      .from("library_folders")
      .select("id, owner_id")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      if (isMissingTableError(fetchErr)) {
        return NextResponse.json({ error: "Bảng thư mục chưa được khởi tạo." }, { status: 503 });
      }
      return NextResponse.json({ error: "Không thể kiểm tra thư mục." }, { status: 500 });
    }

    if (!existing || existing.owner_id !== user.id) {
      return NextResponse.json({ error: "Không tìm thấy thư mục hoặc bạn không có quyền xóa." }, { status: 403 });
    }

    // Đưa cả các ảnh nằm trong thư mục con về gốc trước khi xóa cây thư mục
    const { data: allOwnFolders } = await supabase
      .from("library_folders")
      .select("id, parent_id")
      .eq("owner_id", user.id);

    const subtreeIds = new Set<string>([id]);
    let added = true;
    while (added) {
      added = false;
      for (const f of (allOwnFolders ?? []) as Array<{ id: string; parent_id: string | null }>) {
        if (f.parent_id && subtreeIds.has(f.parent_id) && !subtreeIds.has(f.id)) {
          subtreeIds.add(f.id);
          added = true;
        }
      }
    }

    await supabase
      .from("library_images")
      .update({ folder_id: null })
      .eq("owner_id", user.id)
      .in("folder_id", Array.from(subtreeIds));

    const { error: deleteErr } = await supabase.from("library_folders").delete().eq("id", id);
    if (deleteErr) {
      console.error("[api/account/folders/[id]] Failed to delete folder:", deleteErr.code, deleteErr.message);
      return NextResponse.json({ error: "Không thể xóa thư mục." }, { status: 500 });
    }

    return NextResponse.json({ deleted: true, deletedFolderIds: Array.from(subtreeIds) });
  } catch (error) {
    console.error("[api/account/folders/[id]] Unexpected DELETE error:", error);
    return NextResponse.json({ error: "Không thể xóa thư mục." }, { status: 500 });
  }
}
