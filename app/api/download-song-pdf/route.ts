import { NextResponse, type NextRequest } from "next/server";
import { unstable_rethrow } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { getFileNameFromUrl } from "@/lib/format";
import {
  buildSafeStorageSlug,
  downloadFromR2Storage,
  extractR2ObjectPathFromUrl,
  getR2StorageConfig,
} from "@/lib/r2-storage";
import { fetchStoredAsset, isAllowedStoredAssetUrl } from "@/lib/safe-stored-asset";
import { buildAttachmentHeaders } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

/**
 * Proxy PDF bài hát công khai hoặc của chủ sở hữu từ Cloudflare R2 (có chữ ký AWS SigV4, hoạt động cả khi tắt Public Access).
 * - Mặc định trả về header `attachment` để tải về máy.
 * - Khi truyền `?inline=1` trả về header `inline` để xem trực tiếp trong tab mới.
 * - Khi truyền `?preview=1` trả về `application/octet-stream` không kèm `Content-Disposition` để client tải qua `fetch()` → `Blob URL`, tránh trình quản lý tải xuống (IDM) chặn khung xem trước PDF.
 */
export async function GET(request: NextRequest) {
  try {
    const songId = request.nextUrl.searchParams.get("id")?.trim() ?? "";
    const isInline = request.nextUrl.searchParams.get("inline") === "1";
    const isPreview = request.nextUrl.searchParams.get("preview") === "1";
    if (!songId) {
      return NextResponse.json({ error: "Thiếu mã bài hát." }, { status: 400 });
    }

    const user = await getCurrentUser();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("songs")
      .select("id, title, pdf_url, is_public, created_by")
      .eq("id", songId)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Không tìm thấy bài hát." }, { status: 404 });
    }

    const row = data as {
      id: string;
      title: string;
      pdf_url?: string | null;
      is_public?: boolean | null;
      created_by: string;
    };

    const isOwner = Boolean(user && row.created_by === user.id);
    const isPublic = row.is_public !== false;
    if (!isOwner && !isPublic) {
      return NextResponse.json({ error: "Bạn không có quyền xem bản nhạc PDF này." }, { status: 403 });
    }

    const pdfUrl = row.pdf_url?.trim();
    const assetConfig = {
      r2PublicBaseUrl: getR2StorageConfig()?.publicBaseUrl,
    };
    if (!pdfUrl || !isAllowedStoredAssetUrl(pdfUrl, assetConfig)) {
      return NextResponse.json({ error: "Bài hát này chưa có bản nhạc PDF đính kèm." }, { status: 404 });
    }

    const r2ObjectPath = extractR2ObjectPathFromUrl(pdfUrl);
    let downloaded: { buffer: Buffer; contentType: string } | null = null;
    if (r2ObjectPath) {
      downloaded = await downloadFromR2Storage(r2ObjectPath);
    }
    if (!downloaded) {
      downloaded = await fetchStoredAsset(
        pdfUrl,
        assetConfig,
        { maxBytes: 30 * 1024 * 1024, allowedContentTypes: new Set(["application/pdf", "application/octet-stream"]) },
      );
    }

    if (!downloaded || downloaded.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      return NextResponse.json(
        { error: "Không thể tải bản nhạc PDF lúc này. Vui lòng thử lại sau." },
        { status: 502 },
      );
    }

    if (isPreview) {
      return new NextResponse(new Uint8Array(downloaded.buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": isPublic ? "private, max-age=300" : "private, no-store",
        },
      });
    }

    const originalName = getFileNameFromUrl(pdfUrl, "");
    const asciiFallback = `${buildSafeStorageSlug(row.title, "sheet-nhac")}.pdf`;
    const displayName = originalName.toLowerCase().endsWith(".pdf") ? originalName : asciiFallback;

    const headers = buildAttachmentHeaders({
      contentType: "application/pdf",
      fileName: displayName,
      asciiFallback,
    });
    if (isInline && typeof headers["Content-Disposition"] === "string") {
      headers["Content-Disposition"] = headers["Content-Disposition"].replace(/^attachment;/i, "inline;");
    }
    headers["Cache-Control"] = isPublic ? "private, max-age=300" : "private, no-store";

    return new NextResponse(new Uint8Array(downloaded.buffer), {
      status: 200,
      headers,
    });
  } catch (error) {
    unstable_rethrow(error);
    console.error("[api/download-song-pdf] Failed to download song PDF:", error);
    return NextResponse.json({ error: "Không thể tải bản nhạc PDF về máy." }, { status: 500 });
  }
}
