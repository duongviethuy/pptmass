import { createHash, createHmac } from "node:crypto";

/** Kiểm tra nghiêm ngặt `objectPath` (KHÔNG âm thầm lọc bỏ `.`/`..`; tương thích cả `tsc` lẫn Node ESM test runner). */
function assertValidObjectPath(objectPath: string): { valid: true; normalized: string } | { valid: false; error: string } {
  if (typeof objectPath !== "string" || objectPath.length === 0) {
    return { valid: false, error: "Đường dẫn tệp bị rỗng." };
  }
  if (/[\u0000-\u001f\u007f]/.test(objectPath)) {
    return { valid: false, error: "Đường dẫn tệp chứa ký tự điều khiển không hợp lệ." };
  }
  if (objectPath.includes("\\")) {
    return { valid: false, error: "Đường dẫn tệp không được chứa dấu gạch chéo ngược." };
  }
  if (objectPath.startsWith("/")) {
    return { valid: false, error: "Đường dẫn tệp không được là đường dẫn tuyệt đối." };
  }
  let decoded = objectPath;
  try {
    decoded = decodeURIComponent(objectPath);
  } catch {
    return { valid: false, error: "Đường dẫn tệp có mã hóa URL không hợp lệ." };
  }
  if (decoded.includes("\\") || /[\u0000-\u001f\u007f]/.test(decoded)) {
    return { valid: false, error: "Đường dẫn tệp giải mã chứa ký tự không hợp lệ." };
  }
  const rawSegments = objectPath.split("/");
  const decodedSegments = decoded.split("/");
  if (rawSegments.some((s) => s === "" || s === "." || s === "..") || decodedSegments.some((s) => s === "" || s === "." || s === "..")) {
    return { valid: false, error: "Đường dẫn tệp chứa thành phần traversal hoặc rỗng không hợp lệ." };
  }
  return { valid: true, normalized: objectPath };
}

export type R2StorageConfig = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicBaseUrl: string;
  endpointHost: string;
};

export type R2UploadResult = {
  publicUrl: string;
  objectPath: string;
  sizeBytes: number;
};

export type R2StorageFileItem = {
  objectPath: string;
  publicUrl: string;
  fileName: string;
  sizeBytes: number;
  lastChanged: string;
  contentType: string;
};

export type R2ListDetailedResult = {
  complete: boolean;
  items: R2StorageFileItem[];
  pagesScanned: number;
  hasMore: boolean;
  error?: string;
};

export type R2DeleteDirectoryResult = {
  complete: boolean;
  deleted: string[];
  failed: Array<{ objectPath: string; error: string }>;
  error?: string;
};

const R2_DEFAULT_TIMEOUT_MS = 20_000;
const R2_UPLOAD_TIMEOUT_MS = 45_000;
const R2_DOWNLOAD_TIMEOUT_MS = 45_000;
const R2_DEFAULT_MAX_DOWNLOAD_BYTES = 30 * 1024 * 1024;
const R2_MAX_PAGINATION_PAGES = 500;

/**
 * Đọc cấu hình Cloudflare R2 từ biến môi trường server-side.
 * Chỉ bắt buộc 4 biến cốt lõi:
 * - R2_ACCOUNT_ID
 * - R2_ACCESS_KEY_ID
 * - R2_SECRET_ACCESS_KEY
 * - R2_BUCKET_NAME
 * Biến `R2_PUBLIC_BASE_URL` là tùy chọn (dùng tương thích URL cũ; các tệp mới đi qua cổng proxy + Presigned URL).
 */
