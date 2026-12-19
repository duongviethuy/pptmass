import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { getCurrentUser, isModeratorOrAdmin } from "@/lib/auth";
import { isValidUuid } from "@/lib/format";
import { normalizeImageVisibility } from "@/lib/library-images";
import { checkRateLimit } from "@/lib/rate-limit";
import { isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

const createFolderSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Tên thư mục không được để trống." })
    .max(80, { error: "Tên thư mục tối đa 80 ký tự." })
    .transform((val) => val.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim())
    .refine((val) => val.length > 0, { error: "Tên thư mục không hợp lệ." }),
  parentId: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine((val) => !val || isValidUuid(val), { error: "Thư mục cha không hợp lệ." }),
  visibility: z.enum(["private", "public"]).optional().default("private"),
});

/** POST /api/account/folders — Tạo thư mục mới trong kho hình ảnh. */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để tạo thư mục." }, { status: 401 });
    }

    const rate = checkRateLimit(`folder-mutate:${user.id}`, { limit: 30, windowMs: 60_000 });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Thao tác quá nhanh. Vui lòng thử lại sau ${rate.retryAfterSeconds} giây.` },
        { status: 429 },
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = createFolderSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Thông tin thư mục không hợp lệ." },
        { status: 400 },
      );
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

    let effectiveVisibility = normalizeImageVisibility(parsed.data.visibility);
    const parentId = parsed.data.parentId || null;

    if (parentId) {
      const { data: parentRow, error: parentErr } = await supabase
        .from("library_folders")
        .select("id, owner_id, visibility")
        .eq("id", parentId)
        .maybeSingle();

      if (parentErr) {
        if (isMissingTableError(parentErr)) {
          return NextResponse.json(
            { error: "Bảng thư mục chưa được khởi tạo trên Supabase. Vui lòng chạy file migration mới nhất." },
            { status: 503 },
          );
        }
        return NextResponse.json({ error: "Không thể kiểm tra thư mục cha." }, { status: 500 });
      }
      if (!parentRow || parentRow.owner_id !== user.id) {
        return NextResponse.json({ error: "Thư mục cha không tồn tại hoặc không thuộc quyền của bạn." }, { status: 403 });
      }
      // Thư mục con luôn thừa hưởng chế độ Công khai/Riêng tư của thư mục cha
      effectiveVisibility = normalizeImageVisibility(parentRow.visibility);
    }

    if (effectiveVisibility === "public" && !canPublish) {
      return NextResponse.json(
        { error: "Chỉ quản trị viên hoặc admin mới có quyền tạo thư mục công khai." },
        { status: 403 },
      );
    }

    const { data: inserted, error: insertError } = await supabase
      .from("library_folders")
      .insert({
        owner_id: user.id,
        parent_id: parentId,
        name: parsed.data.name,
        visibility: effectiveVisibility,
      })
      .select("id, parent_id, name, visibility, created_at")
      .single();

    if (insertError || !inserted) {
      if (insertError && isMissingTableError(insertError)) {
        return NextResponse.json(
          { error: "Bảng thư mục chưa được khởi tạo trên Supabase. Vui lòng chạy file migration mới nhất." },
          { status: 503 },
        );
      }
      console.error("[api/account/folders] Failed to create folder:", insertError?.code, insertError?.message);
      return NextResponse.json({ error: "Không thể tạo thư mục mới." }, { status: 500 });
    }

    const insertedParentId = inserted.parent_id ?? null;

    return NextResponse.json({
      folder: {
        id: inserted.id,
        parentId: insertedParentId,
        name: inserted.name,
        visibility: inserted.visibility,
        ownerId: user.id,
        ownerName: currentDisplayName,
        isOwner: true,
        canManage: true,
        canChangeVisibility: canPublish && insertedParentId === null,
        createdAt: inserted.created_at,
      },
    });
  } catch (error) {
    console.error("[api/account/folders] Unexpected POST error:", error);
    return NextResponse.json({ error: "Không thể tạo thư mục." }, { status: 500 });
  }
}
