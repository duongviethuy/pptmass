type StoredAssetConfig = {
  r2PublicBaseUrl?: string;
  supabaseUrl?: string;
};

const ASSET_FETCH_TIMEOUT_MS = 10_000;

function usesAllowedTransport(candidate: URL): boolean {
  return (
    candidate.protocol === "https:" ||
    (process.env.NODE_ENV !== "production" &&
      (candidate.hostname === "localhost" || candidate.hostname === "127.0.0.1"))
  );
}

/**
 * Chỉ cho phép URL thuộc Cloudflare R2 đã cấu hình hoặc bucket ảnh công khai của Supabase.
 * Chặn URL tùy ý và redirect để các luồng server không trở thành proxy SSRF.
 */
export function isAllowedStoredAssetUrl(rawUrl: string, config: StoredAssetConfig): boolean {
  let candidate: URL;
  try {
    candidate = new URL(rawUrl);
  } catch {
    return false;
  }

  if (candidate.username || candidate.password || candidate.hash) return false;
  try {
    const decodedSegments = candidate.pathname.split("/").map((segment) => decodeURIComponent(segment));
    if (decodedSegments.some((segment) => segment === "." || segment === ".." || /[\\/]/.test(segment))) {
      return false;
    }
  } catch {
    return false;
  }

  const isWithinBase = (rawBase: string | undefined) => {
    if (!rawBase) return false;
    try {
      const base = new URL(rawBase);
      const basePath = base.pathname.replace(/\/+$/, "");
      const candidatePath = candidate.pathname;
      return (
        candidate.origin === base.origin &&
        usesAllowedTransport(candidate) &&
        (candidatePath === basePath || candidatePath.startsWith(`${basePath}/`)) &&
        !candidate.search &&
        !candidate.hash
      );
    } catch {
      return false;
    }
  };

  if (isWithinBase(config.r2PublicBaseUrl)) return true;

  if (!config.supabaseUrl) return false;
  try {
    const supabase = new URL(config.supabaseUrl);
    return (
      candidate.origin === supabase.origin &&
      usesAllowedTransport(candidate) &&
      candidate.pathname.startsWith("/storage/v1/object/public/mass-images/") &&
      !candidate.search &&
      !candidate.hash
    );
  } catch {
    return false;
  }
}

/** Tải một tài nguyên lưu trữ đã allowlist, không theo redirect và không đọc quá giới hạn byte/thời gian. */
export async function fetchStoredAsset(
  rawUrl: string,
  config: StoredAssetConfig,
  options: { maxBytes: number; allowedContentTypes: ReadonlySet<string> },
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!isAllowedStoredAssetUrl(rawUrl, config)) return null;

  let response: Response;
  try {
    response = await fetch(rawUrl, {
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(ASSET_FETCH_TIMEOUT_MS),
    });
  } catch {
    return null;
  }

  if (!response.ok || response.status >= 300) return null;

  const contentType = response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  if (!options.allowedContentTypes.has(contentType)) return null;

  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > options.maxBytes) return null;
  if (!response.body) return null;

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > options.maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    await reader.cancel().catch(() => undefined);
    return null;
  }

  return { buffer: Buffer.concat(chunks, totalBytes), contentType };
}
