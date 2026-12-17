import { headers } from "next/headers";

import { getCurrentUser, getUserRole, type CurrentUser, type UserRole } from "@/lib/auth";
import { deleteFromR2Storage, extractR2ObjectPathFromUrl } from "@/lib/r2-storage";

function firstHeaderValue(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.split(",")[0]?.trim() ?? "";
}

function isLocalOrInternalHost(host: string): boolean {
  const lower = host.toLowerCase();
  return (
    lower.startsWith("localhost") ||
    lower.startsWith("127.0.0.1") ||
    lower.startsWith("0.0.0.0") ||
    lower.startsWith("[::1]")
  );
}

/**
 * Suy ra origin công khai chuẩn từ headers của request (tương thích Vercel, Nginx, Cloudflare Tunnel, Docker, VPS).
 * Không bao giờ rơi nhầm về `localhost` khi request đến qua Reverse Proxy có `x-forwarded-host` hoặc `host`.
 */
export function resolveOriginFromHeaders(input: {
  origin?: string | null;
  forwardedHost?: string | null;
  forwardedProto?: string | null;
  host?: string | null;
  siteUrl?: string | null;
  fallbackOrigin?: string | null;
}): string {
  const rawOrigin = firstHeaderValue(input.origin);
  if (rawOrigin && /^https?:\/\/[^/\s]+$/i.test(rawOrigin)) {
    return rawOrigin.replace(/\/+$/, "");
  }

  const forwardedHost = firstHeaderValue(input.forwardedHost);
  const directHost = firstHeaderValue(input.host);
  const chosenHost = forwardedHost || directHost;

  if (chosenHost) {
    const rawProto = firstHeaderValue(input.forwardedProto).toLowerCase();
    const proto =
      rawProto === "http" || rawProto === "https"
        ? rawProto
        : isLocalOrInternalHost(chosenHost)
          ? "http"
          : "https";
    return `${proto}://${chosenHost}`.replace(/\/+$/, "");
  }

  const configuredSiteUrl = firstHeaderValue(input.siteUrl);
  if (configuredSiteUrl && /^https?:\/\/[^/\s]+$/i.test(configuredSiteUrl)) {
    return configuredSiteUrl.replace(/\/+$/, "");
  }

  const fallback = firstHeaderValue(input.fallbackOrigin);
  if (fallback && /^https?:\/\/[^/\s]+$/i.test(fallback)) {
    return fallback.replace(/\/+$/, "");
  }

  return "http://localhost:3000";
}

/** Lấy origin hiện tại từ request headers (dùng làm `redirectTo` cho email xác thực / đặt lại mật khẩu). */
export async function getRequestOrigin(): Promise<string> {
  const headerList = await headers();
  return resolveOriginFromHeaders({
    origin: headerList.get("origin"),
    forwardedHost: headerList.get("x-forwarded-host"),
    forwardedProto: headerList.get("x-forwarded-proto"),
    host: headerList.get("host"),
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  });
}

/** Kiểm tra phiên đăng nhập và vai trò được phép (trả về `null` nếu chưa đăng nhập hoặc không đủ quyền). */
export async function requireAuthorizedUser(allowedRoles: readonly UserRole[]): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const role = await getUserRole(user.id);
  return allowedRoles.includes(role) ? user : null;
}

/** Xóa tệp PDF tờ nhạc thuộc thư mục `users/{userId}/songs/` trên Cloudflare R2 (bỏ qua nếu không thuộc R2 của hệ thống). */
export async function deleteSongPdfFromR2(pdfUrl?: string | null): Promise<boolean> {
  if (!pdfUrl) return false;
  const objectPath = extractR2ObjectPathFromUrl(pdfUrl);
  if (!objectPath || !/^users\/[^/]+\/songs\//.test(objectPath)) return false;
  return deleteFromR2Storage(objectPath).catch(() => false);
}
