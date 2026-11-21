import { NextResponse, type NextRequest } from "next/server";

import { isObjectPathOwnedByUser } from "@/lib/account";
import { downloadFromBunnyStorage } from "@/lib/bunny-storage";
import { createClient } from "@/lib/supabase/server";

/** Tải về máy một tệp thuộc sở hữu của chính người dùng đang đăng nhập với `Content-Disposition: attachment`. */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để tải tệp." }, { status: 401 });
    }

    const objectPath = request.nextUrl.searchParams.get("path")?.trim() ?? "";
    if (!isObjectPathOwnedByUser(objectPath, user.id)) {
      return NextResponse.json({ error: "Đường dẫn tệp không hợp lệ hoặc bạn không có quyền truy cập." }, { status: 403 });
    }

    const downloaded = await downloadFromBunnyStorage(objectPath);
    if (!downloaded) {
      return NextResponse.json({ error: "Không tìm thấy tệp trên hệ thống lưu trữ." }, { status: 404 });
    }

    const rawName = (objectPath.split("/").pop() || "file").replace(/[\r\n"]/g, "");
    const safeFileName = rawName.replace(/[^a-zA-Z0-9._-]/g, "_") || "file";

    return new NextResponse(new Uint8Array(downloaded.buffer), {
      status: 200,
      headers: {
        "Content-Type": downloaded.contentType,
        "Content-Disposition": `attachment; filename="${safeFileName}"; filename*=UTF-8''${encodeURIComponent(rawName)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[api/account/download-file] Failed to download user file:", error);
    return NextResponse.json({ error: "Không thể tải tệp về máy. Vui lòng thử lại." }, { status: 500 });
  }
}
