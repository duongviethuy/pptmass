import { NextResponse, type NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { generateMassPptxBuffer } from "@/lib/export-pptx";
import { hydrateExportPptxPayload, type ExportPptxRequestPayload } from "@/lib/payload-normalizer";
import { buildAttachmentHeaders } from "@/lib/supabase/errors";

export const maxDuration = 60;

const MAX_SECTIONS = 120;
const MAX_REQUEST_BYTES = 50 * 1024 * 1024;
const ALLOWED_SECTION_KINDS = new Set(["image", "text", "song", "prayer"]);

/** Đọc body JSON có giới hạn byte kể cả khi request không khai báo Content-Length. */
async function readJsonBody(request: Request): Promise<Partial<ExportPptxRequestPayload>> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
    throw new Error("REQUEST_TOO_LARGE");
  }
  if (!request.body) throw new Error("EMPTY_REQUEST_BODY");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_REQUEST_BYTES) {
      await reader.cancel();
      throw new Error("REQUEST_TOO_LARGE");
    }
    chunks.push(value);
  }

  const body = Buffer.concat(chunks, totalBytes).toString("utf8");
  return JSON.parse(body) as Partial<ExportPptxRequestPayload>;
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để xuất tệp PowerPoint." }, { status: 401 });
    }

    let payload: Partial<ExportPptxRequestPayload>;
    try {
      payload = await readJsonBody(request);
    } catch {
      return NextResponse.json(
        { error: "Dữ liệu gửi lên quá lớn hoặc không hợp lệ. Vui lòng thử lưu bài trước khi xuất PowerPoint." },
        { status: 400 },
      );
    }

    if (
      !payload.mass ||
      !Array.isArray(payload.mass.sections) ||
      payload.mass.sections.length === 0 ||
      payload.mass.sections.length > MAX_SECTIONS ||
      payload.mass.sections.some((sec) => !sec || !ALLOWED_SECTION_KINDS.has(sec.kind))
    ) {
      return NextResponse.json({ error: "Dữ liệu bài trình chiếu không hợp lệ." }, { status: 400 });
    }

    const { mass, songs } = hydrateExportPptxPayload({
      mass: payload.mass,
      songs: payload.songs,
      assets: payload.assets,
    });
    const { buffer, fileName } = await generateMassPptxBuffer(mass, songs);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: buildAttachmentHeaders({
        contentType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        fileName,
      }),
    });
  } catch (error) {
    console.error("[api/export-pptx] Failed to export PowerPoint:", error);
    return NextResponse.json({ error: "Không thể tạo tệp PowerPoint. Vui lòng thử lại." }, { status: 500 });
  }
}
