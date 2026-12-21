import { deleteFromR2Storage } from "@/lib/r2-storage";
import { getDefaultBucketForProvider } from "@/lib/storage/provider";
import { createClient } from "@/lib/supabase/server";

export type StorageProviderName = "r2" | "supabase";

export type StorageFileCategory =
  | "library-image"
  | "slide-image"
  | "section-image"
  | "song-pdf"
  | "avatar-image";

export type StorageQuotaSnapshot = {
  userId: string;
  role: string;
  userUsedBytes: number;
  userReservedBytes: number;
  userQuotaBytes: number;
  userCustomQuotaBytes: number | null;
  userOriginalBytes: number;
  userSavedBytes: number;
  userFilesCount: number;
  globalUsedBytes: number;
  globalReservedBytes: number;
  globalQuotaBytes: number;
  memberQuotaBytes: number;
  moderatorQuotaBytes: number;
  adminQuotaBytes: number;
  warnSoftPct: number;
  warnMediumPct: number;
  warnCriticalPct: number;
};

export type QuotaReservationResult =
  | {
      allowed: true;
      reservationId: string;
      expiresAt: string;
      snapshot: {
        userUsedBytes: number;
        userReservedBytes: number;
        userQuotaBytes: number;
        globalUsedBytes: number;
        globalReservedBytes: number;
        globalQuotaBytes: number;
      };
    }
  | {
      allowed: false;
      reason: "user_quota_exceeded" | "global_quota_exceeded" | "account_disabled" | "rpc_error";
      message: string;
      snapshot?: {
        userUsedBytes: number;
        userReservedBytes: number;
        userQuotaBytes: number;
        globalUsedBytes: number;
        globalReservedBytes: number;
        globalQuotaBytes: number;
      };
    };

export type QuotaWarningLevel = "ok" | "soft" | "medium" | "critical" | "full";

