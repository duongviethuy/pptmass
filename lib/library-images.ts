export type ImageVisibility = "private" | "public";

const IMAGE_ID_PATH_RE = /^\/api\/images\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** Chuẩn hóa chế độ hiển thị ảnh (`private` | `public`), mặc định luôn là `private`. */
export function normalizeImageVisibility(raw: unknown): ImageVisibility {
  return raw === "public" ? "public" : "private";
}

/**
 * Làm sạch tên hiển thị của ảnh (giữ nguyên tiếng Việt có dấu, loại bỏ ký tự điều khiển
 * và đường dẫn nguy hiểm, giới hạn 120 ký tự).
 */
export function sanitizeImageDisplayName(rawName: string, fallback = "Hình ảnh"): string {
  const baseName = rawName.split(/[\\/]/).pop() ?? "";
  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

/** Tạo đường dẫn ổn định nội bộ cho một ảnh trong kho lưu trữ (`/api/images/<id>`). */
export function buildLibraryImageUrl(id: string): string {
  return `/api/images/${id}`;
}

/** Tạo đường dẫn ổn định nội bộ cho ảnh đại diện (`/api/images/avatar/<userId>`). */
export function buildAvatarProxyUrl(userId: string, version?: number | string): string {
  const base = `/api/images/avatar/${userId}`;
  return version !== undefined && String(version).trim() ? `${base}?v=${encodeURIComponent(String(version).trim())}` : base;
}

const LEGACY_R2_AVATAR_RE = /\/users\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/avatar\.[a-z0-9]+(?:\?v=([0-9]+))?$/i;

/**
 * Chuẩn hóa URL ảnh đại diện để luôn hiển thị ổn định trên mọi tên miền kể cả khi tắt Public Access trên R2:
 * - Nếu là URL R2 cũ (`.../users/<userId>/avatar.jpg?v=...`) -> tự đổi sang `/api/images/avatar/<userId>?v=...`.
 * - Các URL khác (Google OAuth, `/api/images/avatar/...`, rỗng) giữ nguyên.
 */
export function normalizeAvatarDisplayUrl(rawUrl?: string | null): string {
  const trimmed = rawUrl?.trim() ?? "";
  if (!trimmed) return "";
  if (trimmed.startsWith("/api/images/avatar/")) return trimmed;

  const match = LEGACY_R2_AVATAR_RE.exec(trimmed);
  if (match) {
    return buildAvatarProxyUrl(match[1], match[2]);
  }
  return trimmed;
}

/**
 * Trích xuất UUID ảnh từ đường dẫn `/api/images/<id>` (dạng tương đối hoặc đầy đủ kèm origin).
 * Trả về `null` nếu không phải URL ảnh nội bộ.
 */
export function extractLibraryImageIdFromUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const directPath = trimmed.split(/[?#]/, 1)[0] ?? "";
  const directMatch = IMAGE_ID_PATH_RE.exec(directPath);
  if (directMatch) return directMatch[1].toLowerCase();

  try {
    const parsed = new URL(trimmed);
    const match = IMAGE_ID_PATH_RE.exec(parsed.pathname);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}
