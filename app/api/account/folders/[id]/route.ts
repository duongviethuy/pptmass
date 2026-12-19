import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getCurrentUser, isModeratorOrAdmin } from "@/lib/auth";
import { isValidUuid } from "@/lib/format";
import { normalizeImageVisibility } from "@/lib/library-images";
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
  visibility: z.enum(["private", "public"]).optional(),
});

/**
 * PATCH /api/account/folders/[id] — Đổi tên, di chuyển hoặc đổi chế độ Công khai/Riêng tư của thư mục.
 * - Chỉ Quản trị viên (moderator) hoặc Admin mới được chuyển đổi giữa `private` và `public`.
 * - Khi đổi chế độ thư mục, toàn bộ thư mục con cháu và hình ảnh bên trong tự động đồng bộ cùng chế độ.
 */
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
      .select("id, owner_id, parent_id, name, visibility")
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

    const [canPublish, currentUserProfile] = await Promise.all([
      isModeratorOrAdmin(user.id),
      getCurrentUser(),
    ]);
    const currentDisplayName =
      currentUserProfile?.name?.trim() ||
      (typeof user.user_metadata?.display_name === "string" ? user.user_metadata.display_name.trim() : "") ||
      user.email?.split("@")[0] ||
      "Thành viên";

    const updates: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) {
      updates.name = parsed.data.name;
    }

    let nextParentId: string | null = existing.parent_id ?? null;
    let inheritedParentVisibility: "private" | "public" | null = null;

    if (parsed.data.parentId !== undefined) {
      const nextParent = parsed.data.parentId || null;
      if (nextParent === id) {
        return NextResponse.json({ error: "Không thể di chuyển thư mục vào chính nó." }, { status: 400 });
      }

      if (nextParent) {
        const { data: allOwnFolders } = await supabase
          .from("library_folders")
          .select("id, parent_id, owner_id, visibility")
          .eq("owner_id", user.id);

        const folderMap = new Map<string, { parentId: string | null; visibility: string }>();
        for (const f of (allOwnFolders ?? []) as Array<{ id: string; parent_id: string | null; visibility: string }>) {
          folderMap.set(f.id, { parentId: f.parent_id, visibility: f.visibility });
        }

        const targetParentMeta = folderMap.get(nextParent);
        if (!targetParentMeta) {
          return NextResponse.json({ error: "Thư mục cha không tồn tại hoặc không thuộc quyền của bạn." }, { status: 403 });
        }

        // Kiểm tra chu trình: đi ngược từ nextParent lên gốc xem có đụng `id` không
        let cursor: string | null = nextParent;
        let guard = 0;
        while (cursor && guard < 50) {
          if (cursor === id) {
            return NextResponse.json({ error: "Không thể di chuyển thư mục vào thư mục con của nó." }, { status: 400 });
          }
          cursor = folderMap.get(cursor)?.parentId ?? null;
          guard += 1;
        }

        inheritedParentVisibility = normalizeImageVisibility(targetParentMeta.visibility);
      }
      nextParentId = nextParent;
      updates.parent_id = nextParent;
    }

    if (parsed.data.visibility !== undefined) {
      const requestedVisibility = normalizeImageVisibility(parsed.data.visibility);
      if (requestedVisibility !== existing.visibility && !canPublish) {
        return NextResponse.json(
          { error: "Chỉ quản trị viên hoặc admin mới có quyền chia sẻ công khai thư mục." },
          { status: 403 },
        );
      }
      if (nextParentId !== null && requestedVisibility !== (inheritedParentVisibility ?? existing.visibility)) {
        return NextResponse.json(
          { error: "Thư mục con đang thừa hưởng chế độ của thư mục cha. Hãy đổi chế độ ở thư mục cha." },
          { status: 400 },
        );
      }
      updates.visibility = requestedVisibility;
    } else if (inheritedParentVisibility && inheritedParentVisibility !== existing.visibility) {
      if (inheritedParentVisibility === "public" && !canPublish) {
        return NextResponse.json(
          { error: "Chỉ quản trị viên hoặc admin mới có quyền chuyển thư mục vào khu vực công khai." },
          { status: 403 },
        );
      }
      updates.visibility = inheritedParentVisibility;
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

    // Thu thập toàn bộ nhánh thư mục bị ảnh hưởng để client đồng bộ ngay UI (DB trigger đã cascade sẵn)
    let affectedFolderIds: string[] = [updated.id];
    const visibilityChanged = updated.visibility !== existing.visibility;
    if (visibilityChanged) {
      const { data: allOwnFolders } = await supabase
        .from("library_folders")
        .select("id, parent_id")
        .eq("owner_id", user.id);

      const subtree = new Set<string>([updated.id]);
      let added = true;
      while (added) {
        added = false;
        for (const f of (allOwnFolders ?? []) as Array<{ id: string; parent_id: string | null }>) {
          if (f.parent_id && subtree.has(f.parent_id) && !subtree.has(f.id)) {
            subtree.add(f.id);
            added = true;
          }
        }
      }
      affectedFolderIds = Array.from(subtree);
    }

    const updatedParentId = updated.parent_id ?? null;

    return NextResponse.json({
      folder: {
        id: updated.id,
        parentId: updatedParentId,
        name: updated.name,
        visibility: updated.visibility,
        ownerId: user.id,
        ownerName: currentDisplayName,
        isOwner: true,
        canManage: true,
        canChangeVisibility: canPublish && updatedParentId === null,
        createdAt: updated.created_at,
      },
      affectedFolderIds,
      visibilityChanged,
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
