/** Các hàm định dạng ngày giờ, dung lượng tệp, tên tệp URL, slug tiếng Việt và tải blob dùng chung. */

export const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value?: string | null): value is string {
  return Boolean(value && UUID_RE.test(value.trim()));
}

/** Định dạng ISO timestamp sang `HH:mm · dd/MM/yyyy` theo múi giờ Việt Nam. */
export function formatDateTimeVi(iso?: string | null): string {
  if (!iso) return "Vừa xong";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const parts = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Ho_Chi_Minh",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("hour")}:${get("minute")} · ${get("day")}/${get("month")}/${get("year")}`;
}

/** Chuyển chuỗi ngày `YYYY-MM-DD` sang định dạng `dd/MM/yyyy`. */
export function formatIsoDateVi(isoDate?: string | null, fallback = ""): string {
  if (!isoDate) return fallback;
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

/** Định dạng dung lượng byte sang chuỗi đọc thân thiện (B / KB / MB / GB). */
export function formatFileSize(
  bytes: number,
  options?: { emptyWhenZero?: boolean; roundKb?: boolean },
): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return options?.emptyWhenZero ? "" : "0 B";
  }
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    if (options?.roundKb) return `${Math.round(kb)} KB`;
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  const mb = kb / 1024;
  if (mb < 1024) {
    return `${mb < 10 ? mb.toFixed(2) : mb.toFixed(1)} MB`;
  }
  return `${(mb / 1024).toFixed(2)} GB`;
}

/** Trích xuất tên tệp đã giải mã từ một URL (có giá trị dự phòng khi URL không hợp lệ). */
export function getFileNameFromUrl(url: string, fallback = "sheet-nhac.pdf"): string {
  try {
    const pathname = new URL(url).pathname;
    const raw = pathname.split("/").pop()?.trim() ?? "";
    return raw ? decodeURIComponent(raw) : fallback;
  } catch {
    return fallback;
  }
}

/** Chuyển chuỗi tiếng Việt sang slug ASCII an toàn cho đường dẫn lưu trữ & tên tệp tải về. */
export function slugifyVi(input: string, fallback = "file", maxLength = 64): string {
  const normalized = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength);
  return normalized || fallback;
}

/** Đọc tên tệp từ header `Content-Disposition` (ưu tiên `filename*` UTF-8 rồi tới `filename`). */
export function extractFilenameFromDisposition(disposition: string, fallback: string): string {
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }
  const basicMatch = /filename="([^"]+)"/i.exec(disposition);
  return basicMatch?.[1] ?? fallback;
}

/** Kích hoạt tải tệp Blob về máy trên trình duyệt và tự động giải phóng Object URL. */
export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = blobUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