export function getR2StorageConfig(env: NodeJS.ProcessEnv = process.env): R2StorageConfig | null {
  const accountId = env.R2_ACCOUNT_ID?.trim() ?? "";
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim() ?? "";
  const bucketName = env.R2_BUCKET_NAME?.trim() ?? "";
  const rawPublicBase = env.R2_PUBLIC_BASE_URL?.trim() ?? "";

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    return null;
  }

  const cleanAccountId = accountId
    .replace(/^https?:\/\//i, "")
    .replace(/\.r2\.cloudflarestorage\.com.*$/i, "")
    .replace(/^\/+|\/+$/g, "");
  const cleanBucket = bucketName.replace(/^\/+|\/+$/g, "");
  const endpointHost = `${cleanAccountId}.r2.cloudflarestorage.com`;
  const normalizedPublic = rawPublicBase
    ? (/^https?:\/\//i.test(rawPublicBase) ? rawPublicBase : `https://${rawPublicBase}`).replace(/\/+$/, "")
    : `https://${endpointHost}/${encodeRfc3986(cleanBucket)}`;

  return {
    accountId: cleanAccountId,
    accessKeyId,
    secretAccessKey,
    bucketName: cleanBucket,
    publicBaseUrl: normalizedPublic,
    endpointHost,
  };
}

export function isR2StorageConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getR2StorageConfig(env) !== null;
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
}

function assertAndSplitObjectPath(objectPath: string): string[] {
  const check = assertValidObjectPath(objectPath);
  if (!check.valid) {
    throw new Error(check.error);
  }
  return check.normalized.split("/");
}

function encodeObjectPath(objectPath: string): string {
  return assertAndSplitObjectPath(objectPath).map(encodeRfc3986).join("/");
}

function sha256Hex(data: Buffer | Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

/**
 * Ký HTTP request tới Cloudflare R2 S3-compatible API theo chuẩn AWS Signature V4 (region `auto`, service `s3`).
 */
export function buildR2SignedRequest(options: {
  config: R2StorageConfig;
  method: "GET" | "PUT" | "DELETE" | "HEAD";
  objectPath?: string;
  query?: Record<string, string>;
  body?: Uint8Array;
  contentType?: string;
  now?: Date;
}): { url: string; headers: Record<string, string> } {
  const { config, method, objectPath, query, body, contentType, now = new Date() } = options;
  const encodedBucket = encodeRfc3986(config.bucketName);
  const encodedKey = objectPath ? encodeObjectPath(objectPath) : "";
  const canonicalUri = encodedKey ? `/${encodedBucket}/${encodedKey}` : `/${encodedBucket}`;

  const sortedQueryEntries = Object.entries(query ?? {})
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  const canonicalQueryString = sortedQueryEntries
    .map(([key, value]) => `${encodeRfc3986(key)}=${encodeRfc3986(value)}`)
    .join("&");

  const payloadHash = sha256Hex(body ?? "");
  const { amzDate, dateStamp } = formatAmzDate(now);
  const region = "auto";
  const service = "s3";

  const canonicalHeaders =
    `host:${config.endpointHost}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers: Record<string, string> = {
    Host: config.endpointHost,
    "x-amz-date": amzDate,
    "x-amz-content-sha256": payloadHash,
    Authorization: authorization,
  };
  if (contentType) {
    headers["Content-Type"] = contentType;
  }

  const url = `https://${config.endpointHost}${canonicalUri}${canonicalQueryString ? `?${canonicalQueryString}` : ""}`;
  return { url, headers };
}

/**
 * Tạo Presigned GET URL (AWS Signature V4 Query String) có thời hạn ngắn cho một đối tượng trên Cloudflare R2.
 * Cho phép trình duyệt tải ảnh trực tiếp từ R2 sau khi server đã xác thực quyền truy cập mà không cần mở Public Access.
 */
export function buildR2PresignedGetUrl(options: {
  config: R2StorageConfig;
  objectPath: string;
  expiresInSeconds?: number;
  now?: Date;
}): string | null {
  const { config, objectPath, expiresInSeconds = 300, now = new Date() } = options;
  const check = assertValidObjectPath(objectPath);
  if (!check.valid) return null;
  const segments = check.normalized.split("/");

  const clampedExpires = Math.min(3600, Math.max(30, Math.round(expiresInSeconds)));
  const encodedBucket = encodeRfc3986(config.bucketName);
  const encodedKey = segments.map(encodeRfc3986).join("/");
  const canonicalUri = `/${encodedBucket}/${encodedKey}`;

  const { amzDate, dateStamp } = formatAmzDate(now);
  const region = "auto";
  const service = "s3";
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const signedHeaders = "host";

  const queryParams: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(clampedExpires),
    "X-Amz-SignedHeaders": signedHeaders,
  };

  const canonicalQueryString = Object.entries(queryParams)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${encodeRfc3986(key)}=${encodeRfc3986(value)}`)
    .join("&");

  const canonicalHeaders = `host:${config.endpointHost}\n`;
  const canonicalRequest = [
    "GET",
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  return `https://${config.endpointHost}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
}

