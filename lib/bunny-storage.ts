import { createHash } from "node:crypto";

const REGION_HOSTS: Record<string, string> = {
  "": "storage.bunnycdn.com",
  de: "storage.bunnycdn.com",
  falkenstein: "storage.bunnycdn.com",
  sg: "sg.storage.bunnycdn.com",
  singapore: "sg.storage.bunnycdn.com",
  syd: "syd.storage.bunnycdn.com",
  ny: "ny.storage.bunnycdn.com",
  la: "la.storage.bunnycdn.com",
  uk: "uk.storage.bunnycdn.com",
  se: "se.storage.bunnycdn.com",
  br: "br.storage.bunnycdn.com",
  jh: "jh.storage.bunnycdn.com",
};

export type BunnyStorageConfig = {
  storageZone: string;
  accessKey: string;
  regionHost: string;
  cdnBaseUrl: string;
};

export type BunnyUploadResult = {
  publicUrl: string;
  objectPath: string;
  sizeBytes: number;
};

export type BunnyStorageFileItem = {
  objectPath: string;
  publicUrl: string;
  fileName: string;
  sizeBytes: number;
  lastChanged: string;
  contentType: string;
};

/**
 * Đọc cấu hình Bunny Storage từ biến môi trường server-side.
 * Trả về `null` nếu chưa cấu hình đủ 3 biến bắt buộc:
 * - BUNNY_STORAGE_ZONE
 * - BUNNY_STORAGE_ACCESS_KEY
 * - BUNNY_CDN_BASE_URL
 * (Tùy chọn: BUNNY_STORAGE_REGION, khuyến nghị `sg` cho Việt Nam)
 */
export function getBunnyStorageConfig(): BunnyStorageConfig | null {
  const storageZone = process.env.BUNNY_STORAGE_ZONE?.trim() ?? "";
  const accessKey = process.env.BUNNY_STORAGE_ACCESS_KEY?.trim() ?? "";
  const rawCdnBase = process.env.BUNNY_CDN_BASE_URL?.trim() ?? "";
  const rawRegion = (process.env.BUNNY_STORAGE_REGION?.trim() ?? "").toLowerCase();

  if (!storageZone || !accessKey || !rawCdnBase) {
    return null;
  }

  const regionHost = REGION_HOSTS[rawRegion] ?? `${rawRegion}.storage.bunnycdn.com`;
  const normalizedCdn = /^https?:\/\//i.test(rawCdnBase) ? rawCdnBase : `https://${rawCdnBase}`;

  return {
    storageZone: storageZone.replace(/^\/+|\/+$/g, ""),
    accessKey,
    regionHost,
    cdnBaseUrl: normalizedCdn.replace(/\/+$/, ""),
  };
}

export function isBunnyStorageConfigured(): boolean {
  return getBunnyStorageConfig() !== null;
}

function sanitizeObjectPath(objectPath: string): string {
  return objectPath
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && segment !== "." && segment !== "..")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/**
 * Tải một buffer nhị phân (PDF hoặc Hình ảnh) lên Bunny Edge Storage qua HTTP PUT.
 * Tự động đính kèm SHA-256 `Checksum` để Bunny kiểm chứng toàn vẹn dữ liệu trên đường truyền.
 */
export async function uploadToBunnyStorage(options: {
  buffer: Buffer | Uint8Array;
  objectPath: string;
  contentType: string;
}): Promise<BunnyUploadResult> {
  const config = getBunnyStorageConfig();
  if (!config) {
    throw new Error(
      "Chưa cấu hình Bunny Storage (thiếu BUNNY_STORAGE_ZONE, BUNNY_STORAGE_ACCESS_KEY hoặc BUNNY_CDN_BASE_URL trong .env.local).",
    );
  }

  const encodedPath = sanitizeObjectPath(options.objectPath);
  if (!encodedPath) {
    throw new Error("Đường dẫn tệp trên Bunny Storage không hợp lệ.");
  }

  const bytes = options.buffer instanceof Uint8Array ? options.buffer : new Uint8Array(options.buffer);
  const sha256Hex = createHash("sha256").update(bytes).digest("hex").toUpperCase();
  const endpoint = `https://${config.regionHost}/${encodeURIComponent(config.storageZone)}/${encodedPath}`;

  const response = await fetch(endpoint, {
    method: "PUT",
    headers: {
      AccessKey: config.accessKey,
      "Content-Type": options.contentType || "application/octet-stream",
      Checksum: sha256Hex,
    },
    body: new Uint8Array(bytes),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    throw new Error(`Bunny Storage trả về lỗi HTTP ${response.status}${errBody ? `: ${errBody.slice(0, 200)}` : ""}`);
  }

  const cleanDisplayPath = options.objectPath
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean)
    .join("/");

  return {
    publicUrl: `${config.cdnBaseUrl}/${encodedPath}`,
    objectPath: cleanDisplayPath,
    sizeBytes: bytes.byteLength,
  };
}

