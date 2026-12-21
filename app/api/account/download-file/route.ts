import { unstable_rethrow } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";

import { isObjectPathOwnedByUser } from "@/lib/account";
import { downloadFromR2Storage } from "@/lib/r2-storage";
import { lookupStorageObjectIdentity } from "@/lib/storage-quota";
import { assertValidObjectPath } from "@/lib/storage/provider";
import { buildAttachmentHeaders } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

const MAX_ACCOUNT_DOWNLOAD_BYTES = 30 * 1024 * 1024;

/** Tải về máy một tệp thuộc sở hữu của chính người dùng đang đăng nhập (tự nhận diện đúng provider R2 hoặc Supabase). */
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để tải tệp." }, { status: 401 });
    }

    const rawPath = request.nextUrl.searchParams.get("path")?.trim() ?? "";
    const pathCheck = assertValidObjectPath(rawPath);
    if (!pathCheck.valid || !isObjectPathOwnedByUser(pathCheck.normalized, user.id)) {
      return NextResponse.json({ error: "Đường dẫn tệp không hợp lệ hoặc bạn không có quyền truy cập." }, { status: 403 });
    }
    const objectPath = pathCheck.normalized;

    const identity = await lookupStorageObjectIdentity(supabase, user.id, objectPath);
    const rawName = objectPath.split("/").pop() || "file";

    let buffer: Buffer | null = null;
    let contentType = "application/octet-stream";

    if (identity?.provider === "supabase") {
      const dl = await supabase.storage.from(identity.bucket).download(objectPath);
      if (!dl.error && dl.data) {
        if (dl.data.size > MAX_ACCOUNT_DOWNLOAD_BYTES) {
          return NextResponse.json({ error: "Tệp vượt quá giới hạn tải xuống cho phép (30MB)." }, { status: 413 });
        }
        buffer = Buffer.from(await dl.data.arrayBuffer());
        contentType = dl.data.type || contentType;
      }
    } else {
      const downloaded = await downloadFromR2Storage(objectPath, { maxBytes: MAX_ACCOUNT_DOWNLOAD_BYTES });
      if (downloaded) {
        buffer = downloaded.buffer;
        contentType = downloaded.contentType;
      }
    }

    if (!buffer) {
      return NextResponse.json({ error: "Không tìm thấy tệp trên hệ thống lưu trữ." }, { status: 404 });
    }

    const headers = buildAttachmentHeaders({
      contentType,
      fileName: rawName,
    });
    headers["Cache-Control"] = "private, no-store";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers,
    });
  } catch (error) {
    unstable_rethrow(error);
    console.error("[api/account/download-file] Failed to download user file:", error);
    return NextResponse.json({ error: "Không thể tải tệp về máy. Vui lòng thử lại." }, { status: 500 });
  }
}
