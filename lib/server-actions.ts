import { headers } from "next/headers";

import { getCurrentUser, getUserRole, type CurrentUser, type UserRole } from "@/lib/auth";
import { deleteFromR2Storage, extractR2ObjectPathFromUrl } from "@/lib/r2-storage";
import { markStorageObjectsDeletedInternal } from "@/lib/storage-quota";
import { getDefaultBucketForProvider } from "@/lib/storage/provider";
import { createClient } from "@/lib/supabase/server";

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

function normalizeSiteUrl(raw: string | null | undefined): string {
  const value = firstHeaderValue(raw).replace(/\/+$/, "");
  if (!value) return "";
  if (/^https?:\/\/[^/\s]+$/i.test(value)) return value;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(?::\d+)?$/i.test(value)) return `https://${value}`;
  return "";
}

/**
 * Suy ra origin công khai chuẩn từ headers của request (tương thích Vercel, Nginx, Cloudflare Tunnel, Docker, VPS).
 * - Tự chuẩn hóa `NEXT_PUBLIC_SITE_URL` nếu thiếu `https://` (ví dụ `pptmass.modern.io.vn`).
 * - Khi có `siteUrl` công khai thật mà header `origin`/`host` lại là `localhost` (thường gặp sau proxy nội bộ), ưu tiên `siteUrl`.
 */
export function resolveOriginFromHeaders(input: {
  origin?: string | null;
  forwardedHost?: string | null;
  forwardedProto?: string | null;
  host?: string | null;
  siteUrl?: string | null;
  fallbackOrigin?: string | null;
}): string {
  const configuredSiteUrl = normalizeSiteUrl(input.siteUrl);
  const configuredIsPublic = Boolean(
    configuredSiteUrl && !isLocalOrInternalHost(configuredSiteUrl.replace(/^https?:\/\//i, "")),
  );

  const rawOrigin = firstHeaderValue(input.origin);
  if (rawOrigin && /^https?:\/\/[^/\s]+$/i.test(rawOrigin)) {
    const cleaned = rawOrigin.replace(/\/+$/, "");
    if (!configuredIsPublic || !isLocalOrInternalHost(cleaned.replace(/^https?:\/\//i, ""))) {
      return cleaned;
    }
    return configuredSiteUrl;
  }

  const forwardedHost = firstHeaderValue(input.forwardedHost);
  const directHost = firstHeaderValue(input.host);
  const chosenHost = forwardedHost || directHost;

  if (chosenHost) {
    if (configuredIsPublic && isLocalOrInternalHost(chosenHost)) {
      return configuredSiteUrl;
    }
    const rawProto = firstHeaderValue(input.forwardedProto).toLowerCase();
    const proto =
      rawProto === "http" || rawProto === "https"
        ? rawProto
        : isLocalOrInternalHost(chosenHost)
          ? "http"
          : "https";
    return `${proto}://${chosenHost}`.replace(/\/+$/, "");
  }

  if (configuredSiteUrl) {
    return configuredSiteUrl;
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
  const vercelProdUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : undefined;
  return resolveOriginFromHeaders({
    origin: headerList.get("origin"),
    forwardedHost: headerList.get("x-forwarded-host"),
    forwardedProto: headerList.get("x-forwarded-proto"),
    host: headerList.get("host"),
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL || vercelProdUrl,
  });
}

/** Kiểm tra phiên đăng nhập và vai trò được phép (trả về `null` nếu chưa đăng nhập hoặc không đủ quyền). */
export async function requireAuthorizedUser(allowedRoles: readonly UserRole[]): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const role = await getUserRole(user.id);
  return allowedRoles.includes(role) ? user : null;
}

/**
 * Xóa tệp PDF tờ nhạc thuộc thư mục `users/{userId}/songs/` trên Cloudflare R2
 * (chỉ xóa khi KHÔNG còn bài hát nào khác tham chiếu cùng tệp và cập nhật đồng bộ sổ cái `storage_objects`).
 */
export async function deleteSongPdfFromR2(pdfUrl?: string | null): Promise<boolean> {
  if (!pdfUrl) return false;
  const objectPath = extractR2ObjectPathFromUrl(pdfUrl);
  if (!objectPath || !/^users\/[^/]+\/songs\//.test(objectPath)) return false;

  const supabase = await createClient();
  const { data: remainingRefs, error: refError } = await supabase
    .from("songs")
    .select("id")
    .like("pdf_url", `%${objectPath}%`)
    .limit(1);

  // Fail-closed: nếu truy vấn kiểm tra tham chiếu lỗi hoặc vẫn còn bài hát khác trỏ tới PDF này thì KHÔNG xóa vật lý
  if (refError || (Array.isArray(remainingRefs) && remainingRefs.length > 0)) {
    return false;
  }

  const deleted = await deleteFromR2Storage(objectPath).catch(() => false);
  if (deleted) {
    await markStorageObjectsDeletedInternal({
      ownerId: null,
      identities: [{ provider: "r2", bucket: getDefaultBucketForProvider("r2"), objectPath }],
    });
  }
  return deleted;
}
