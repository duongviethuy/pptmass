import { NextResponse, type NextRequest } from "next/server";

import { isObjectPathOwnedByUser } from "@/lib/account";
import { isModeratorOrAdmin } from "@/lib/auth";
import {
  buildAvatarProxyUrl,
  buildLibraryImageUrl,
  normalizeImageVisibility,
  sanitizeImageDisplayName,
} from "@/lib/library-images";
import {
  buildDatedImageFileName,
  deleteFromR2Storage,
  isR2StorageConfigured,
  uploadToR2Storage,
} from "@/lib/r2-storage";
import { isMissingTableError } from "@/lib/supabase/errors";
import {
  IMAGE_ALLOWED_MIME_TYPES,
  IMAGE_DEFAULT_MAX_OUTPUT_BYTES,
  IMAGE_FULL_HD_MAX_HEIGHT,
  IMAGE_FULL_HD_MAX_WIDTH,
  IMAGE_MAX_INPUT_BYTES,
  ImageValidationError,
  validateAndCompressImage,
} from "@/lib/image-processor";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const STORAGE_BUCKET = "mass-images";
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để tải hình ảnh lên." }, { status: 401 });
    }

    const formData = await request.formData();
    const entry = formData.get("file");
    const rawSlideId = String(formData.get("slideId") ?? "").trim();
    const rawScope = String(formData.get("scope") ?? "slide").trim();
    const scope: "slide" | "section" | "avatar" | "library" =
      rawScope === "avatar" ? "avatar" : rawScope === "section" ? "section" : rawScope === "library" ? "library" : "slide";
    const requestedVisibility = normalizeImageVisibility(String(formData.get("visibility") ?? "private").trim());
    const rawDisplayName = String(formData.get("displayName") ?? "").trim();

    if (!(entry instanceof File)) {
      return NextResponse.json({ error: "Không tìm thấy tệp ảnh được gửi lên." }, { status: 400 });
    }

    if (scope !== "avatar" && requestedVisibility === "public") {
      const canPublish = await isModeratorOrAdmin(user.id);
      if (!canPublish) {
        return NextResponse.json(
          { error: "Chỉ quản trị viên hoặc admin mới có quyền tải ảnh công khai." },
          { status: 403 },
        );
      }
    }

    if (entry.type && !IMAGE_ALLOWED_MIME_TYPES.has(entry.type.toLowerCase())) {
      return NextResponse.json(
        { error: "Chỉ hỗ trợ các định dạng ảnh phổ biến (JPG, PNG, WebP, GIF)." },
        { status: 400 },
      );
    }

    if (entry.size > IMAGE_MAX_INPUT_BYTES) {
      return NextResponse.json({ error: "Ảnh vượt quá dung lượng tối đa 15MB." }, { status: 400 });
    }

    if (scope !== "avatar" && !SAFE_ID_RE.test(rawSlideId)) {
      return NextResponse.json(
        { error: "Thông tin bài trình chiếu không hợp lệ. Vui lòng tải lại trang rồi thử lại." },
        { status: 400 },
      );
    }

    const inputBuffer = Buffer.from(await entry.arrayBuffer());
    const compressed = await validateAndCompressImage(inputBuffer, {
      maxBytes: scope === "avatar" ? 250 * 1024 : IMAGE_DEFAULT_MAX_OUTPUT_BYTES,
      maxWidth: scope === "avatar" ? 512 : IMAGE_FULL_HD_MAX_WIDTH,
      maxHeight: scope === "avatar" ? 512 : IMAGE_FULL_HD_MAX_HEIGHT,
      preserveTransparency: false,
      allowWebpFallback: false,
    });

    // Cấu trúc lưu trữ thống nhất trên Cloudflare R2 (`users/{userId}/...`):
    // - Ảnh đại diện: users/{userId}/avatar.jpg (ghi đè trực tiếp, kèm ?v=timestamp để xóa cache trình duyệt)
    // - Slide Thánh lễ: users/{userId}/slides/{slideId}/{ten-anh}
    // - Section cá nhân: users/{userId}/sections/{sectionId}/{ten-anh}
    // - Kho ảnh dùng chung: users/{userId}/library/{ten-anh}
    const relativePath =
      scope === "avatar"
        ? `users/${user.id}/avatar.jpg`
        : scope === "section"
          ? `users/${user.id}/sections/${rawSlideId}/${buildDatedImageFileName(compressed.extension)}`
          : scope === "library"
            ? `users/${user.id}/library/${buildDatedImageFileName(compressed.extension)}`
            : `users/${user.id}/slides/${rawSlideId}/${buildDatedImageFileName(compressed.extension)}`;
    const objectPath = relativePath;

    if (isR2StorageConfigured()) {
      const uploaded = await uploadToR2Storage({
        buffer: compressed.buffer,
        objectPath,
        contentType: compressed.contentType,
      });

      let imageId: string | undefined;
      let displayName: string | undefined;
      let resolvedUrl =
        scope === "avatar" ? buildAvatarProxyUrl(user.id, Date.now()) : uploaded.publicUrl;

      if (scope !== "avatar") {
        const fallbackFileName = objectPath.split("/").pop() ?? "Hinh-anh.jpg";
        displayName = sanitizeImageDisplayName(rawDisplayName || entry.name, fallbackFileName);
        const { data: inserted, error: insertError } = await supabase
          .from("library_images")
          .insert({
            owner_id: user.id,
            object_path: uploaded.objectPath,
            display_name: displayName,
            visibility: requestedVisibility,
            size_bytes: compressed.compressedBytes,
            mime_type: compressed.contentType,
            width: compressed.width,
            height: compressed.height,
          })
          .select("id")
          .single();

        if (!insertError && inserted?.id) {
          imageId = inserted.id;
          resolvedUrl = buildLibraryImageUrl(inserted.id);
        } else if (insertError && !isMissingTableError(insertError)) {
          console.error("[api/upload-image] Failed to record library_images metadata:", insertError.code, insertError.message);
        }
      }

      return NextResponse.json({
        id: imageId,
        displayName,
        visibility: scope === "avatar" ? undefined : requestedVisibility,
        url: resolvedUrl,
        objectPath: uploaded.objectPath,
        storage: "r2" as const,
        width: compressed.width,
        height: compressed.height,
        sizeBytes: compressed.compressedBytes,
        originalBytes: compressed.originalBytes,
        savedPercent: compressed.savedPercent,
        format: compressed.format,
      });
    }

    // Dự phòng sang Supabase Storage nếu chưa cấu hình R2_* (bucket `mass-images`)
    const { error: uploadError } = await supabase.storage.from(STORAGE_BUCKET).upload(relativePath, compressed.buffer, {
      contentType: compressed.contentType,
      cacheControl: "3600",
      upsert: scope === "avatar",
    });

    if (!uploadError) {
      const { data: publicUrlData } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(relativePath);
      if (publicUrlData?.publicUrl) {
        const publicUrl =
          scope === "avatar" ? `${publicUrlData.publicUrl}?v=${Date.now()}` : publicUrlData.publicUrl;
        return NextResponse.json({
          url: publicUrl,
          objectPath: relativePath,
          storage: "supabase" as const,
          width: compressed.width,
          height: compressed.height,
          sizeBytes: compressed.compressedBytes,
          originalBytes: compressed.originalBytes,
          savedPercent: compressed.savedPercent,
          format: compressed.format,
        });
      }
    }

    const missingR2Vars = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"].filter(
      (name) => !process.env[name]?.trim(),
    );
    const hint =
      missingR2Vars.length > 0
        ? ` Máy chủ thiếu biến môi trường: ${missingR2Vars.join(", ")}.`
        : "";

    return NextResponse.json(
      { error: `Dịch vụ lưu trữ ảnh chưa sẵn sàng.${hint}` },
      { status: 500 },
    );
  } catch (error) {
    if (error instanceof ImageValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[api/upload-image] Failed to process image upload:", error);
    return NextResponse.json({ error: "Không thể tải ảnh lên. Vui lòng thử lại." }, { status: 500 });
  }
}

/** Xóa các ảnh vừa tải lên (dùng khi rollback nếu bước lưu slide vào Supabase gặp lỗi). */
export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Bạn cần đăng nhập." }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as { objectPaths?: unknown } | null;
    const rawPaths = Array.isArray(body?.objectPaths) ? body.objectPaths : [];

    let deleted = 0;
    for (const item of rawPaths) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      if (!isObjectPathOwnedByUser(trimmed, user.id)) continue;
      const ok = await deleteFromR2Storage(trimmed).catch(() => false);
      if (ok) deleted += 1;
    }

    return NextResponse.json({ deleted });
  } catch (error) {
    console.error("[api/upload-image] Failed to rollback images:", error);
    return NextResponse.json({ error: "Không thể dọn dẹp ảnh tạm." }, { status: 500 });
  }
}