/** Tải nội dung nhị phân của một tệp trực tiếp từ Bunny Storage (dùng khi nhân đôi ảnh cho slide mới). */
export async function downloadFromBunnyStorage(
  objectPath: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const config = getBunnyStorageConfig();
  if (!config) return null;

  const encodedPath = sanitizeObjectPath(objectPath);
  if (!encodedPath) return null;

  const endpoint = `https://${config.regionHost}/${encodeURIComponent(config.storageZone)}/${encodedPath}`;
  const response = await fetch(endpoint, {
    method: "GET",
    headers: { AccessKey: config.accessKey },
  });

  if (!response.ok) return null;
  const contentType = response.headers.get("content-type") || "application/octet-stream";
  const buffer = Buffer.from(await response.arrayBuffer());
  return { buffer, contentType };
}

/** Xóa tệp khỏi Bunny Storage (hữu ích khi rollback lỗi lưu hoặc khi người dùng xóa bài hát). */
export async function deleteFromBunnyStorage(objectPath: string): Promise<boolean> {
  const config = getBunnyStorageConfig();
  if (!config) return false;

  const encodedPath = sanitizeObjectPath(objectPath);
  if (!encodedPath) return false;

  const endpoint = `https://${config.regionHost}/${encodeURIComponent(config.storageZone)}/${encodedPath}`;
  const response = await fetch(endpoint, {
    method: "DELETE",
    headers: { AccessKey: config.accessKey },
  });

  return response.ok || response.status === 404;
}

/**
 * Xóa đệ quy toàn bộ một thư mục (và mọi tệp bên trong) trên Bunny Storage bằng HTTP DELETE có dấu `/` ở cuối.
 * Ràng buộc an toàn: chỉ chấp nhận đường dẫn có tối thiểu 2 cấp thư mục (VD: `mass-images/{userId}/{slideId}`)
 * để tránh bao giờ xóa nhầm thư mục gốc.
 */
export async function deleteDirectoryFromBunnyStorage(dirPath: string): Promise<boolean> {
  const config = getBunnyStorageConfig();
  if (!config) return false;

  const encodedPath = sanitizeObjectPath(dirPath);
  const segments = encodedPath.split("/").filter(Boolean);
  if (segments.length < 2) return false;

  const endpoint = `https://${config.regionHost}/${encodeURIComponent(config.storageZone)}/${encodedPath}/`;
  const response = await fetch(endpoint, {
    method: "DELETE",
    headers: { AccessKey: config.accessKey },
  });

  return response.ok || response.status === 404;
}

type BunnyRawDirectoryEntry = {
  ObjectName?: string;
  Length?: number;
  LastChanged?: string;
  IsDirectory?: boolean;
  ContentType?: string;
};

/**
 * Liệt kê đệ quy toàn bộ các tệp bên trong một thư mục trên Bunny Storage
 * (VD: `mass-images/{userId}` hoặc `songs/pdfs/{userId}`). Trả về `[]` nếu thư mục chưa tồn tại.
 */
