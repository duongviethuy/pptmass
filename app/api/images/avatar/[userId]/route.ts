import { unstable_rethrow } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";

import { isValidUuid } from "@/lib/format";
import { createR2PresignedGetUrl } from "@/lib/r2-storage";

export const maxDuration = 30;

const AVATAR_PRESIGNED_TTL_SECONDS = 300;

/**
 * Cổng phục vụ ảnh đại diện từ Cloudflare R2 qua Presigned URL ngắn hạn.
 * Giúp ảnh đại diện hiển thị ổn định trên mọi tên miền kể cả khi đã tắt Public Access trên bucket R2.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  try {
    const { userId } = await context.params;
    if (!isValidUuid(userId)) {
      return NextResponse.json({ error: "Mã tài khoản không hợp lệ." }, { status: 400 });
    }

    const signedUrl = createR2PresignedGetUrl(`users/${userId}/avatar.jpg`, AVATAR_PRESIGNED_TTL_SECONDS);
    if (!signedUrl) {
      return NextResponse.json({ error: "Chưa cấu hình kho lưu trữ Cloudflare R2." }, { status: 503 });
    }

    const response = NextResponse.redirect(signedUrl, 302);
    response.headers.set("Cache-Control", "public, max-age=240, stale-while-revalidate=60");
    return response;
  } catch (error) {
    unstable_rethrow(error);
    console.error("[api/images/avatar/[userId]] Failed to serve avatar:", error);
    return NextResponse.json({ error: "Không thể tải ảnh đại diện." }, { status: 500 });
  }
}