/** Tạo Presigned GET URL dùng cấu hình R2 hiện tại trong biến môi trường. */
export function createR2PresignedGetUrl(
  objectPath: string,
  expiresInSeconds = 300,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const config = getR2StorageConfig(env);
  if (!config) return null;
  return buildR2PresignedGetUrl({ config, objectPath, expiresInSeconds });
}

function unescapeXml(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractXmlTag(xml: string, tag: string): string | null {
  const match = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? unescapeXml(match[1].trim()) : null;
}

function guessContentTypeFromPath(objectPath: string): string {
  const ext = objectPath.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "avif") return "image/avif";
  if (ext === "gif") return "image/gif";
  if (ext === "pdf") return "application/pdf";
  return "";
}

/** Tải một buffer nhị phân (PDF hoặc hình ảnh) lên Cloudflare R2 qua HTTP PUT (AWS SigV4). */
export async function uploadToR2Storage(options: {
  buffer: Buffer | Uint8Array;
  objectPath: string;
  contentType: string;
}): Promise<R2UploadResult> {
  const config = getR2StorageConfig();
  if (!config) {
    throw new Error(
      "Chưa cấu hình Cloudflare R2 (thiếu R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME hoặc R2_PUBLIC_BASE_URL trong .env.local).",
    );
  }

  const check = assertValidObjectPath(options.objectPath);
  if (!check.valid) {
    throw new Error(`Đường dẫn tệp trên Cloudflare R2 không hợp lệ: ${check.error}`);
  }
  const segments = check.normalized.split("/");

  const bytes = options.buffer instanceof Uint8Array ? options.buffer : new Uint8Array(options.buffer);
  const { url, headers } = buildR2SignedRequest({
    config,
    method: "PUT",
    objectPath: segments.join("/"),
    body: bytes,
    contentType: options.contentType || "application/octet-stream",
  });

  const response = await fetch(url, {
    method: "PUT",
    headers,
    body: new Uint8Array(bytes),
    signal: AbortSignal.timeout(R2_UPLOAD_TIMEOUT_MS),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    throw new Error(`Cloudflare R2 trả về lỗi HTTP ${response.status}${errBody ? `: ${errBody.slice(0, 200)}` : ""}`);
  }

  const encodedPath = segments.map(encodeRfc3986).join("/");
  return {
    publicUrl: `${config.publicBaseUrl}/${encodedPath}`,
    objectPath: segments.join("/"),
    sizeBytes: bytes.byteLength,
  };
}

/**
 * Tải nội dung nhị phân của một tệp trực tiếp từ Cloudflare R2 có timeout và giới hạn dung lượng (stream).
 * Trả về `null` nếu không tồn tại, lỗi hoặc vượt ngưỡng `maxBytes`.
 */
export async function downloadFromR2Storage(
  objectPath: string,
  options?: { maxBytes?: number },
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const config = getR2StorageConfig();
  if (!config) return null;

  const check = assertValidObjectPath(objectPath);
  if (!check.valid) return null;
  const segments = check.normalized.split("/");

  const maxBytes = Math.max(1024, Math.round(options?.maxBytes ?? R2_DEFAULT_MAX_DOWNLOAD_BYTES));

  const { url, headers } = buildR2SignedRequest({
    config,
    method: "GET",
    objectPath: segments.join("/"),
  });

  const response = await fetch(url, {
    method: "GET",
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(R2_DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok) return null;

  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      await response.body?.cancel().catch(() => undefined);
      return null;
    }
  }

  const contentType = response.headers.get("content-type") || "application/octet-stream";
  if (!response.body) {
    const buf = Buffer.from(await response.arrayBuffer());
    return buf.byteLength <= maxBytes ? { buffer: buf, contentType } : null;
  }

  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(Buffer.from(value));
    }
  } catch {
    return null;
  }

  return { buffer: Buffer.concat(chunks, total), contentType };
}

