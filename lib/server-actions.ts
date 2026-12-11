import { headers } from "next/headers";

import { getCurrentUser, getUserRole, type CurrentUser, type UserRole } from "@/lib/auth";
import { deleteFromBunnyStorage, extractBunnyObjectPathFromUrl } from "@/lib/bunny-storage";

/** Lấy origin hiện tại từ request headers (dùng làm `redirectTo` cho email xác thực / đặt lại mật khẩu). */
export async function getRequestOrigin(): Promise<string> {
  const headerList = await headers();
  const origin = headerList.get("origin");
  if (origin) return origin;
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "localhost:3000";
  const proto = headerList.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Kiểm tra phiên đăng nhập và vai trò được phép (trả về `null` nếu chưa đăng nhập hoặc không đủ quyền). */
export async function requireAuthorizedUser(allowedRoles: readonly UserRole[]): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const role = await getUserRole(user.id);
  return allowedRoles.includes(role) ? user : null;
}

/** Xóa tệp PDF tờ nhạc thuộc thư mục `songs/pdfs/` trên Bunny Storage (bỏ qua nếu không thuộc CDN của hệ thống). */
export async function deleteSongPdfFromBunny(pdfUrl?: string | null): Promise<boolean> {
  if (!pdfUrl) return false;
  const objectPath = extractBunnyObjectPathFromUrl(pdfUrl);
  if (!objectPath || !objectPath.startsWith("songs/pdfs/")) return false;
  return deleteFromBunnyStorage(objectPath).catch(() => false);
}
