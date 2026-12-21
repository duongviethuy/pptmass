import { NextResponse, type NextRequest } from "next/server";

import { isObjectPathOwnedByUser } from "@/lib/account";
import { getCurrentUser } from "@/lib/auth";
import { analyzeSongSheetWithAi, isCloudflareAiConfigured } from "@/lib/cloudflare-ai";
import { getFileNameFromUrl } from "@/lib/format";
import { MAX_PDF_UPLOAD_BYTES, renderPdfPagesForAiVision } from "@/lib/pdf-processor";
import {
  downloadFromR2Storage,
  extractR2ObjectPathFromUrl,
  getR2StorageConfig,
} from "@/lib/r2-storage";
import { fetchStoredAsset } from "@/lib/safe-stored-asset";

export const maxDuration = 120;

/**
 * POST /api/analyze-song-pdf — nhận tệp PDF bản nhạc (mới chọn cục bộ hoặc URL PDF đã lưu trên R2),
 * render ảnh các trang đầu bằng MuPDF và gửi sang Cloudflare Workers AI Vision để trích xuất
 * tên bài hát, tác giả, phân loại và từng phần lời bài hát. Không lưu tệp lên kho lưu trữ.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập trước khi dùng AI phân tích bản nhạc." },
        { status: 401 },
      );
    }

    if (!isCloudflareAiConfigured()) {
      return NextResponse.json(
        {
          error:
            "Chưa cấu hình Cloudflare Workers AI (thiếu CLOUDFLARE_AI_API_TOKEN trong .env.local).",
        },
        { status: 503 },
      );
    }

    const formData = await request.formData();
    const fileEntry = formData.get("file");
    const pdfUrlEntry = formData.get("pdfUrl");

    let pdfBuffer: Buffer | null = null;
    let fileName = "ban-nhac.pdf";

    if (fileEntry instanceof File) {
      const lower = fileEntry.name.toLowerCase();
      if (
        fileEntry.type &&
        fileEntry.type !== "application/pdf" &&
        fileEntry.type !== "application/octet-stream" &&
        !lower.endsWith(".pdf")
      ) {
        return NextResponse.json({ error: "Chỉ hỗ trợ phân tích tệp PDF (.pdf)." }, { status: 400 });
      }
      if (fileEntry.size === 0) {
        return NextResponse.json({ error: "Tệp PDF rỗng, không có dữ liệu." }, { status: 400 });
      }
      if (fileEntry.size > MAX_PDF_UPLOAD_BYTES) {
        return NextResponse.json({ error: "Tệp PDF vượt quá dung lượng tối đa (30MB)." }, { status: 400 });
      }
      pdfBuffer = Buffer.from(await fileEntry.arrayBuffer());
      fileName = fileEntry.name;
    } else if (typeof pdfUrlEntry === "string" && pdfUrlEntry.trim()) {
      const trimmedPdfUrl = pdfUrlEntry.trim();
      const r2ObjectPath = extractR2ObjectPathFromUrl(trimmedPdfUrl);
      let downloaded: { buffer: Buffer; contentType: string } | null = null;
      if (r2ObjectPath && isObjectPathOwnedByUser(r2ObjectPath, user.id)) {
        downloaded = await downloadFromR2Storage(r2ObjectPath);
      }
      if (!downloaded) {
        downloaded = await fetchStoredAsset(
          trimmedPdfUrl,
          { r2PublicBaseUrl: getR2StorageConfig()?.publicBaseUrl },
          { maxBytes: MAX_PDF_UPLOAD_BYTES, allowedContentTypes: new Set(["application/pdf", "application/octet-stream"]) },
        );
      }
      if (!downloaded) {
        return NextResponse.json(
          { error: "Không thể tải bản nhạc PDF hiện tại để phân tích." },
          { status: 400 },
        );
      }
      pdfBuffer = downloaded.buffer;
      fileName = getFileNameFromUrl(trimmedPdfUrl, "ban-nhac.pdf");
    } else {
      return NextResponse.json({ error: "Chưa có bản nhạc PDF để phân tích." }, { status: 400 });
    }

    const rendered = await renderPdfPagesForAiVision(pdfBuffer, { maxPages: 3, ppi: 130, quality: 80 });
    const extracted = await analyzeSongSheetWithAi({
      pageImageDataUrls: rendered.dataUrls,
      extractedPageTexts: rendered.pageTexts,
      fileName,
    });

    return NextResponse.json({
      ...extracted,
      pageCount: rendered.pageCount,
      analyzedPages: rendered.analyzedPages,
    });
  } catch (error) {
    console.error("[api/analyze-song-pdf] Failed to analyze song PDF:", error);
    const message = error instanceof Error ? error.message : "Không thể phân tích bản nhạc lúc này.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
