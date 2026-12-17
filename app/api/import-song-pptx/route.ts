import { NextResponse, type NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { parseSongFromPptxFile } from "@/lib/pptx-song-parser";

const MAX_PPTX_UPLOAD_BYTES = 40 * 1024 * 1024;

/**
 * POST /api/import-song-pptx — nhận tệp PowerPoint (.pptx) từ biểu mẫu bài hát, đọc lời trên từng trang
 * và trả về tiêu đề, tác giả, các phần lời gợi ý để người dùng soát rồi điền vào biểu mẫu.
 * Không lưu tệp lên kho lưu trữ.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập trước khi nhập bài hát từ tệp PowerPoint." },
        { status: 401 },
      );
    }

    const formData = await request.formData();
    const entry = formData.get("file");

    if (!(entry instanceof File)) {
      return NextResponse.json({ error: "Không tìm thấy tệp PowerPoint được gửi lên." }, { status: 400 });
    }

    if (!entry.name.toLowerCase().endsWith(".pptx")) {
      return NextResponse.json(
        { error: "Vui lòng xuất tệp từ Google Slides/PowerPoint ở định dạng .pptx. Định dạng .ppt cũ chưa được hỗ trợ." },
        { status: 400 },
      );
    }

    if (entry.size === 0) {
      return NextResponse.json({ error: "Tệp PowerPoint rỗng, không có dữ liệu." }, { status: 400 });
    }

    if (entry.size > MAX_PPTX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Tệp PowerPoint vượt quá dung lượng tối đa (40MB)." },
        { status: 400 },
      );
    }

    const data = await entry.arrayBuffer();
    const parsed = await parseSongFromPptxFile(data);
    return NextResponse.json(parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (
      message.startsWith("Không mở được") ||
      message.startsWith("Tệp không chứa") ||
      message.startsWith("Không tìm thấy") ||
      message.startsWith("Tệp PowerPoint có")
    ) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error("[api/import-song-pptx] Failed to parse PowerPoint file:", error);
    return NextResponse.json({ error: "Không thể đọc tệp PowerPoint. Vui lòng thử lại." }, { status: 500 });
  }
}