/** Xóa một tệp khỏi Cloudflare R2 (có timeout). */
export async function deleteFromR2Storage(objectPath: string): Promise<boolean> {
  const config = getR2StorageConfig();
  if (!config) return false;

  const check = assertValidObjectPath(objectPath);
  if (!check.valid) return false;
  const segments = check.normalized.split("/");

  const { url, headers } = buildR2SignedRequest({
    config,
    method: "DELETE",
    objectPath: segments.join("/"),
  });

  const response = await fetch(url, {
    method: "DELETE",
    headers,
    signal: AbortSignal.timeout(R2_DEFAULT_TIMEOUT_MS),
  });
  return response.ok || response.status === 404;
}

/**
 * Liệt kê đầy đủ tệp dưới một tiền tố thư mục trên Cloudflare R2 (S3 ListObjectsV2).
 * Theo dõi continuation token, phát hiện vòng lặp và BÁO RÕ `complete: false` nếu lỗi hoặc chưa quét hết
 * (KHÔNG âm thầm trả về `[]` khiến caller tưởng kho rỗng).
 */
export async function listR2FilesDetailed(
  rootDirPath: string,
  options?: { maxDepth?: number; maxPages?: number },
): Promise<R2ListDetailedResult> {
  const config = getR2StorageConfig();
  if (!config) {
    return {
      complete: false,
      items: [],
      pagesScanned: 0,
      hasMore: false,
      error: "Chưa cấu hình Cloudflare R2.",
    };
  }

  const trimmedRoot = rootDirPath.replace(/\/+$/, "");
  const rootCheck = assertValidObjectPath(trimmedRoot);
  if (!rootCheck.valid) {
    return {
      complete: false,
      items: [],
      pagesScanned: 0,
      hasMore: false,
      error: `Tiền tố thư mục R2 không hợp lệ: ${rootCheck.error}`,
    };
  }
  const rootSegments = rootCheck.normalized.split("/");
  const maxDepth = options?.maxDepth ?? Number.POSITIVE_INFINITY;
  const maxPages = Math.max(1, options?.maxPages ?? R2_MAX_PAGINATION_PAGES);
  const prefix = `${rootSegments.join("/")}/`;

  const items: R2StorageFileItem[] = [];
  const seenTokens = new Set<string>();
  let continuationToken: string | undefined;
  let pagesScanned = 0;
  let skippedByDepth = 0;

  for (let page = 0; page < maxPages; page += 1) {
    pagesScanned += 1;
    const query: Record<string, string> = {
      "list-type": "2",
      prefix,
      "max-keys": "1000",
    };
    if (continuationToken) {
      query["continuation-token"] = continuationToken;
    }

    const { url, headers } = buildR2SignedRequest({
      config,
      method: "GET",
      query,
    });

    let response: Response;
    try {
      response = await fetch(url, {
        method: "GET",
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(R2_DEFAULT_TIMEOUT_MS),
      });
    } catch (err) {
      return {
        complete: false,
        items,
        pagesScanned,
        hasMore: true,
        error: err instanceof Error ? err.message : "Lỗi kết nối Cloudflare R2 khi liệt kê tệp.",
      };
    }

    if (!response.ok) {
      return {
        complete: false,
        items,
        pagesScanned,
        hasMore: true,
        error: `Cloudflare R2 list trả về HTTP ${response.status}.`,
      };
    }

    const xml = await response.text();
    if (!xml.includes("<ListBucketResult")) {
      return {
        complete: false,
        items,
        pagesScanned,
        hasMore: true,
        error: "Phản hồi XML từ Cloudflare R2 không hợp lệ (thiếu ListBucketResult).",
      };
    }

    const contentBlocks = xml.match(/<Contents>[\s\S]*?<\/Contents>/g) ?? [];
    for (const block of contentBlocks) {
      const key = extractXmlTag(block, "Key");
      if (!key || key.endsWith("/")) continue;
      const keyCheck = assertValidObjectPath(key);
      if (!keyCheck.valid) continue;
      const keySegments = keyCheck.normalized.split("/");
      const relativeDepth = keySegments.length - rootSegments.length - 1;
      if (relativeDepth < 0) continue;
      if (relativeDepth > maxDepth) {
        skippedByDepth += 1;
        continue;
      }

      const sizeRaw = extractXmlTag(block, "Size");
      const sizeBytes = sizeRaw ? Number.parseInt(sizeRaw, 10) : 0;
      const lastChanged = extractXmlTag(block, "LastModified") ?? "";
      const fileName = keySegments[keySegments.length - 1] ?? key;
      const encodedChild = keySegments.map(encodeRfc3986).join("/");

      items.push({
        objectPath: keySegments.join("/"),
        publicUrl: `${config.publicBaseUrl}/${encodedChild}`,
        fileName,
        sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : 0,
        lastChanged,
        contentType: guessContentTypeFromPath(key),
      });
    }

    const isTruncatedRaw = extractXmlTag(xml, "IsTruncated");
    const isTruncated = isTruncatedRaw === "true";
    const nextToken = extractXmlTag(xml, "NextContinuationToken");

    if (isTruncated && (!nextToken || !nextToken.trim())) {
      return {
        complete: false,
        items,
        pagesScanned,
        hasMore: true,
        error: "Cloudflare R2 trả IsTruncated=true nhưng thiếu NextContinuationToken.",
      };
    }

    if (!isTruncated) {
      if (skippedByDepth > 0) {
        return {
          complete: false,
          items,
          pagesScanned,
          hasMore: false,
          error: `Đã bỏ qua ${skippedByDepth} tệp vượt giới hạn maxDepth=${maxDepth}.`,
        };
      }
      return {
        complete: true,
        items,
        pagesScanned,
        hasMore: false,
      };
    }

    if (seenTokens.has(nextToken!)) {
      return {
        complete: false,
        items,
        pagesScanned,
        hasMore: true,
        error: "Phát hiện vòng lặp continuation token từ Cloudflare R2.",
      };
    }
    seenTokens.add(nextToken!);
    continuationToken = nextToken!;
  }

  return {
    complete: false,
    items,
    pagesScanned,
    hasMore: true,
    error: `Đã đạt giới hạn ${maxPages} trang khi liệt kê R2 (kết quả chưa đầy đủ).`,
  };
}

