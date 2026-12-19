import * as mupdf from "mupdf";
import { NextResponse, type NextRequest } from "next/server";
import { unstable_rethrow } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import {
  downloadFromR2Storage,
  extractR2ObjectPathFromUrl,
  getR2StorageConfig,
} from "@/lib/r2-storage";
import { fetchStoredAsset, isAllowedStoredAssetUrl } from "@/lib/safe-stored-asset";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

async function loadAuthorizedSongPdfBuffer(songId: string) {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("songs")
    .select("id, pdf_url, is_public, created_by")
    .eq("id", songId)
    .single();

  if (error || !data) {
    return { status: 404 as const, error: "Không tìm thấy bài hát." };
  }

  const row = data as {
    id: string;
    pdf_url?: string | null;
    is_public?: boolean | null;
    created_by: string;
  };

  const isOwner = Boolean(user && row.created_by === user.id);
  const isPublic = row.is_public !== false;
  if (!isOwner && !isPublic) {
    return { status: 403 as const, error: "Bạn không có quyền xem bản nhạc PDF này." };
  }

  const pdfUrl = row.pdf_url?.trim();
  const assetConfig = {
    r2PublicBaseUrl: getR2StorageConfig()?.publicBaseUrl,
  };
  if (!pdfUrl || !isAllowedStoredAssetUrl(pdfUrl, assetConfig)) {
    return { status: 404 as const, error: "Bài hát này chưa có bản nhạc PDF đính kèm." };
  }

  const r2ObjectPath = extractR2ObjectPathFromUrl(pdfUrl);
  let downloaded: { buffer: Buffer; contentType: string } | null = null;
  if (r2ObjectPath) {
    downloaded = await downloadFromR2Storage(r2ObjectPath);
  }
  if (!downloaded) {
    downloaded = await fetchStoredAsset(pdfUrl, assetConfig, {
      maxBytes: 30 * 1024 * 1024,
      allowedContentTypes: new Set(["application/pdf", "application/octet-stream"]),
    });
  }

  if (!downloaded || downloaded.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return { status: 502 as const, error: "Không thể tải bản nhạc PDF lúc này." };
  }

  return { status: 200 as const, buffer: downloaded.buffer, isPublic };
}

/**
 * Render bản nhạc PDF bài hát thành ảnh PNG sắc nét phía server (dùng MuPDF sẵn có)
 * để khung xem trước trong app sạch sẽ, nền trắng, không dính viền đen / scrollbar mặc định của Chrome PDF viewer,
 * và không bị trình bắt link (như IDM) chặn.
 *
 * - `?id=<songId>&info=1` → trả về `{ pageCount }`.
 * - `?id=<songId>&page=<1..N>` → trả về ảnh PNG trang tương ứng (độ phân giải cao, rõ nốt nhạc).
 */
export async function GET(request: NextRequest) {
  try {
    const songId = request.nextUrl.searchParams.get("id")?.trim() ?? "";
    const infoOnly = request.nextUrl.searchParams.get("info") === "1";
    const pageParam = Number(request.nextUrl.searchParams.get("page") ?? "1");

    if (!songId) {
      return NextResponse.json({ error: "Thiếu mã bài hát." }, { status: 400 });
    }

    const loaded = await loadAuthorizedSongPdfBuffer(songId);
    if (loaded.status !== 200) {
      return NextResponse.json({ error: loaded.error }, { status: loaded.status });
    }

    mupdf.setLog({ error: () => {}, warning: () => {} });
    let doc: mupdf.Document | null = null;
    try {
      doc = mupdf.Document.openDocument(new Uint8Array(loaded.buffer), "application/pdf");
      if (!doc.isPDF() || doc.needsPassword()) {
        return NextResponse.json({ error: "Không thể hiển thị tệp PDF này." }, { status: 422 });
      }

      const pageCount = doc.countPages();
      if (pageCount <= 0) {
        return NextResponse.json({ error: "Tệp PDF không có trang nào." }, { status: 422 });
      }

      const cacheControl = loaded.isPublic ? "private, max-age=3600" : "private, max-age=300";

      if (infoOnly) {
        return NextResponse.json(
          { pageCount },
          { headers: { "Cache-Control": cacheControl } },
        );
      }

      const safePage = Number.isFinite(pageParam)
        ? Math.min(pageCount, Math.max(1, Math.floor(pageParam)))
        : 1;

      const page = doc.loadPage(safePage - 1);
      const bounds = page.getBounds();
      const widthPt = Math.max(1, bounds[2] - bounds[0]);
      // Render sắc nét ~1400px chiều ngang để nốt nhạc & lời ca rõ trên màn hình Retina
      const targetWidthPx = 1400;
      const scale = Math.min(2.6, Math.max(1.2, targetWidthPx / widthPt));
      const matrix = mupdf.Matrix.scale(scale, scale);

      const pixmap = page.toPixmap(matrix, mupdf.ColorSpace.DeviceRGB, false, true);
      const pngBytes = pixmap.asPNG();
      pixmap.destroy();
      page.destroy();

      return new NextResponse(new Uint8Array(pngBytes), {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "X-Content-Type-Options": "nosniff",
          "X-Pdf-Page-Count": String(pageCount),
          "Cache-Control": cacheControl,
        },
      });
    } finally {
      doc?.destroy();
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error("[api/song-pdf-pages] Failed to render PDF page:", error);
    return NextResponse.json({ error: "Không thể hiển thị trang PDF." }, { status: 500 });
  }
}
