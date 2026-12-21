import { NextResponse, type NextRequest } from "next/server";

import { isObjectPathOwnedByUser } from "@/lib/account";
import { isModeratorOrAdmin } from "@/lib/auth";
import { isValidUuid } from "@/lib/format";
import {
  buildAvatarProxyUrl,
  buildLibraryImageUrl,
  normalizeImageVisibility,
  sanitizeImageDisplayName,
} from "@/lib/library-images";
import {
  buildDatedImageFileName,
  isR2StorageConfigured,
  uploadToR2Storage,
} from "@/lib/r2-storage";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  commitStorageReservationInternal,
  deleteStoredObjectByProvider,
  findExistingUserImageBySha,
  lookupStorageObjectIdentity,
  markStorageObjectsDeletedInternal,
  markStoragePendingCleanupInternal,
  releaseStorageReservationInternal,
  reserveStorageQuotaInternal,
  type StorageFileCategory,
  type StorageProviderName,
} from "@/lib/storage-quota";
import { assertValidObjectPath, getDefaultBucketForProvider } from "@/lib/storage/provider";
import { isMissingColumnError, isMissingTableError } from "@/lib/supabase/errors";
import {
  IMAGE_ALLOWED_MIME_TYPES,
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

    const rate = checkRateLimit(`upload-image:${user.id}`, { limit: 45, windowMs: 60_000 });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Bạn đang tải ảnh lên quá nhanh. Vui lòng thử lại sau ${rate.retryAfterSeconds} giây.` },
        { status: 429 },
      );
    }

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredBytes = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredBytes) && declaredBytes > IMAGE_MAX_INPUT_BYTES + 2 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Yêu cầu tải ảnh vượt quá dung lượng cho phép (15MB)." },
          { status: 413 },
        );
      }
    }

    const formData = await request.formData();
    const entry = formData.get("file");
    const rawSlideId = String(formData.get("slideId") ?? "").trim();
    const rawScope = String(formData.get("scope") ?? "slide").trim();
    const scope: "slide" | "section" | "avatar" | "library" =
      rawScope === "avatar" ? "avatar" : rawScope === "section" ? "section" : rawScope === "library" ? "library" : "slide";
    let effectiveVisibility = normalizeImageVisibility(String(formData.get("visibility") ?? "private").trim());
    const rawDisplayName = String(formData.get("displayName") ?? "").trim();
    const rawFolderId = String(formData.get("folderId") ?? "").trim();
    let validatedFolderId: string | null = null;

    if (rawFolderId && scope !== "avatar") {
      if (!isValidUuid(rawFolderId)) {
        return NextResponse.json({ error: "Thư mục đích không hợp lệ." }, { status: 400 });
      }
      const { data: folderRow, error: folderErr } = await supabase
        .from("library_folders")
        .select("id, owner_id, visibility")
        .eq("id", rawFolderId)
        .maybeSingle();
      if (!folderErr && folderRow && folderRow.owner_id === user.id) {
        validatedFolderId = folderRow.id;
        // Ảnh tải vào thư mục luôn thừa hưởng đúng chế độ Công khai/Riêng tư của thư mục đó
        effectiveVisibility = normalizeImageVisibility(folderRow.visibility);
      } else if (!folderErr || !isMissingTableError(folderErr)) {
        return NextResponse.json({ error: "Không tìm thấy thư mục đích hoặc bạn không có quyền ghi." }, { status: 403 });
      }
    } else if (!rawFolderId && (scope === "slide" || scope === "section")) {
      // Ảnh tải lên từ trình soạn thảo slide/section tự động lưu vào thư mục mặc định "Ảnh tải lên"
      const DEFAULT_UPLOAD_FOLDER_NAME = "Ảnh tải lên";
      const { data: existingFolder, error: lookupErr } = await supabase
        .from("library_folders")
        .select("id, visibility")
        .eq("owner_id", user.id)
        .is("parent_id", null)
        .eq("name", DEFAULT_UPLOAD_FOLDER_NAME)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (!lookupErr && existingFolder) {
        validatedFolderId = existingFolder.id;
        effectiveVisibility = normalizeImageVisibility(existingFolder.visibility);
      } else if (!lookupErr) {
        const { data: createdFolder, error: createErr } = await supabase
          .from("library_folders")
          .insert({
            owner_id: user.id,
            parent_id: null,
            name: DEFAULT_UPLOAD_FOLDER_NAME,
            visibility: "private",
          })
          .select("id, visibility")
          .single();

        if (!createErr && createdFolder) {
          validatedFolderId = createdFolder.id;
          effectiveVisibility = normalizeImageVisibility(createdFolder.visibility);
        }
      }
    }

    if (!(entry instanceof File)) {
      return NextResponse.json({ error: "Không tìm thấy tệp ảnh được gửi lên." }, { status: 400 });
    }

    if (scope !== "avatar" && effectiveVisibility === "public") {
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
      profile: scope === "avatar" ? "avatar" : "photo",
      // Đảm bảo avatar luôn là JPEG (.jpg) khớp đúng đường dẫn cố định users/{userId}/avatar.jpg
      ...(scope === "avatar" ? { allowWebpFallback: false } : {}),
    });

    const fileCategory: StorageFileCategory =
      scope === "avatar"
        ? "avatar-image"
        : scope === "section"
          ? "section-image"
          : scope === "library"
            ? "library-image"
            : "slide-image";

    // Khử trùng lặp âm thầm theo mã băm SHA-256 trong phạm vi CÙNG một người dùng (không tốn thêm dung lượng)
    if (scope !== "avatar") {
      const existing = await findExistingUserImageBySha(supabase, user.id, compressed.sha256);
      if (existing) {
        return NextResponse.json({
          id: existing.id,
          folderId: existing.folderId ?? validatedFolderId,
          displayName: existing.displayName,
          visibility: existing.visibility,
          url: buildLibraryImageUrl(existing.id),
          objectPath: existing.objectPath,
          storage: existing.storageProvider,
          width: existing.width ?? compressed.width,
          height: existing.height ?? compressed.height,
          sizeBytes: existing.sizeBytes || compressed.compressedBytes,
          originalBytes: compressed.originalBytes,
          savedPercent: compressed.savedPercent,
          format: compressed.format,
          reused: true,
        });
      }
    }

    // Cấu trúc lưu trữ thống nhất (`users/{userId}/...`):
    // - Ảnh đại diện: users/{userId}/avatar.{ext} (ghi đè trực tiếp, kèm ?v=timestamp để xóa cache trình duyệt)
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

    const recordLibraryMetadata = async (
      provider: StorageProviderName,
      savedObjectPath: string,
    ): Promise<{ id?: string; displayName: string; tableMissing: boolean }> => {
      const fallbackFileName = savedObjectPath.split("/").pop() ?? "Hinh-anh.jpg";
      const cleanName = sanitizeImageDisplayName(rawDisplayName || entry.name, fallbackFileName);

      const extendedPayload = {
        owner_id: user.id,
        folder_id: validatedFolderId,
        object_path: savedObjectPath,
        display_name: cleanName,
        visibility: effectiveVisibility,
        storage_provider: provider,
        size_bytes: compressed.compressedBytes,
        original_size_bytes: compressed.originalBytes,
        checksum_sha256: compressed.sha256,
        mime_type: compressed.contentType,
        width: compressed.width,
        height: compressed.height,
      };

      const firstTry = await supabase.from("library_images").insert(extendedPayload).select("id").single();
      if (!firstTry.error && firstTry.data?.id) {
        return { id: firstTry.data.id, displayName: cleanName, tableMissing: false };
      }

      if (firstTry.error && isMissingTableError(firstTry.error)) {
        return { displayName: cleanName, tableMissing: true };
      }

      // Dự phòng nếu DB chưa thêm các cột mới `folder_id` / `storage_provider` / `checksum_sha256`
      if (firstTry.error && isMissingColumnError(firstTry.error)) {
        const legacyTry = await supabase
          .from("library_images")
          .insert({
            owner_id: user.id,
            object_path: savedObjectPath,
            display_name: cleanName,
            visibility: effectiveVisibility,
            size_bytes: compressed.compressedBytes,
            mime_type: compressed.contentType,
            width: compressed.width,
            height: compressed.height,
          })
          .select("id")
          .single();

        if (!legacyTry.error && legacyTry.data?.id) {
          return { id: legacyTry.data.id, displayName: cleanName, tableMissing: false };
        }
      }

      throw new Error("METADATA_INSERT_FAILED");
    };

    const preferredProvider: StorageProviderName = isR2StorageConfigured() ? "r2" : "supabase";
    const bucketName = getDefaultBucketForProvider(preferredProvider);
    const operationId = crypto.randomUUID();

    // Đặt chỗ quota nguyên tử qua service-role RPC TRƯỚC khi ghi byte thật lên kho lưu trữ
    const reservation = await reserveStorageQuotaInternal({
      ownerId: user.id,
      operationId,
      reservedBytes: compressed.compressedBytes,
      fileCategory,
      storageProvider: preferredProvider,
      bucket: bucketName,
      objectPath,
    });
    if (!reservation.allowed) {
      const status =
        reservation.reason === "account_disabled"
          ? 403
          : reservation.reason === "rpc_error" ||
              reservation.reason === "service_role_missing" ||
              reservation.reason === "provider_disabled" ||
              reservation.reason === "provider_accounting_incomplete"
            ? 503
            : 413;
      return NextResponse.json(
        {
          error: reservation.message,
          quotaExceeded: reservation.reason.includes("quota_exceeded"),
          reason: reservation.reason,
        },
        { status },
      );
    }

    const rollbackOrPendingCleanup = async (
      provider: StorageProviderName,
      bucket: string,
      path: string,
      reason: string,
    ) => {
      const rolledBack = await deleteStoredObjectByProvider(supabase, {
        provider,
        bucket,
        objectPath: path,
      });
      if (rolledBack) {
        await releaseStorageReservationInternal({
          ownerId: user.id,
          reservationId: reservation.reservationId,
          operationId,
          reason,
        });
      } else {
        await markStoragePendingCleanupInternal({
          ownerId: user.id,
          reservationId: reservation.reservationId,
          operationId,
          storageProvider: provider,
          bucket,
          objectPath: path,
          fileCategory,
          mimeType: compressed.contentType,
          actualSizeBytes: compressed.compressedBytes,
          errorDetail: reason,
        });
      }
    };

    if (preferredProvider === "r2") {
      let uploaded;
      try {
        uploaded = await uploadToR2Storage({
          buffer: compressed.buffer,
          objectPath,
          contentType: compressed.contentType,
        });
      } catch (uploadErr) {
        await releaseStorageReservationInternal({
          ownerId: user.id,
          reservationId: reservation.reservationId,
          operationId,
          reason: "r2_put_failed",
        });
        throw uploadErr;
      }

      let imageId: string | undefined;
      let displayName: string | undefined;
      let resolvedUrl =
        scope === "avatar" ? buildAvatarProxyUrl(user.id, Date.now()) : uploaded.publicUrl;

      if (scope !== "avatar") {
        try {
          const metaRes = await recordLibraryMetadata("r2", uploaded.objectPath);
          displayName = metaRes.displayName;
          if (metaRes.id) {
            imageId = metaRes.id;
            resolvedUrl = buildLibraryImageUrl(metaRes.id);
          }
        } catch {
          await rollbackOrPendingCleanup("r2", bucketName, uploaded.objectPath, "metadata_insert_failed");
          return NextResponse.json(
            { error: "Không thể lưu thông tin ảnh vào cơ sở dữ liệu. Tệp tải lên đã được hoàn tác an toàn." },
            { status: 500 },
          );
        }
      }

      const committed = await commitStorageReservationInternal({
        ownerId: user.id,
        reservationId: reservation.reservationId,
        operationId,
        storageProvider: "r2",
        bucket: bucketName,
        objectPath: uploaded.objectPath,
        fileCategory,
        mimeType: compressed.contentType,
        actualSizeBytes: compressed.compressedBytes,
        originalSizeBytes: compressed.originalBytes,
        checksumSha256: compressed.sha256,
        sourceSha256: compressed.sourceSha256,
      });

      if (!committed.ok) {
        if (imageId) {
          await supabase.from("library_images").delete().eq("id", imageId).eq("owner_id", user.id);
        }
        await rollbackOrPendingCleanup("r2", bucketName, uploaded.objectPath, committed.error ?? "commit_failed");
        return NextResponse.json(
          { error: "Không thể chốt hạch toán dung lượng cho tệp tải lên. Thao tác đã được hoàn tác an toàn." },
          { status: 500 },
        );
      }

      return NextResponse.json({
        id: imageId,
        folderId: validatedFolderId,
        displayName,
        visibility: scope === "avatar" ? undefined : effectiveVisibility,
        url: resolvedUrl,
        objectPath: uploaded.objectPath,
        storage: "r2" as const,
        width: compressed.width,
        height: compressed.height,
        sizeBytes: compressed.compressedBytes,
        originalBytes: compressed.originalBytes,
        savedPercent: compressed.savedPercent,
        format: compressed.format,
        hasTransparency: compressed.hasTransparency,
        profile: compressed.profile,
      });
    }

    // Dự phòng sang Supabase Storage riêng tư (`mass-images` private bucket + Signed URL qua /api/images/[id])
    const { error: uploadError } = await supabase.storage.from(STORAGE_BUCKET).upload(relativePath, compressed.buffer, {
      contentType: compressed.contentType,
      cacheControl: "3600",
      upsert: scope === "avatar",
    });

    if (!uploadError) {
      if (scope === "avatar") {
        const committed = await commitStorageReservationInternal({
          ownerId: user.id,
          reservationId: reservation.reservationId,
          operationId,
          storageProvider: "supabase",
          bucket: STORAGE_BUCKET,
          objectPath: relativePath,
          fileCategory,
          mimeType: compressed.contentType,
          actualSizeBytes: compressed.compressedBytes,
          originalSizeBytes: compressed.originalBytes,
          checksumSha256: compressed.sha256,
          sourceSha256: compressed.sourceSha256,
        });
        if (!committed.ok) {
          await rollbackOrPendingCleanup("supabase", STORAGE_BUCKET, relativePath, committed.error ?? "supabase_avatar_commit_failed");
          return NextResponse.json(
            { error: "Không thể chốt hạch toán dung lượng cho ảnh đại diện. Thao tác đã được hoàn tác an toàn." },
            { status: 500 },
          );
        }

        const signed = await supabase.storage.from(STORAGE_BUCKET).createSignedUrl(relativePath, 3600);
        if (!signed.data?.signedUrl) {
          // Object đã commit thành công nên KHÔNG giải phóng reservation; báo lỗi rõ ràng để client tải lại URL
          return NextResponse.json(
            { error: "Đã lưu ảnh đại diện nhưng chưa thể tạo đường dẫn xem tạm. Vui lòng tải lại trang." },
            { status: 502 },
          );
        }

        return NextResponse.json({
          url: signed.data.signedUrl,
          objectPath: relativePath,
          storage: "supabase" as const,
          width: compressed.width,
          height: compressed.height,
          sizeBytes: compressed.compressedBytes,
          originalBytes: compressed.originalBytes,
          savedPercent: compressed.savedPercent,
          format: compressed.format,
          hasTransparency: compressed.hasTransparency,
          profile: compressed.profile,
        });
      }

      let metaRes: { id?: string; displayName: string; tableMissing: boolean };
      try {
        metaRes = await recordLibraryMetadata("supabase", relativePath);
      } catch {
        await rollbackOrPendingCleanup("supabase", STORAGE_BUCKET, relativePath, "supabase_metadata_insert_failed");
        return NextResponse.json(
          { error: "Không thể lưu thông tin ảnh vào cơ sở dữ liệu. Tệp tải lên đã được hoàn tác an toàn." },
          { status: 500 },
        );
      }

      if (!metaRes.id) {
        await rollbackOrPendingCleanup("supabase", STORAGE_BUCKET, relativePath, "supabase_metadata_id_missing");
        return NextResponse.json(
          { error: "Không thể tạo mã bản ghi thư viện ảnh. Tệp tải lên đã được hoàn tác an toàn." },
          { status: 500 },
        );
      }

      const committed = await commitStorageReservationInternal({
        ownerId: user.id,
        reservationId: reservation.reservationId,
        operationId,
        storageProvider: "supabase",
        bucket: STORAGE_BUCKET,
        objectPath: relativePath,
        fileCategory,
        mimeType: compressed.contentType,
        actualSizeBytes: compressed.compressedBytes,
        originalSizeBytes: compressed.originalBytes,
        checksumSha256: compressed.sha256,
        sourceSha256: compressed.sourceSha256,
      });

      if (!committed.ok) {
        await supabase.from("library_images").delete().eq("id", metaRes.id).eq("owner_id", user.id);
        await rollbackOrPendingCleanup("supabase", STORAGE_BUCKET, relativePath, committed.error ?? "supabase_commit_failed");
        return NextResponse.json(
          { error: "Không thể chốt hạch toán dung lượng cho ảnh. Thao tác đã được hoàn tác an toàn." },
          { status: 500 },
        );
      }

      return NextResponse.json({
        id: metaRes.id,
        folderId: validatedFolderId,
        displayName: metaRes.displayName,
        visibility: effectiveVisibility,
        url: buildLibraryImageUrl(metaRes.id),
        objectPath: relativePath,
        storage: "supabase" as const,
        width: compressed.width,
        height: compressed.height,
        sizeBytes: compressed.compressedBytes,
        originalBytes: compressed.originalBytes,
        savedPercent: compressed.savedPercent,
        format: compressed.format,
        hasTransparency: compressed.hasTransparency,
        profile: compressed.profile,
      });
    } else {
      await releaseStorageReservationInternal({
        ownerId: user.id,
        reservationId: reservation.reservationId,
        operationId,
        reason: "supabase_put_failed",
      });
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

    const deletedIdentities: Array<{ provider: StorageProviderName; bucket: string; objectPath: string }> = [];
    for (const item of rawPaths) {
      if (typeof item !== "string") continue;
      const check = assertValidObjectPath(item.trim());
      if (!check.valid || !isObjectPathOwnedByUser(check.normalized, user.id)) continue;

      const identity = await lookupStorageObjectIdentity(supabase, user.id, check.normalized);
      if (!identity) continue;

      const ok = await deleteStoredObjectByProvider(supabase, {
        provider: identity.provider,
        bucket: identity.bucket,
        objectPath: identity.objectPath,
      });
      if (ok) {
        deletedIdentities.push({
          provider: identity.provider,
          bucket: identity.bucket,
          objectPath: identity.objectPath,
        });
      }
    }

    if (deletedIdentities.length > 0) {
      await markStorageObjectsDeletedInternal({
        ownerId: user.id,
        identities: deletedIdentities,
      });
    }

    return NextResponse.json({ deleted: deletedIdentities.length });
  } catch (error) {
    console.error("[api/upload-image] Failed to rollback images:", error);
    return NextResponse.json({ error: "Không thể dọn dẹp ảnh tạm." }, { status: 500 });
  }
}
