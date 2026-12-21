import {
  buildStorageObjectKey,
  getDefaultBucketForProvider,
  type StorageListItem,
  type StorageListResult,
  type StorageProviderName,
} from "@/lib/storage/provider";
import { getR2StorageConfig, listR2FilesDetailed } from "@/lib/r2-storage";
import type { createAdminClient } from "@/lib/supabase/admin";

export type ReconciliationDiscrepancy = {
  kind:
    | "missing_in_db"
    | "missing_in_storage"
    | "size_mismatch"
    | "stale_reservation"
    | "pending_cleanup_aged"
    | "orphan_owner";
  provider: StorageProviderName;
  bucket: string;
  objectPath: string;
  ownerId?: string | null;
  storageBytes?: number;
  ledgerBytes?: number;
  detail: string;
};

export type ReconciliationReport = {
  scanId: string;
  provider: StorageProviderName;
  bucket: string;
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  complete: boolean;
  pagesScanned: number;
  storageObjectCount: number;
  storageTotalBytes: number;
  ledgerObjectCount: number;
  ledgerTotalBytes: number;
  discrepancies: ReconciliationDiscrepancy[];
  error?: string;
};

/**
 * Liệt kê đầy đủ đối tượng trên Supabase Storage theo từng thư mục con với phân trang rõ ràng.
 * Trả về `complete: false` nếu bất kỳ truy vấn nào lỗi (KHÔNG bao giờ coi lỗi là danh sách rỗng).
 */
export async function listSupabaseBucketRecursive(
  adminClient: NonNullable<ReturnType<typeof createAdminClient>>,
  bucket: string,
  rootPrefix: string,
  maxPagesPerDir = 200,
): Promise<StorageListResult> {
  const items: StorageListItem[] = [];
  let pagesScanned = 0;
  const queue: string[] = [rootPrefix.replace(/^\/+|\/+$/g, "")];

  while (queue.length > 0) {
    const dir = queue.shift()!;
    let offset = 0;
    const limit = 100;

    for (let page = 0; page < maxPagesPerDir; page += 1) {
      pagesScanned += 1;
      const { data, error } = await adminClient.storage.from(bucket).list(dir, {
        limit,
        offset,
        sortBy: { column: "name", order: "asc" },
      });

      if (error) {
        return {
          complete: false,
          items,
          pagesScanned,
          hasMore: true,
          error: `Supabase list thất bại tại "${dir}": ${error.message}`,
        };
      }

      const entries = data ?? [];
      for (const entry of entries) {
        const fullPath = dir ? `${dir}/${entry.name}` : entry.name;
        if (!entry.id) {
          queue.push(fullPath);
        } else {
          const meta = (entry.metadata ?? {}) as Record<string, unknown>;
          const sizeBytes = Number(meta.size ?? 0);
          const contentType = typeof meta.mimetype === "string" ? meta.mimetype : "application/octet-stream";
          items.push({
            provider: "supabase",
            bucket,
            objectPath: fullPath,
            sizeBytes: Number.isFinite(sizeBytes) && sizeBytes >= 0 ? sizeBytes : 0,
            contentType,
            lastChanged: entry.updated_at ?? entry.created_at ?? "",
          });
        }
      }

      if (entries.length < limit) break;
      offset += limit;
      if (page === maxPagesPerDir - 1) {
        return {
          complete: false,
          items,
          pagesScanned,
          hasMore: true,
          error: `Vượt giới hạn ${maxPagesPerDir} trang khi quét "${dir}".`,
        };
      }
    }
  }

  return {
    complete: true,
    items,
    pagesScanned,
    hasMore: false,
  };
}

/**
 * So sánh hai chiều giữa danh sách vật lý từ provider và sổ cái `public.storage_objects`.
 * Chế độ `dryRun` mặc định `true` và KHÔNG BAO GIỜ xóa object vật lý khi scan chưa `complete`.
 */
