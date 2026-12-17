import { NextResponse, type NextRequest } from "next/server";
import { unstable_rethrow } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { buildSafeStorageSlug, getBunnyStorageConfig } from "@/lib/bunny-storage";
import { getFileNameFromUrl } from "@/lib/format";
import { fetchStoredAsset, isAllowedStoredAssetUrl } from "@/lib/safe-stored-asset";
import { buildAttachmentHeaders } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

/** Proxy PDF bài hát công khai hoặc của chủ sở hữu, chỉ từ storage đã cấu hình và có giới hạn nội dung. */
export async function GET(request: NextRequest) {
  try {
    const songId = request.nextUrl.searchParams.get("id")?.trim() ?? "";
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
      return NextResponse.json({ error: "Bạn không có quyền tải bản nhạc PDF này." }, { status: 403 });
    }

    const pdfUrl = row.pdf_url?.trim();
    const assetConfig = { bunnyCdnBaseUrl: getBunnyStorageConfig()?.cdnBaseUrl };
    if (!pdfUrl || !isAllowedStoredAssetUrl(pdfUrl, assetConfig)) {
      return NextResponse.json({ error: "Bài hát này chưa có bản nhạc PDF đính kèm." }, { status: 404 });
    }

    const downloaded = await fetchStoredAsset(
      pdfUrl,
      assetConfig,
      { maxBytes: 30 * 1024 * 1024, allowedContentTypes: new Set(["application/pdf", "application/octet-stream"]) },
    );
    if (!downloaded || downloaded.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      return NextResponse.json(
        { error: "Không thể tải bản nhạc PDF lúc này. Vui lòng thử lại sau." },
        { status: 502 },
      );
    }

    const originalName = getFileNameFromUrl(pdfUrl, "");
    const asciiFallback = `${buildSafeStorageSlug(row.title, "sheet-nhac")}.pdf`;
    const displayName = originalName.toLowerCase().endsWith(".pdf") ? originalName : asciiFallback;

    return new NextResponse(new Uint8Array(downloaded.buffer), {
      status: 200,
      headers: buildAttachmentHeaders({
        contentType: "application/pdf",
        fileName: displayName,
        asciiFallback,
      }),
    });
  } catch (error) {
    unstable_rethrow(error);
    console.error("[api/download-song-pdf] Failed to download song PDF:", error);
    return NextResponse.json({ error: "Không thể tải bản nhạc PDF về máy." }, { status: 500 });
  }
}