export async function listBunnyFilesRecursive(rootDirPath: string, maxDepth = 4): Promise<BunnyStorageFileItem[]> {
  const config = getBunnyStorageConfig();
  if (!config) return [];

  const cleanRoot = rootDirPath
    .split("/")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== "." && s !== "..")
    .join("/");
  if (!cleanRoot) return [];

  const results: BunnyStorageFileItem[] = [];

  async function walk(currentDir: string, depth: number) {
    if (depth > maxDepth || !config) return;
    const encodedDir = sanitizeObjectPath(currentDir);
    if (!encodedDir) return;

    const endpoint = `https://${config.regionHost}/${encodeURIComponent(config.storageZone)}/${encodedDir}/`;
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        AccessKey: config.accessKey,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (response.status === 404 || !response.ok) return;

    const entries = (await response.json().catch(() => [])) as BunnyRawDirectoryEntry[];
    if (!Array.isArray(entries)) return;

    const subDirs: string[] = [];
    for (const entry of entries) {
      const name = typeof entry.ObjectName === "string" ? entry.ObjectName.trim() : "";
      if (!name || name === "." || name === "..") continue;
      const childPath = `${currentDir}/${name}`;

      if (entry.IsDirectory) {
        subDirs.push(childPath);
        continue;
      }

      const encodedChild = sanitizeObjectPath(childPath);
      results.push({
        objectPath: childPath,
        publicUrl: `${config.cdnBaseUrl}/${encodedChild}`,
        fileName: name,
        sizeBytes: typeof entry.Length === "number" && Number.isFinite(entry.Length) ? entry.Length : 0,
        lastChanged: typeof entry.LastChanged === "string" ? entry.LastChanged : "",
        contentType: typeof entry.ContentType === "string" ? entry.ContentType : "",
      });
    }

    if (subDirs.length > 0) {
      await Promise.all(subDirs.map((sub) => walk(sub, depth + 1)));
    }
  }

  await walk(cleanRoot, 0);
  return results;
}

/** Trích xuất `objectPath` nội bộ trên Bunny Storage từ URL CDN công khai (chỉ chấp nhận đúng domain `BUNNY_CDN_BASE_URL`). */
export function extractBunnyObjectPathFromUrl(publicUrl: string): string | null {
  const config = getBunnyStorageConfig();
  if (!config) return null;

  const trimmed = publicUrl.trim();
  const expectedPrefix = `${config.cdnBaseUrl}/`;
  if (!trimmed.startsWith(expectedPrefix)) return null;

  const rawPath = trimmed.slice(expectedPrefix.length).split(/[?#]/)[0] ?? "";
  const segments = rawPath
    .split("/")
    .map((segment) => {
      try {
        return decodeURIComponent(segment).trim();
      } catch {
        return segment.trim();
      }
    })
    .filter((segment) => segment.length > 0 && segment !== "." && segment !== "..");

  return segments.length > 0 ? segments.join("/") : null;
}

/** Chuyển tên bài hát / tên tệp tiếng Việt sang slug ASCII an toàn cho URL trên Bunny CDN. */
export function buildSafeStorageSlug(raw: string, fallback = "file"): string {
  const slug = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

  return slug || fallback;
}

/**
 * Tạo tên tệp hình ảnh chuẩn hóa theo định dạng `ddmmyyyy-{id}.{ext}` (theo múi giờ Việt Nam),
 * VD: `21112026-7f3a9c12.jpg`.
 */
export function buildDatedImageFileName(ext = "jpg", date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);
  const dd = parts.find((p) => p.type === "day")?.value ?? "01";
  const mm = parts.find((p) => p.type === "month")?.value ?? "01";
  const yyyy = parts.find((p) => p.type === "year")?.value ?? "2026";
  const cleanExt = ext.replace(/^\.+/, "").toLowerCase() || "jpg";
  const shortId = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
  return `${dd}${mm}${yyyy}-${shortId}.${cleanExt}`;
}

/**
 * Giữ nguyên tên tệp PDF gốc người dùng tải lên, chỉ loại bỏ ký tự đường dẫn nguy hiểm (`/\?*#<>:|"`),
 * bảo đảm luôn kết thúc bằng `.pdf`.
 */
export function sanitizePreservedPdfFileName(rawFileName: string, fallbackBase = "sheet-nhac"): string {
  const withoutPath = rawFileName.split(/[\\/]/).pop() ?? "";
  const cleaned = withoutPath
    .replace(/[\u0000-\u001f<>:"/\\|?*#%]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const baseWithoutExt = cleaned.replace(/\.pdf$/i, "").trim().slice(0, 120);
  return `${baseWithoutExt || fallbackBase}.pdf`;
}

/** Kiểm tra một đường dẫn tệp đã tồn tại trên Bunny Storage hay chưa (tránh ghi đè tệp trùng tên). */
export async function bunnyFileExists(objectPath: string): Promise<boolean> {
  const config = getBunnyStorageConfig();
  if (!config) return false;
  const encodedPath = sanitizeObjectPath(objectPath);
  if (!encodedPath) return false;

  const endpoint = `https://${config.regionHost}/${encodeURIComponent(config.storageZone)}/${encodedPath}`;
  const response = await fetch(endpoint, {
    method: "HEAD",
    headers: { AccessKey: config.accessKey },
    cache: "no-store",
  }).catch(() => null);

  return Boolean(response && response.ok);
}