/**
 * Wrapper tương thích cũ — chỉ dùng cho hiển thị UI không phá hủy.
 * Mọi tác vụ xóa hoặc đối soát bắt buộc dùng `listR2FilesDetailed()`.
 */
export async function listR2FilesRecursive(rootDirPath: string, maxDepth = 4): Promise<R2StorageFileItem[]> {
  const result = await listR2FilesDetailed(rootDirPath, { maxDepth });
  return result.items;
}

/**
 * Xóa toàn bộ tệp bên dưới một tiền tố thư mục trên Cloudflare R2 theo nguyên tắc FAIL-CLOSED:
 * KHÔNG xóa bất kỳ object nào nếu danh sách inventory chưa thu thập đầy đủ (`!listed.complete`).
 */
export async function deleteDirectoryFromR2StorageDetailed(dirPath: string): Promise<R2DeleteDirectoryResult> {
  const config = getR2StorageConfig();
  if (!config) {
    return { complete: false, deleted: [], failed: [], error: "Chưa cấu hình Cloudflare R2." };
  }

  const dirCheck = assertValidObjectPath(dirPath.replace(/\/+$/, ""));
  if (!dirCheck.valid) {
    return { complete: false, deleted: [], failed: [], error: `Đường dẫn thư mục không hợp lệ: ${dirCheck.error}` };
  }
  const segments = dirCheck.normalized.split("/");
  if (segments.length < 2) {
    return { complete: false, deleted: [], failed: [], error: "Đường dẫn thư mục quá ngắn (tối thiểu 2 cấp)." };
  }

  const listed = await listR2FilesDetailed(segments.join("/"), { maxDepth: Number.POSITIVE_INFINITY });
  if (!listed.complete) {
    return {
      complete: false,
      deleted: [],
      failed: [],
      error: listed.error ?? "Không thể thu thập đầy đủ danh sách tệp trước khi xóa.",
    };
  }

  if (listed.items.length === 0) {
    return { complete: true, deleted: [], failed: [] };
  }

  const deleted: string[] = [];
  const failed: Array<{ objectPath: string; error: string }> = [];
  const BATCH_SIZE = 10;
  for (let i = 0; i < listed.items.length; i += BATCH_SIZE) {
    const batch = listed.items.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (item) => {
        try {
          const ok = await deleteFromR2Storage(item.objectPath);
          return { objectPath: item.objectPath, ok };
        } catch (err) {
          return { objectPath: item.objectPath, ok: false, error: err instanceof Error ? err.message : "DELETE_FAILED" };
        }
      }),
    );
    for (const r of results) {
      if (r.ok) deleted.push(r.objectPath);
      else failed.push({ objectPath: r.objectPath, error: r.error ?? "DELETE_FAILED" });
    }
  }

  return {
    complete: failed.length === 0,
    deleted,
    failed,
  };
}

