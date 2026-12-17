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
