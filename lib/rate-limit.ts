/**
 * Bộ giới hạn tần suất (Sliding-Window Rate Limiter) gọn nhẹ trong bộ nhớ tiến trình Node.js.
 * Bảo vệ các endpoint nhạy cảm (xác thực lại mật khẩu Admin, tải tệp lên, thao tác hàng loạt)
 * khỏi brute-force và spam request. Tự động dọn các khóa đã hết hạn để không rò rỉ bộ nhớ.
 */

type RateBucket = {
  timestamps: number[];
};

const buckets = new Map<string, RateBucket>();
let lastCleanupAt = 0;

function cleanupExpiredBuckets(now: number, maxWindowMs: number) {
  if (now - lastCleanupAt < 60_000) return;
  lastCleanupAt = now;
  const cutoff = now - Math.max(maxWindowMs, 15 * 60_000);
  for (const [key, bucket] of buckets.entries()) {
    const active = bucket.timestamps.filter((t) => t > cutoff);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      bucket.timestamps = active;
    }
  }
}

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

/**
 * Kiểm tra và ghi nhận 1 lượt gọi cho khóa `key` trong cửa sổ `windowMs` với trần `limit` lượt.
 */
export function checkRateLimit(
  key: string,
  options: { limit: number; windowMs: number; now?: number },
): RateLimitResult {
  const now = options.now ?? Date.now();
  const limit = Math.max(1, options.limit);
  const windowMs = Math.max(1000, options.windowMs);

  cleanupExpiredBuckets(now, windowMs);

  const windowStart = now - windowMs;
  const existing = buckets.get(key);
  const recent = existing ? existing.timestamps.filter((t) => t > windowStart) : [];

  if (recent.length >= limit) {
    const oldestInWindow = recent[0] ?? now;
    const retryAfterMs = Math.max(1000, oldestInWindow + windowMs - now);
    buckets.set(key, { timestamps: recent });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  recent.push(now);
  buckets.set(key, { timestamps: recent });
  return {
    allowed: true,
    remaining: Math.max(0, limit - recent.length),
    retryAfterSeconds: 0,
  };
}
