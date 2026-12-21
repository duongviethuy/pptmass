import { NextResponse, type NextRequest } from "next/server";

import { isObjectPathOwnedByUser } from "@/lib/account";
import { getCurrentUser } from "@/lib/auth";
import {
  buildSafeStorageSlug,
  deleteFromR2Storage,
  isR2StorageConfigured,
  r2FileExists,
  sanitizePreservedPdfFileName,
  uploadToR2Storage,
} from "@/lib/r2-storage";
import {
  commitStorageReservationInternal,
  formatStorageBytesCompact,
  lookupStorageObjectIdentity,
  markStorageObjectsDeletedInternal,
  markStoragePendingCleanupInternal,
  releaseStorageReservationInternal,
  reserveStorageQuotaInternal,
} from "@/lib/storage-quota";
import { assertValidObjectPath, getDefaultBucketForProvider } from "@/lib/storage/provider";
import { createClient } from "@/lib/supabase/server";
import { MAX_PDF_UPLOAD_BYTES, compressPdfForStorage } from "@/lib/pdf-processor";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập trước khi tải bản nhạc PDF lên." },
        { status: 401 },
      );
    }

    if (!isR2StorageConfigured()) {
      return NextResponse.json(
        {
          error:
            "Dịch vụ lưu trữ tệp chưa sẵn sàng. Vui lòng thử lại sau.",
        },
        { status: 503 },
      );
    }

    const formData = await request.formData();
    const entry = formData.get("file");
    const songTitleRaw = formData.get("songTitle");
    const songTitle = typeof songTitleRaw === "string" ? songTitleRaw.trim() : "";

    if (!(entry instanceof File)) {
      return NextResponse.json({ error: "Không tìm thấy tệp PDF được gửi lên." }, { status: 400 });
    }

    const lowerName = entry.name.toLowerCase();
    if (entry.type && entry.type !== "application/pdf" && entry.type !== "application/octet-stream" && !lowerName.endsWith(".pdf")) {
      return NextResponse.json({ error: "Chỉ hỗ trợ định dạng tệp PDF (.pdf)." }, { status: 400 });
    }

    if (entry.size > MAX_PDF_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Tệp PDF vượt quá dung lượng tải lên tối đa (30MB)." },
        { status: 400 },
      );
    }

    const rawBuffer = Buffer.from(await entry.arrayBuffer());

    let compressed;
    try {
      compressed = await compressPdfForStorage(rawBuffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Tệp PDF không hợp lệ hoặc không thể xử lý.";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    // Chặn cứng nếu tệp sau tối ưu vẫn vượt trần cứng 8 MB
    if (!compressed.withinHardLimit) {
      return NextResponse.json(
        {
          error: `Bản nhạc PDF sau khi nén tối ưu (${formatStorageBytesCompact(compressed.compressedBytes)}) vẫn vượt giới hạn tối đa ${formatStorageBytesCompact(compressed.hardMaxBytes)} mỗi tệp. Vui lòng tách bớt trang hoặc giảm dung lượng tệp gốc.`,
          hardLimitExceeded: true,
        },
        { status: 413 },
      );
    }

    // Giữ nguyên tên tệp PDF gốc người dùng tải lên; nếu trùng tên tệp đã có trong thư mục user thì gắn mã định danh duy nhất
    const fallbackSlug = buildSafeStorageSlug(songTitle, "sheet-nhac");
    const preservedName = sanitizePreservedPdfFileName(entry.name, fallbackSlug);
    const baseWithoutExt = preservedName.replace(/\.pdf$/i, "");
    let finalFileName = preservedName;
    let objectPath = `users/${user.id}/songs/${finalFileName}`;

    if (await r2FileExists(objectPath)) {
      const uniqueSuffix = crypto.randomUUID().slice(0, 8);
      finalFileName = `${baseWithoutExt}-${uniqueSuffix}.pdf`;
      objectPath = `users/${user.id}/songs/${finalFileName}`;
    }

    const bucketName = getDefaultBucketForProvider("r2");
    const operationId = crypto.randomUUID();
    const reservation = await reserveStorageQuotaInternal({
      ownerId: user.id,
      operationId,
      reservedBytes: compressed.compressedBytes,
      fileCategory: "song-pdf",
      storageProvider: "r2",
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

    let uploaded;
    try {
      uploaded = await uploadToR2Storage({
        buffer: compressed.buffer,
        objectPath,
        contentType: "application/pdf",
      });
    } catch (uploadErr) {
      await releaseStorageReservationInternal({
        ownerId: user.id,
        reservationId: reservation.reservationId,
        operationId,
        reason: "r2_pdf_put_failed",
      });
      throw uploadErr;
    }

    const committed = await commitStorageReservationInternal({
      ownerId: user.id,
      reservationId: reservation.reservationId,
      operationId,
      storageProvider: "r2",
      bucket: bucketName,
      objectPath: uploaded.objectPath,
      fileCategory: "song-pdf",
      mimeType: "application/pdf",
      actualSizeBytes: compressed.compressedBytes,
      originalSizeBytes: compressed.originalBytes,
      checksumSha256: compressed.sha256,
      sourceSha256: compressed.sourceSha256,
    });

    if (!committed.ok) {
      const rolledBack = await deleteFromR2Storage(uploaded.objectPath).catch(() => false);
      if (rolledBack) {
        await releaseStorageReservationInternal({
          ownerId: user.id,
          reservationId: reservation.reservationId,
          operationId,
          reason: committed.error ?? "pdf_commit_failed",
        });
      } else {
        await markStoragePendingCleanupInternal({
          ownerId: user.id,
          reservationId: reservation.reservationId,
          operationId,
          storageProvider: "r2",
          bucket: bucketName,
          objectPath: uploaded.objectPath,
          fileCategory: "song-pdf",
          mimeType: "application/pdf",
          actualSizeBytes: compressed.compressedBytes,
          errorDetail: committed.error ?? "pdf_commit_failed",
        });
      }
      return NextResponse.json(
        { error: "Không thể chốt hạch toán dung lượng cho bản nhạc PDF. Thao tác đã được hoàn tác an toàn." },
        { status: 500 },
      );
    }

    const savedPercent =
      compressed.originalBytes > 0
        ? Math.max(0, Math.round(((compressed.originalBytes - compressed.compressedBytes) / compressed.originalBytes) * 100))
        : 0;

    return NextResponse.json({
      url: uploaded.publicUrl,
      objectPath: uploaded.objectPath,
      storage: "r2" as const,
      pageCount: compressed.pageCount,
      originalBytes: compressed.originalBytes,
      compressedBytes: compressed.compressedBytes,
      savedPercent,
      maxBudgetBytes: compressed.maxBudgetBytes,
      softCapBytes: compressed.softCapBytes,
      hardMaxBytes: compressed.hardMaxBytes,
      pdfClass: compressed.pdfClass,
      strategy: compressed.strategy,
      appliedPpi: compressed.appliedPpi,
      withinBudget: compressed.withinBudget,
      withinSoftCap: compressed.withinSoftCap,
      withinHardLimit: compressed.withinHardLimit,
    });
  } catch (error) {
    console.error("[api/upload-song-pdf] Failed to process or upload PDF:", error);
    const detail = error instanceof Error ? error.message : "";
    const hint = detail.includes("HTTP 401")
      ? "Dịch vụ lưu trữ tệp chưa thể xác thực. Vui lòng thử lại sau."
      : detail.includes("HTTP 404")
        ? "Dịch vụ lưu trữ tệp chưa sẵn sàng. Vui lòng thử lại sau."
        : "Không thể tải tệp PDF lên. Vui lòng thử lại.";
    return NextResponse.json({ error: hint }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as { objectPath?: string } | null;
    const objectPath = typeof body?.objectPath === "string" ? body.objectPath.trim() : "";

    const pathCheck = assertValidObjectPath(objectPath);
    if (!pathCheck.valid || !objectPath.startsWith(`users/${user.id}/songs/`) || !isObjectPathOwnedByUser(objectPath, user.id)) {
      return NextResponse.json({ error: "Đường dẫn tệp không hợp lệ." }, { status: 400 });
    }

    const supabase = await createClient();
    const identity = await lookupStorageObjectIdentity(supabase, user.id, pathCheck.normalized);
    const bucket = identity?.bucket ?? getDefaultBucketForProvider("r2");

    const deleted = await deleteFromR2Storage(pathCheck.normalized);
    if (deleted) {
      await markStorageObjectsDeletedInternal({
        ownerId: user.id,
        identities: [{ provider: "r2", bucket, objectPath: pathCheck.normalized }],
      });
    }
    return NextResponse.json({ deleted });
  } catch (error) {
    console.error("[api/upload-song-pdf] Failed to delete PDF:", error);
    return NextResponse.json({ error: "Không thể xóa tệp PDF." }, { status: 500 });
  }
}
