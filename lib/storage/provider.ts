export type StorageProviderName = "r2" | "supabase";

export type StorageFileCategory =
  | "library-image"
  | "slide-image"
  | "section-image"
  | "song-pdf"
  | "avatar-image";

/** Định danh duy nhất 3 phần của một tài sản vật lý trên kho lưu trữ. */
export type StorageObjectIdentity = {
  provider: StorageProviderName;
  bucket: string;
  objectPath: string;
};

export type StorageObjectStat = {
  exists: boolean;
  sizeBytes?: number;
  contentType?: string;
  etag?: string;
  lastModified?: string;
};

export type StorageListItem = {
  provider: StorageProviderName;
  bucket: string;
  objectPath: string;
  sizeBytes: number;
  contentType: string;
  lastChanged: string;
};

export type StorageListResult = {
  complete: boolean;
  items: StorageListItem[];
  pagesScanned: number;
  hasMore: boolean;
  error?: string;
};

export type StorageDeleteBatchResult = {
  deleted: string[];
  failed: Array<{ objectPath: string; error: string }>;
};

export type StorageDownloadResult = {
  buffer: Buffer;
  contentType: string;
  sizeBytes: number;
};

export type StorageObjectKey = `${StorageProviderName}::${string}::${string}`;

/** Tạo khóa chuẩn duy nhất `provider::bucket::objectPath` cho Map/Set đối soát. */
export function buildStorageObjectKey(identity: StorageObjectIdentity): StorageObjectKey {
  return `${identity.provider}::${identity.bucket}::${identity.objectPath}`;
}

/**
 * Kiểm tra nghiêm ngặt `objectPath` (KHÔNG âm thầm sanitize path nguy hiểm thành path khác).
 * Từ chối: rỗng, path tuyệt đối, backslash, `..`, encoded traversal `%2e%2e`, ký tự điều khiển/null.
 * Giữ nguyên tên file hợp lệ chứa tiếng Việt, dấu cách hoặc Unicode.
 */
export function assertValidObjectPath(objectPath: string): { valid: true; normalized: string } | { valid: false; error: string } {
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

/** Kiểm tra đường dẫn thuộc đúng namespace `users/{ownerId}/...`. */
export function isStrictOwnerObjectPath(objectPath: string, ownerId: string): boolean {
  const check = assertValidObjectPath(objectPath);
  if (!check.valid) return false;
  if (!ownerId || ownerId.includes("/") || ownerId.includes("..")) return false;
  return check.normalized.startsWith(`users/${ownerId}/`);
}

/** Đọc bucket mặc định theo provider. */
export function getDefaultBucketForProvider(provider: StorageProviderName, env: NodeJS.ProcessEnv = process.env): string {
  if (provider === "supabase") {
    return env.SUPABASE_STORAGE_BUCKET?.trim() || "mass-images";
  }
  return env.R2_BUCKET_NAME?.trim() || "r2";
}

/** Hợp đồng chung cho mọi adapter kho lưu trữ (Cloudflare R2 / Supabase Storage). */
export interface StorageProviderAdapter {
  readonly name: StorageProviderName;
  isConfigured(): boolean;
  upload(input: { bucket: string; objectPath: string; buffer: Buffer | Uint8Array; contentType: string }): Promise<{ sizeBytes: number; publicUrl?: string }>;
  stat(input: { bucket: string; objectPath: string }): Promise<StorageObjectStat>;
  download(input: { bucket: string; objectPath: string; maxBytes: number }): Promise<StorageDownloadResult | null>;
  delete(input: { bucket: string; objectPath: string }): Promise<{ ok: boolean; error?: string }>;
  list(input: { bucket: string; prefix: string; maxDepth?: number }): Promise<StorageListResult>;
  createSignedUrl(input: { bucket: string; objectPath: string; expiresInSeconds: number }): Promise<string | null>;
}