export async function runStorageReconciliationDryRun(options: {
  adminClient: NonNullable<ReturnType<typeof createAdminClient>>;
  provider: StorageProviderName;
  prefix?: string;
}): Promise<ReconciliationReport> {
  const { adminClient, provider, prefix = "users" } = options;
  const startedAt = new Date().toISOString();
  const scanId = crypto.randomUUID();
  const bucket = getDefaultBucketForProvider(provider);

  let listResult: StorageListResult;
  if (provider === "r2") {
    const r2Cfg = getR2StorageConfig();
    if (!r2Cfg) {
      return {
        scanId,
        provider,
        bucket,
        dryRun: true,
        startedAt,
        finishedAt: new Date().toISOString(),
        complete: false,
        pagesScanned: 0,
        storageObjectCount: 0,
        storageTotalBytes: 0,
        ledgerObjectCount: 0,
        ledgerTotalBytes: 0,
        discrepancies: [],
        error: "Cloudflare R2 chưa được cấu hình.",
      };
    }
    const detailed = await listR2FilesDetailed(prefix, { maxDepth: 10 });
    listResult = {
      complete: detailed.complete,
      pagesScanned: detailed.pagesScanned,
      hasMore: detailed.hasMore,
      error: detailed.error,
      items: detailed.items.map((item) => ({
        provider: "r2",
        bucket: r2Cfg.bucketName,
        objectPath: item.objectPath,
        sizeBytes: item.sizeBytes,
        contentType: item.contentType || "application/octet-stream",
        lastChanged: item.lastChanged,
      })),
    };
  } else {
    listResult = await listSupabaseBucketRecursive(adminClient, bucket, prefix);
  }

  const { data: ledgerRows, error: ledgerErr } = await adminClient
    .from("storage_objects")
    .select("id, owner_id, storage_provider, bucket, object_path, actual_size_bytes, lifecycle_status, updated_at")
    .eq("storage_provider", provider)
    .neq("lifecycle_status", "deleted");

  if (ledgerErr) {
    return {
      scanId,
      provider,
      bucket,
      dryRun: true,
      startedAt,
      finishedAt: new Date().toISOString(),
      complete: false,
      pagesScanned: listResult.pagesScanned,
      storageObjectCount: listResult.items.length,
      storageTotalBytes: listResult.items.reduce((sum, i) => sum + i.sizeBytes, 0),
      ledgerObjectCount: 0,
      ledgerTotalBytes: 0,
      discrepancies: [],
      error: `Không thể đọc sổ cái storage_objects: ${ledgerErr.message}`,
    };
  }

  const storageMap = new Map<string, StorageListItem>();
  let storageTotalBytes = 0;
  for (const item of listResult.items) {
    storageTotalBytes += item.sizeBytes;
    storageMap.set(buildStorageObjectKey({ provider: item.provider, bucket: item.bucket, objectPath: item.objectPath }), item);
  }

  const ledgerMap = new Map<string, { owner_id: string; actual_size_bytes: number; lifecycle_status: string; updated_at: string; object_path: string; bucket: string }>();
  let ledgerTotalBytes = 0;
  const discrepancies: ReconciliationDiscrepancy[] = [];
  const staleCutoffMs = Date.now() - 24 * 60 * 60 * 1000;

  for (const row of (ledgerRows ?? []) as Array<{
    owner_id: string;
    storage_provider: StorageProviderName;
    bucket: string;
    object_path: string;
    actual_size_bytes: number;
    lifecycle_status: string;
    updated_at: string;
  }>) {
    const key = buildStorageObjectKey({ provider: row.storage_provider, bucket: row.bucket, objectPath: row.object_path });
    const size = Number(row.actual_size_bytes ?? 0);
    ledgerTotalBytes += size;
    ledgerMap.set(key, { ...row, actual_size_bytes: size });

    if (row.lifecycle_status === "pending_cleanup" && Date.parse(row.updated_at) < staleCutoffMs) {
      discrepancies.push({
        kind: "pending_cleanup_aged",
        provider,
        bucket: row.bucket,
        objectPath: row.object_path,
        ownerId: row.owner_id,
        ledgerBytes: size,
        detail: "Tệp ở trạng thái pending_cleanup quá 24 giờ chưa được dọn.",
      });
    }
  }

  // R2 / Supabase -> DB
  for (const [key, sItem] of storageMap.entries()) {
    const lRow = ledgerMap.get(key);
    const ownerMatch = /^users\/([0-9a-f-]{36})\//i.exec(sItem.objectPath);
    if (!lRow) {
      discrepancies.push({
        kind: "missing_in_db",
        provider,
        bucket: sItem.bucket,
        objectPath: sItem.objectPath,
        ownerId: ownerMatch?.[1] ?? null,
        storageBytes: sItem.sizeBytes,
        detail: "Tệp tồn tại vật lý trên storage nhưng chưa có bản ghi trong storage_objects.",
      });
    } else if (lRow.actual_size_bytes !== sItem.sizeBytes) {
      discrepancies.push({
        kind: "size_mismatch",
        provider,
        bucket: sItem.bucket,
        objectPath: sItem.objectPath,
        ownerId: lRow.owner_id,
        storageBytes: sItem.sizeBytes,
        ledgerBytes: lRow.actual_size_bytes,
        detail: `Sai lệch dung lượng: vật lý ${sItem.sizeBytes} bytes ≠ sổ cái ${lRow.actual_size_bytes} bytes.`,
      });
    }
  }

  // DB -> Storage (CHỈ báo thiếu vật lý khi scan hoàn tất đầy đủ!)
  if (listResult.complete) {
    for (const [key, lRow] of ledgerMap.entries()) {
      if (!storageMap.has(key)) {
        discrepancies.push({
          kind: "missing_in_storage",
          provider,
          bucket: lRow.bucket,
          objectPath: lRow.object_path,
          ownerId: lRow.owner_id,
          ledgerBytes: lRow.actual_size_bytes,
          detail: "Bản ghi sổ cái còn hiệu lực nhưng không tìm thấy object vật lý trên storage.",
        });
      }
    }
  }

  // Kiểm tra reservation hết hạn cần đối soát
  const { data: staleResRows } = await adminClient
    .from("storage_quota_reservations")
    .select("id, owner_id, reserved_bytes, object_path, storage_provider, bucket, status")
    .in("status", ["reserved", "reconciliation_required"])
    .lt("expires_at", new Date().toISOString())
    .limit(500);

  for (const res of (staleResRows ?? []) as Array<{
    id: string;
    owner_id: string;
    reserved_bytes: number;
    object_path: string | null;
    storage_provider: StorageProviderName | null;
    bucket: string | null;
  }>) {
    discrepancies.push({
      kind: "stale_reservation",
      provider: res.storage_provider ?? provider,
      bucket: res.bucket ?? bucket,
      objectPath: res.object_path ?? `(reservation:${res.id})`,
      ownerId: res.owner_id,
      ledgerBytes: Number(res.reserved_bytes ?? 0),
      detail: "Reservation đã quá TTL — cần xác minh object vật lý trước khi giải phóng quota.",
    });
  }

  return {
    scanId,
    provider,
    bucket,
    dryRun: true,
    startedAt,
    finishedAt: new Date().toISOString(),
    complete: listResult.complete,
    pagesScanned: listResult.pagesScanned,
    storageObjectCount: listResult.items.length,
    storageTotalBytes,
    ledgerObjectCount: ledgerMap.size,
    ledgerTotalBytes,
    discrepancies,
    error: listResult.error,
  };
}
