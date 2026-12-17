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

    // Giữ nguyên tên tệp PDF gốc người dùng tải lên; nếu trùng tên tệp đã có trong thư mục user thì tự thêm hậu tố (2), (3)...
    const fallbackSlug = buildSafeStorageSlug(songTitle, "sheet-nhac");
    const preservedName = sanitizePreservedPdfFileName(entry.name, fallbackSlug);
    const baseWithoutExt = preservedName.replace(/\.pdf$/i, "");
    let finalFileName = preservedName;
    let objectPath = `users/${user.id}/songs/${finalFileName}`;

    for (let suffix = 2; suffix <= 20; suffix += 1) {
      const exists = await r2FileExists(objectPath);
      if (!exists) break;
      finalFileName = `${baseWithoutExt} (${suffix}).pdf`;
      objectPath = `users/${user.id}/songs/${finalFileName}`;
    }

    const uploaded = await uploadToR2Storage({
      buffer: compressed.buffer,
      objectPath,
      contentType: "application/pdf",
    });

    return NextResponse.json({
      url: uploaded.publicUrl,
      objectPath: uploaded.objectPath,
      storage: "r2" as const,
      pageCount: compressed.pageCount,
      originalBytes: compressed.originalBytes,
      compressedBytes: compressed.compressedBytes,
      maxBudgetBytes: compressed.maxBudgetBytes,
      strategy: compressed.strategy,
      appliedPpi: compressed.appliedPpi,
      withinBudget: compressed.withinBudget,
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

    if (!objectPath.startsWith(`users/${user.id}/songs/`) || !isObjectPathOwnedByUser(objectPath, user.id)) {
      return NextResponse.json({ error: "Đường dẫn tệp không hợp lệ." }, { status: 400 });
    }

    await deleteFromR2Storage(objectPath);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("[api/upload-song-pdf] Failed to delete PDF:", error);
    return NextResponse.json({ error: "Không thể xóa tệp PDF." }, { status: 500 });
  }
}
