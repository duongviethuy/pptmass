import { deleteFromR2Storage } from "@/lib/r2-storage";
import {
  getDefaultBucketForProvider,
  type StorageFileCategory,
  type StorageObjectIdentity,
  type StorageProviderName,
} from "@/lib/storage/provider";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type { StorageFileCategory, StorageObjectIdentity, StorageProviderName };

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
      operationId: string;
      expiresAt: string;
      idempotent?: boolean;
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
      reason:
        | "user_quota_exceeded"
        | "global_quota_exceeded"
        | "provider_quota_exceeded"
        | "provider_disabled"
        | "provider_accounting_incomplete"
        | "idempotency_payload_mismatch"
        | "account_disabled"
        | "service_role_missing"
        | "rpc_error";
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

/** Đọc ảnh chụp nhanh hạn mức lưu trữ (chỉ đọc qua session authenticated; RLS & RPC giới hạn chính chủ hoặc Admin). */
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
 * Đặt chỗ dung lượng nguyên tử qua service-role RPC `svc_reserve_storage_quota`.
 * Fail-closed: nếu thiếu `SUPABASE_SERVICE_ROLE_KEY` sẽ TỪ CHỐI, tuyệt đối không fallback sang RPC authenticated cũ.
 */
export async function reserveStorageQuotaInternal(input: {
  ownerId: string;
  operationId: string;
  reservedBytes: number;
  fileCategory: StorageFileCategory;
  storageProvider: StorageProviderName;
  bucket: string;
  objectPath: string;
}): Promise<QuotaReservationResult> {
  const adminClient = createAdminClient();
  if (!adminClient) {
    return {
      allowed: false,
      reason: "service_role_missing",
      message: "Dịch vụ kiểm soát hạn mức lưu trữ chưa sẵn sàng trên máy chủ (thiếu service role).",
    };
  }

  const safeBytes = Math.max(1, Math.round(input.reservedBytes));
  const { data, error } = await adminClient.rpc("svc_reserve_storage_quota", {
    p_owner_id: input.ownerId,
    p_operation_id: input.operationId,
    p_reserved_bytes: safeBytes,
    p_file_category: input.fileCategory,
    p_storage_provider: input.storageProvider,
    p_bucket: input.bucket,
    p_object_path: input.objectPath,
  });

  if (error || !data || typeof data !== "object") {
    console.error("[storage-quota] svc_reserve_storage_quota failed:", error?.code, error?.message);
    return {
      allowed: false,
      reason: "rpc_error",
      message: "Không thể đặt chỗ hạn mức lưu trữ lúc này. Vui lòng thử lại sau.",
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
      operationId: input.operationId,
      expiresAt: String(raw.expiresAt ?? ""),
      idempotent: raw.idempotent === true,
      snapshot,
    };
  }

  const reasonRaw = String(raw.reason ?? "user_quota_exceeded");
  if (reasonRaw === "account_disabled") {
    return { allowed: false, reason: "account_disabled", message: "Tài khoản đang bị tạm khóa.", snapshot };
  }
  if (reasonRaw === "provider_disabled") {
    return { allowed: false, reason: "provider_disabled", message: "Kho lưu trữ hiện đang tạm ngưng nhận tệp mới.", snapshot };
  }
  if (reasonRaw === "provider_accounting_incomplete") {
    return {
      allowed: false,
      reason: "provider_accounting_incomplete",
      message: "Kho lưu trữ chưa hoàn tất đối soát dung lượng. Tạm dừng tải tệp mới để bảo đảm chính xác hạn mức.",
      snapshot,
    };
  }
  if (reasonRaw === "provider_quota_exceeded") {
    return {
      allowed: false,
      reason: "provider_quota_exceeded",
      message: "Dung lượng của kho lưu trữ đã chạm ngưỡng an toàn. Vui lòng liên hệ quản trị viên.",
      snapshot,
    };
  }
  if (reasonRaw === "global_quota_exceeded") {
    return {
      allowed: false,
      reason: "global_quota_exceeded",
      message: "Dung lượng lưu trữ toàn hệ thống đã đạt giới hạn.",
      snapshot,
    };
  }
  if (reasonRaw === "idempotency_payload_mismatch") {
    return {
      allowed: false,
      reason: "idempotency_payload_mismatch",
      message: "Mã thao tác đã được sử dụng với thông tin tệp khác.",
      snapshot,
    };
  }

  const remaining = Math.max(0, snapshot.userQuotaBytes - snapshot.userUsedBytes - snapshot.userReservedBytes);
  return {
    allowed: false,
    reason: "user_quota_exceeded",
    message: `Không đủ dung lượng lưu trữ. Tệp sau nén cần ${formatStorageBytesCompact(safeBytes)}, bạn chỉ còn ${formatStorageBytesCompact(remaining)} / ${formatStorageBytesCompact(snapshot.userQuotaBytes)}.`,
    snapshot,
  };
}