function toNum(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

/** Định dạng ngắn gọn dung lượng byte sang B / KB / MB / GB để hiển thị thông báo tiếng Việt. */
export function formatStorageBytesCompact(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(safe >= 100 * 1024 ? 0 : 1)} KB`;
  if (safe < 1024 * 1024 * 1024) return `${(safe / (1024 * 1024)).toFixed(safe >= 100 * 1024 * 1024 ? 0 : 1)} MB`;
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Tính phần trăm sử dụng hạn mức (0..100+) và phân loại ngưỡng cảnh báo cấu hình được. */
export function getQuotaUsageLevel(
  usedBytes: number,
  quotaBytes: number,
  thresholds?: { soft?: number; medium?: number; critical?: number },
): { percent: number; level: QuotaWarningLevel } {
  if (quotaBytes <= 0) {
    return { percent: usedBytes > 0 ? 100 : 0, level: usedBytes > 0 ? "full" : "ok" };
  }
  const percent = Math.min(999, Math.round((Math.max(0, usedBytes) / quotaBytes) * 1000) / 10);
  const soft = thresholds?.soft ?? 70;
  const medium = thresholds?.medium ?? 85;
  const critical = thresholds?.critical ?? 95;

  if (percent >= 100) return { percent, level: "full" };
  if (percent >= critical) return { percent, level: "critical" };
  if (percent >= medium) return { percent, level: "medium" };
  if (percent >= soft) return { percent, level: "soft" };
  return { percent, level: "ok" };
}

/** Đọc ảnh chụp nhanh hạn mức lưu trữ của người dùng hiện tại (hoặc user mục tiêu nếu là Admin). */
export async function getStorageQuotaSnapshot(
  supabase: Awaited<ReturnType<typeof createClient>>,
  targetUserId?: string,
): Promise<StorageQuotaSnapshot | null> {
  const { data, error } = await supabase.rpc("get_storage_quota_snapshot", {
    p_target_user_id: targetUserId ?? null,
  });

  if (error || !data || typeof data !== "object") {
    return null;
  }

  const raw = data as Record<string, unknown>;
  return {
    userId: String(raw.userId ?? ""),
    role: String(raw.role ?? "member"),
    userUsedBytes: toNum(raw.userUsedBytes),
    userReservedBytes: toNum(raw.userReservedBytes),
    userQuotaBytes: toNum(raw.userQuotaBytes),
    userCustomQuotaBytes:
      raw.userCustomQuotaBytes === null || raw.userCustomQuotaBytes === undefined
        ? null
        : toNum(raw.userCustomQuotaBytes),
    userOriginalBytes: toNum(raw.userOriginalBytes),
    userSavedBytes: toNum(raw.userSavedBytes),
    userFilesCount: toNum(raw.userFilesCount),
    globalUsedBytes: toNum(raw.globalUsedBytes),
    globalReservedBytes: toNum(raw.globalReservedBytes),
    globalQuotaBytes: toNum(raw.globalQuotaBytes),
    memberQuotaBytes: toNum(raw.memberQuotaBytes),
    moderatorQuotaBytes: toNum(raw.moderatorQuotaBytes),
    adminQuotaBytes: toNum(raw.adminQuotaBytes),
    warnSoftPct: toNum(raw.warnSoftPct, 70),
    warnMediumPct: toNum(raw.warnMediumPct, 85),
    warnCriticalPct: toNum(raw.warnCriticalPct, 95),
  };
}

/**
 * Đặt chỗ dung lượng nguyên tử (sử dụng `pg_advisory_xact_lock` trên Postgres)
 * trước khi ghi byte thật lên R2 / Supabase Storage để triệt tiêu race condition.
 */
export async function reserveStorageQuota(
  supabase: Awaited<ReturnType<typeof createClient>>,
  input: {
    reservedBytes: number;
    fileCategory: StorageFileCategory;
    storageProvider: StorageProviderName;
    objectPath?: string | null;
  },
): Promise<QuotaReservationResult> {
  const safeBytes = Math.max(1, Math.round(input.reservedBytes));
  const { data, error } = await supabase.rpc("reserve_storage_quota", {
    p_reserved_bytes: safeBytes,
    p_file_category: input.fileCategory,
    p_storage_provider: input.storageProvider,
    p_object_path: input.objectPath ?? null,
  });

  if (error || !data || typeof data !== "object") {
    console.error("[storage-quota] reserve_storage_quota failed:", error?.code, error?.message);
    return {
      allowed: false,
      reason: "rpc_error",
      message: "Không thể kiểm tra hạn mức lưu trữ lúc này. Vui lòng thử lại sau.",
    };
  }

  const raw = data as Record<string, unknown>;
  const snapshot = {
    userUsedBytes: toNum(raw.userUsedBytes),
    userReservedBytes: toNum(raw.userReservedBytes),
    userQuotaBytes: toNum(raw.userQuotaBytes),
    globalUsedBytes: toNum(raw.globalUsedBytes),
    globalReservedBytes: toNum(raw.globalReservedBytes),
    globalQuotaBytes: toNum(raw.globalQuotaBytes),
  };

  if (raw.allowed === true && typeof raw.reservationId === "string") {
    return {
      allowed: true,
      reservationId: raw.reservationId,
      expiresAt: String(raw.expiresAt ?? ""),
      snapshot,
    };
  }

  const reasonRaw = String(raw.reason ?? "user_quota_exceeded");
  if (reasonRaw === "account_disabled") {
    return {
      allowed: false,
      reason: "account_disabled",
      message: "Tài khoản đang bị tạm khóa nên không thể tải tệp lên.",
      snapshot,
    };
  }
  if (reasonRaw === "global_quota_exceeded") {
    return {
      allowed: false,
      reason: "global_quota_exceeded",
      message:
        "Dung lượng lưu trữ toàn hệ thống đã đạt giới hạn. Vui lòng liên hệ quản trị viên để mở rộng hoặc dọn dẹp tệp cũ.",
      snapshot,
    };
  }

  const remaining = Math.max(0, snapshot.userQuotaBytes - snapshot.userUsedBytes - snapshot.userReservedBytes);
  return {
    allowed: false,
    reason: "user_quota_exceeded",
    message: `Không đủ dung lượng lưu trữ. Tệp sau nén cần ${formatStorageBytesCompact(safeBytes)}, nhưng bạn chỉ còn ${formatStorageBytesCompact(remaining)} / ${formatStorageBytesCompact(snapshot.userQuotaBytes)}. Hãy xóa bớt tệp cũ hoặc liên hệ Admin nâng hạn mức.`,
    snapshot,
  };
}

/** Chốt đặt chỗ sau khi đã ghi tệp thành công lên R2 / Supabase Storage. */
export async function commitStorageReservation(
  supabase: Awaited<ReturnType<typeof createClient>>,
  input: {
    reservationId: string;
    storageProvider: StorageProviderName;
    bucket: string;
    objectPath: string;
    fileCategory: StorageFileCategory;
    mimeType: string;
    actualSizeBytes: number;
    originalSizeBytes: number;
    checksumSha256?: string | null;
    sourceSha256?: string | null;
  },
): Promise<{ ok: boolean; storageObjectId?: string }> {
  const { data, error } = await supabase.rpc("commit_storage_reservation", {
    p_reservation_id: input.reservationId,
    p_storage_provider: input.storageProvider,
    p_bucket: input.bucket,
    p_object_path: input.objectPath,
    p_file_category: input.fileCategory,
    p_mime_type: input.mimeType,
    p_actual_size_bytes: Math.round(input.actualSizeBytes),
    p_original_size_bytes: Math.round(Math.max(input.originalSizeBytes, input.actualSizeBytes)),
    p_checksum_sha256: input.checksumSha256 ?? null,
    p_source_sha256: input.sourceSha256 ?? null,
  });

  if (error || !data || typeof data !== "object") {
    console.error("[storage-quota] commit_storage_reservation failed:", error?.code, error?.message);
    return { ok: false };
  }
  const raw = data as Record<string, unknown>;
  return {
    ok: raw.committed === true,
    storageObjectId: typeof raw.storageObjectId === "string" ? raw.storageObjectId : undefined,
  };
}

/** Giải phóng đặt chỗ khi ghi Storage thất bại hoặc đã xóa rollback thành công. */
export async function releaseStorageReservation(
  supabase: Awaited<ReturnType<typeof createClient>>,
  reservationId: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("release_storage_reservation", {
    p_reservation_id: reservationId,
  });
  if (error) {
    console.error("[storage-quota] release_storage_reservation failed:", error.code, error.message);
    return false;
  }
  return data === true;
}

/** Ghi nhận trạng thái `pending_cleanup` (giữ nguyên quota) khi ghi DB lỗi và xóa rollback tức thì thất bại. */
export async function markStoragePendingCleanup(
  supabase: Awaited<ReturnType<typeof createClient>>,
  input: {
    reservationId?: string | null;
    storageProvider: StorageProviderName;
    bucket: string;
    objectPath: string;
    fileCategory: StorageFileCategory;
    mimeType: string;
    actualSizeBytes: number;
  },
): Promise<boolean> {
  const { error } = await supabase.rpc("mark_storage_pending_cleanup", {
    p_reservation_id: input.reservationId ?? null,
    p_storage_provider: input.storageProvider,
    p_bucket: input.bucket,
    p_object_path: input.objectPath,
    p_file_category: input.fileCategory,
    p_mime_type: input.mimeType,
    p_actual_size_bytes: Math.max(0, Math.round(input.actualSizeBytes)),
  });
  return !error;
}

/** Đánh dấu tệp đã bị xóa vật lý khỏi Storage để giải phóng dung lượng trên sổ cái. */
export async function markStorageObjectsDeleted(
  supabase: Awaited<ReturnType<typeof createClient>>,
  objectPaths: string[],
  storageProvider?: StorageProviderName,
): Promise<number> {
  if (objectPaths.length === 0) return 0;
  const { data, error } = await supabase.rpc("mark_storage_objects_deleted", {
    p_object_paths: objectPaths,
    p_storage_provider: storageProvider ?? null,
  });
  if (error) return 0;
  return toNum(data, 0);
}

/** Xóa tệp vật lý đúng theo provider (`r2` hoặc `supabase`). */
export async function deleteStoredObjectByProvider(
  supabase: Awaited<ReturnType<typeof createClient>>,
  input: { provider: StorageProviderName; bucket?: string; objectPath: string },
): Promise<boolean> {
  if (input.provider === "supabase") {
    const bucket = input.bucket?.trim() || "mass-images";
    const { error } = await supabase.storage.from(bucket).remove([input.objectPath]);
    return !error;
  }
  return deleteFromR2Storage(input.objectPath).catch(() => false);
}

/** Đọc thông tin provider/bucket chính xác của một object từ sổ cái `storage_objects`. */
export async function lookupStorageObjectIdentity(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ownerId: string,
  objectPath: string,
): Promise<{ provider: StorageProviderName; bucket: string; lifecycleStatus: string; actualSizeBytes: number } | null> {
  const { data, error } = await supabase
    .from("storage_objects")
    .select("storage_provider, bucket, lifecycle_status, actual_size_bytes")
    .eq("owner_id", ownerId)
    .eq("object_path", objectPath)
    .neq("lifecycle_status", "deleted")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;
  const provider: StorageProviderName = data.storage_provider === "supabase" ? "supabase" : "r2";
  return {
    provider,
    bucket:
      typeof data.bucket === "string" && data.bucket.trim()
        ? data.bucket.trim()
        : getDefaultBucketForProvider(provider),
    lifecycleStatus: String(data.lifecycle_status ?? "active"),
    actualSizeBytes: Number(data.actual_size_bytes ?? 0),
  };
}

/**
 * Tìm tệp trùng lặp 100% theo mã băm SHA-256 trong phạm vi CÙNG MỘT người dùng
 * để tái sử dụng âm thầm (không tốn thêm byte lưu trữ).
 */
export async function findExistingUserImageBySha(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ownerId: string,
  checksumSha256: string,
): Promise<{
  id: string;
  objectPath: string;
  displayName: string;
  visibility: string;
  folderId: string | null;
  storageProvider: StorageProviderName;
  sizeBytes: number;
  width: number | null;
  height: number | null;
} | null> {
  if (!checksumSha256) return null;
  const { data, error } = await supabase
    .from("library_images")
    .select("id, object_path, display_name, visibility, folder_id, storage_provider, size_bytes, width, height")
    .eq("owner_id", ownerId)
    .eq("checksum_sha256", checksumSha256)
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;
  return {
    id: data.id,
    objectPath: data.object_path,
    displayName: data.display_name,
    visibility: data.visibility,
    folderId: data.folder_id ?? null,
    storageProvider: data.storage_provider === "supabase" ? "supabase" : "r2",
    sizeBytes: toNum(data.size_bytes),
    width: typeof data.width === "number" ? data.width : null,
    height: typeof data.height === "number" ? data.height : null,
  };
}
