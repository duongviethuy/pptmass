import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { isModeratorOrAdmin } from "@/lib/auth";
import { isValidUuid } from "@/lib/format";
import { normalizeImageVisibility, type ImageVisibility } from "@/lib/library-images";
import { deleteFromR2Storage } from "@/lib/r2-storage";
import { checkRateLimit } from "@/lib/rate-limit";
import { markStorageObjectsDeleted } from "@/lib/storage-quota";
import { isMissingColumnError, isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const STORAGE_BUCKET = "mass-images";

const bulkActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("move"),
    ids: z.array(z.string().refine(isValidUuid)).min(1).max(100),
    folderId: z
      .string()
      .nullable()
      .refine((val) => val === null || val === "" || isValidUuid(val), { error: "Thư mục đích không hợp lệ." }),
  }),
  z.object({
    action: z.literal("favorite"),
    ids: z.array(z.string().refine(isValidUuid)).min(1).max(100),
    isFavorite: z.boolean(),
  }),
  z.object({
    action: z.literal("delete"),
    ids: z.array(z.string().refine(isValidUuid)).min(1).max(100),
  }),
]);

/** POST /api/images/bulk — Thao tác hàng loạt (di chuyển thư mục, gắn yêu thích, xóa) chỉ trên ảnh của chính chủ sở hữu. */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để thực hiện thao tác hàng loạt." }, { status: 401 });
    }

    const rate = checkRateLimit(`images-bulk:${user.id}`, { limit: 30, windowMs: 60_000 });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Thao tác quá nhanh. Vui lòng thử lại sau ${rate.retryAfterSeconds} giây.` },
        { status: 429 },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = bulkActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Yêu cầu thao tác hàng loạt không hợp lệ." },
        { status: 400 },
      );
    }

    const payload = parsed.data;
    const uniqueIds = Array.from(new Set(payload.ids));

    if (payload.action === "move") {
      const targetFolderId = payload.folderId || null;
      let targetFolderVisibility: ImageVisibility | null = null;

      if (targetFolderId) {
        const { data: folder, error: folderErr } = await supabase
          .from("library_folders")
          .select("id, owner_id, visibility")
          .eq("id", targetFolderId)
          .maybeSingle();
        if (folderErr) {
          if (isMissingTableError(folderErr)) {
            return NextResponse.json({ error: "Bảng thư mục chưa được khởi tạo." }, { status: 503 });
          }
          return NextResponse.json({ error: "Không thể kiểm tra thư mục đích." }, { status: 500 });
        }
        if (!folder || folder.owner_id !== user.id) {
          return NextResponse.json({ error: "Thư mục đích không thuộc quyền của bạn." }, { status: 403 });
        }
        targetFolderVisibility = normalizeImageVisibility(folder.visibility);
        if (targetFolderVisibility === "public") {
          const canPublish = await isModeratorOrAdmin(user.id);
          if (!canPublish) {
            return NextResponse.json(
              { error: "Chỉ quản trị viên hoặc admin mới có quyền chuyển ảnh vào thư mục công khai." },
              { status: 403 },
            );
          }
        }
      }

      const updatePayload: Record<string, unknown> = { folder_id: targetFolderId };
      if (targetFolderVisibility) {
        updatePayload.visibility = targetFolderVisibility;
      }

      const { data: movedRows, error: moveErr } = await supabase
        .from("library_images")
        .update(updatePayload)
        .eq("owner_id", user.id)
        .in("id", uniqueIds)
        .select("id");

      if (moveErr) {
        if (isMissingColumnError(moveErr)) {
          return NextResponse.json({ error: "Cơ sở dữ liệu chưa cập nhật cột thư mục. Vui lòng chạy migration mới nhất." }, { status: 503 });
        }
        return NextResponse.json({ error: "Không thể di chuyển các ảnh đã chọn." }, { status: 500 });
      }

      return NextResponse.json({
        movedIds: (movedRows ?? []).map((r: { id: string }) => r.id),
        folderId: targetFolderId,
        appliedVisibility: targetFolderVisibility,
      });
    }

    if (payload.action === "favorite") {
      const { data: favRows, error: favErr } = await supabase
        .from("library_images")
        .update({ is_favorite: payload.isFavorite })
        .eq("owner_id", user.id)
        .in("id", uniqueIds)
        .select("id");

      if (favErr) {
        if (isMissingColumnError(favErr)) {
          return NextResponse.json({ error: "Cơ sở dữ liệu chưa cập nhật cột yêu thích." }, { status: 503 });
        }
        return NextResponse.json({ error: "Không thể cập nhật trạng thái yêu thích." }, { status: 500 });
      }

      return NextResponse.json({
        updatedIds: (favRows ?? []).map((r: { id: string }) => r.id),
        isFavorite: payload.isFavorite,
      });
    }

    // action === "delete": chỉ lấy các ảnh thực sự thuộc `owner_id === user.id`
    let ownedRows: Array<{ id: string; object_path: string; storage_provider?: string | null }> = [];
    const fullFetch = await supabase
      .from("library_images")
      .select("id, object_path, storage_provider")
      .eq("owner_id", user.id)
      .in("id", uniqueIds);

    if (!fullFetch.error) {
      ownedRows = (fullFetch.data ?? []) as typeof ownedRows;
    } else if (isMissingColumnError(fullFetch.error)) {
      const legacyFetch = await supabase
        .from("library_images")
        .select("id, object_path")
        .eq("owner_id", user.id)
        .in("id", uniqueIds);
      ownedRows = ((legacyFetch.data ?? []) as Array<{ id: string; object_path: string }>).map((r) => ({
        ...r,
        storage_provider: "r2",
      }));
    } else {
      return NextResponse.json({ error: "Không thể kiểm tra danh sách ảnh cần xóa." }, { status: 500 });
    }

    const deletedIds: string[] = [];
    const failedIds: string[] = [];

    // Xóa song song theo nhóm nhỏ (tối đa 8 ảnh/lượt) thay vì tuần tự từng ảnh để tăng tốc độ rõ rệt
    const BATCH_SIZE = 8;
    const storageDeletedItems: Array<{ id: string; objectPath: string; provider: "r2" | "supabase" }> = [];
    for (let i = 0; i < ownedRows.length; i += BATCH_SIZE) {
      const batch = ownedRows.slice(i, i + BATCH_SIZE);
      const results = await Promise.all(
        batch.map(async (item) => {
          const provider: "r2" | "supabase" = item.storage_provider === "supabase" ? "supabase" : "r2";
          let ok = false;
          if (provider === "supabase") {
            const rm = await supabase.storage.from(STORAGE_BUCKET).remove([item.object_path]);
            ok = !rm.error;
          } else {
            ok = await deleteFromR2Storage(item.object_path).catch(() => false);
          }
          return { id: item.id, objectPath: item.object_path, provider, ok };
        }),
      );
      for (const r of results) {
        if (r.ok) storageDeletedItems.push({ id: r.id, objectPath: r.objectPath, provider: r.provider });
        else failedIds.push(r.id);
      }
    }

    if (storageDeletedItems.length > 0) {
      const storageDeletedIds = storageDeletedItems.map((item) => item.id);
      const { error: delErr } = await supabase
        .from("library_images")
        .delete()
        .eq("owner_id", user.id)
        .in("id", storageDeletedIds);
      if (!delErr) {
        deletedIds.push(...storageDeletedIds);
        const r2Paths = storageDeletedItems.filter((i) => i.provider === "r2").map((i) => i.objectPath);
        const supaPaths = storageDeletedItems.filter((i) => i.provider === "supabase").map((i) => i.objectPath);
        if (r2Paths.length > 0) await markStorageObjectsDeleted(supabase, r2Paths, "r2");
        if (supaPaths.length > 0) await markStorageObjectsDeleted(supabase, supaPaths, "supabase");
      } else {
        failedIds.push(...storageDeletedIds);
      }
    }

    return NextResponse.json({
      deletedIds,
      failedIds,
      skippedUnauthorizedCount: Math.max(0, uniqueIds.length - ownedRows.length),
    });
  } catch (error) {
    console.error("[api/images/bulk] Unexpected POST error:", error);
    return NextResponse.json({ error: "Không thể thực hiện thao tác hàng loạt." }, { status: 500 });
  }
}