/** Chốt đặt chỗ qua service-role RPC `svc_commit_storage_reservation` (khớp đầy đủ identity 3 phần & operationId). */
export async function commitStorageReservationInternal(input: {
  ownerId: string;
  reservationId: string;
  operationId: string;
  storageProvider: StorageProviderName;
  bucket: string;
  objectPath: string;
  fileCategory: StorageFileCategory;
  mimeType: string;
  actualSizeBytes: number;
  originalSizeBytes: number;
  checksumSha256?: string | null;
  sourceSha256?: string | null;
}): Promise<{ ok: boolean; storageObjectId?: string; error?: string }> {
  const adminClient = createAdminClient();
  if (!adminClient) {
    return { ok: false, error: "SERVICE_ROLE_MISSING" };
  }

  const { data, error } = await adminClient.rpc("svc_commit_storage_reservation", {
    p_owner_id: input.ownerId,
    p_reservation_id: input.reservationId,
    p_operation_id: input.operationId,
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
    console.error("[storage-quota] svc_commit_storage_reservation failed:", error?.code, error?.message);
    return { ok: false, error: error?.message ?? "COMMIT_FAILED" };
  }
  const raw = data as Record<string, unknown>;
  return {
    ok: raw.committed === true,
    storageObjectId: typeof raw.storageObjectId === "string" ? raw.storageObjectId : undefined,
  };
}

/** Giải phóng đặt chỗ qua service-role RPC `svc_release_storage_reservation`. */
export async function releaseStorageReservationInternal(input: {
  ownerId: string;
  reservationId: string;
  operationId: string;
  reason?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const adminClient = createAdminClient();
  if (!adminClient) return { ok: false, error: "SERVICE_ROLE_MISSING" };

  const { data, error } = await adminClient.rpc("svc_release_storage_reservation", {
    p_owner_id: input.ownerId,
    p_reservation_id: input.reservationId,
    p_operation_id: input.operationId,
    p_reason: input.reason ?? "upload_aborted",
  });
  if (error) {
    console.error("[storage-quota] svc_release_storage_reservation failed:", error.code, error.message);
    return { ok: false, error: error.message };
  }
  return { ok: data === true };
}

/** Ghi nhận `pending_cleanup` qua service-role RPC (giữ quota cho tới khi xác minh object vật lý đã xóa). */
export async function markStoragePendingCleanupInternal(input: {
  ownerId: string;
  reservationId?: string | null;
  operationId?: string | null;
  storageProvider: StorageProviderName;
  bucket: string;
  objectPath: string;
  fileCategory: StorageFileCategory;
  mimeType: string;
  actualSizeBytes: number;
  errorDetail?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const adminClient = createAdminClient();
  if (!adminClient) return { ok: false, error: "SERVICE_ROLE_MISSING" };

  const { error } = await adminClient.rpc("svc_mark_storage_pending_cleanup", {
    p_owner_id: input.ownerId,
    p_reservation_id: input.reservationId ?? null,
    p_operation_id: input.operationId ?? null,
    p_storage_provider: input.storageProvider,
    p_bucket: input.bucket,
    p_object_path: input.objectPath,
    p_file_category: input.fileCategory,
    p_mime_type: input.mimeType,
    p_actual_size_bytes: Math.max(0, Math.round(input.actualSizeBytes)),
    p_error_detail: input.errorDetail ?? null,
  });
  if (error) {
    console.error("[storage-quota] svc_mark_storage_pending_cleanup failed:", error.code, error.message);
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

/** Đánh dấu danh sách object (identity 3 phần!) đã bị xóa vật lý khỏi Storage. */
export async function markStorageObjectsDeletedInternal(input: {
  ownerId: string | null;
  identities: StorageObjectIdentity[];
}): Promise<{ ok: boolean; updatedCount: number; error?: string }> {
  if (input.identities.length === 0) return { ok: true, updatedCount: 0 };
  const adminClient = createAdminClient();
  if (!adminClient) return { ok: false, updatedCount: 0, error: "SERVICE_ROLE_MISSING" };

  const { data, error } = await adminClient.rpc("svc_mark_storage_objects_deleted", {
    p_owner_id: input.ownerId,
    p_identities: input.identities,
  });
  if (error) {
    console.error("[storage-quota] svc_mark_storage_objects_deleted failed:", error.code, error.message);
    return { ok: false, updatedCount: 0, error: error.message };
  }
  return { ok: true, updatedCount: toNum(data, 0) };
}

/** Xóa tệp vật lý đúng theo provider & bucket (`r2` hoặc `supabase`). */
export async function deleteStoredObjectByProvider(
  supabase: Awaited<ReturnType<typeof createClient>>,
  input: { provider: StorageProviderName; bucket: string; objectPath: string },
): Promise<boolean> {
  if (input.provider === "supabase") {
    const adminClient = createAdminClient() ?? supabase;
    const { error } = await adminClient.storage.from(input.bucket).remove([input.objectPath]);
    return !error;
  }
  return deleteFromR2Storage(input.objectPath).catch(() => false);
}

/**
 * Tra cứu TẤT CẢ identity ứng viên khớp `(owner_id, object_path)` để xử lý mơ hồ (ambiguity)
 * và fail-closed khi truy vấn lỗi. Không bao giờ âm thầm chọn 1 bản ghi ngẫu nhiên.
 */
export async function lookupStorageObjectIdentities(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ownerId: string,
  objectPath: string,
): Promise<
  | { ok: true; matches: Array<StorageObjectIdentity & { lifecycleStatus: string; actualSizeBytes: number }> }
  | { ok: false; error: string }
> {
  const { data, error } = await supabase
    .from("storage_objects")
    .select("storage_provider, bucket, object_path, lifecycle_status, actual_size_bytes")
    .eq("owner_id", ownerId)
    .eq("object_path", objectPath)
    .neq("lifecycle_status", "deleted");

  if (error) {
    return { ok: false, error: error.message };
  }
  const matches = (data ?? []).map((row) => {
    const provider: StorageProviderName = row.storage_provider === "supabase" ? "supabase" : "r2";
    return {
      provider,
      bucket:
        typeof row.bucket === "string" && row.bucket.trim()
          ? row.bucket.trim()
          : getDefaultBucketForProvider(provider),
      objectPath: String(row.object_path ?? objectPath),
      lifecycleStatus: String(row.lifecycle_status ?? "active"),
      actualSizeBytes: toNum(row.actual_size_bytes),
    };
  });
  return { ok: true, matches };
}

/**
 * Trả về duy nhất identity khi khớp chính xác 1 bản ghi (trả `null` nếu 0, mơ hồ >= 2, hoặc lỗi).
 */
export async function lookupStorageObjectIdentity(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ownerId: string,
  objectPath: string,
): Promise<(StorageObjectIdentity & { lifecycleStatus: string; actualSizeBytes: number }) | null> {
  const res = await lookupStorageObjectIdentities(supabase, ownerId, objectPath);
  if (!res.ok || res.matches.length !== 1) return null;
  return res.matches[0];
}

/**
 * Tìm tệp ảnh trùng lặp 100% theo SHA-256 trong phạm vi CÙNG một người dùng,
 * CHỈ tái sử dụng khi bản ghi trong `storage_objects` vẫn đang `active` và khớp provider/path.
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
  bucket: string;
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
    .limit(5);

  if (error || !Array.isArray(data) || data.length === 0) return null;

  for (const candidate of data) {
    const provider: StorageProviderName = candidate.storage_provider === "supabase" ? "supabase" : "r2";
    const { data: activeLedger } = await supabase
      .from("storage_objects")
      .select("bucket, actual_size_bytes, lifecycle_status")
      .eq("owner_id", ownerId)
      .eq("storage_provider", provider)
      .eq("object_path", candidate.object_path)
      .eq("lifecycle_status", "active")
      .limit(1)
      .maybeSingle();

    if (!activeLedger) continue;

    return {
      id: candidate.id,
      objectPath: candidate.object_path,
      displayName: candidate.display_name,
      visibility: candidate.visibility,
      folderId: candidate.folder_id ?? null,
      storageProvider: provider,
      bucket:
        typeof activeLedger.bucket === "string" && activeLedger.bucket.trim()
          ? activeLedger.bucket.trim()
          : getDefaultBucketForProvider(provider),
      sizeBytes: toNum(activeLedger.actual_size_bytes, toNum(candidate.size_bytes)),
      width: typeof candidate.width === "number" ? candidate.width : null,
      height: typeof candidate.height === "number" ? candidate.height : null,
    };
  }

  return null;
}