/**
 * Xóa toàn bộ tệp bên dưới một tiền tố thư mục trên Cloudflare R2.
 * Ràng buộc an toàn: chỉ chấp nhận đường dẫn có tối thiểu 2 cấp thư mục và fail-closed nếu list chưa đầy đủ.
 */
export async function deleteDirectoryFromR2Storage(dirPath: string): Promise<boolean> {
  const result = await deleteDirectoryFromR2StorageDetailed(dirPath);
  return result.complete;
}

/**
 * Trích xuất `objectPath` nội bộ trên R2 từ URL công khai (`R2_PUBLIC_BASE_URL`),
 * URL S3 endpoint (`https://<accountId>.r2.cloudflarestorage.com/<bucket>/...`),
 * hoặc URL cũ `https://pub-*.r2.dev/users/...`.
 */
export function extractR2ObjectPathFromUrl(publicUrl: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const config = getR2StorageConfig(env);
  const trimmed = publicUrl.trim();
  if (!trimmed) return null;

  const parseRelativePath = (rawPath: string): string | null => {
    const clean = rawPath.split(/[?#]/)[0] ?? "";
    const segments = clean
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
  };

  if (config) {
    const expectedPrefix = `${config.publicBaseUrl}/`;
    if (trimmed.startsWith(expectedPrefix)) {
      return parseRelativePath(trimmed.slice(expectedPrefix.length));
    }
    const s3Prefix = `https://${config.endpointHost}/${encodeRfc3986(config.bucketName)}/`;
    if (trimmed.startsWith(s3Prefix)) {
      return parseRelativePath(trimmed.slice(s3Prefix.length));
    }
  }

  // Hỗ trợ tách objectPath từ URL `pub-*.r2.dev` cũ ngay cả khi server deploy không còn cài `R2_PUBLIC_BASE_URL`
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" && /^pub-[a-z0-9]+\.r2\.dev$/i.test(parsed.hostname)) {
      return parseRelativePath(parsed.pathname.replace(/^\/+/, ""));
    }
  } catch {
    return null;
  }

  return null;
}

/** Kiểm tra một đường dẫn tệp đã tồn tại trên Cloudflare R2 hay chưa (HTTP HEAD). */
export async function r2FileExists(objectPath: string): Promise<boolean> {
  const config = getR2StorageConfig();
  if (!config) return false;

  const check = assertValidObjectPath(objectPath);
  if (!check.valid) return false;
  const segments = check.normalized.split("/");

  const { url, headers } = buildR2SignedRequest({
    config,
    method: "HEAD",
    objectPath: segments.join("/"),
  });

  const response = await fetch(url, {
    method: "HEAD",
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(R2_DEFAULT_TIMEOUT_MS),
  }).catch(() => null);
  return Boolean(response && response.ok);
}

/** Chuyển tên bài hát / tên tệp tiếng Việt sang slug ASCII an toàn cho URL trên Cloudflare R2. */
export function buildSafeStorageSlug(raw: string, fallback = "file"): string {
  const slug = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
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
