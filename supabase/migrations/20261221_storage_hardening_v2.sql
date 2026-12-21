-- =============================================================================
-- Migration (forward-only): 20261221_storage_hardening_v2
-- Trạng thái: CHƯA áp dụng lên production (tuân thủ yêu cầu mục 1.8 & 17).
-- Mục đích:
--   1. Chuẩn hóa định danh object 3 phần: (storage_provider, bucket, object_path).
--   2. Bổ sung bảng cấu hình dung lượng theo provider/bucket (`storage_provider_configs`).
--   3. Bổ sung nhật ký sự kiện bất biến append-only (`storage_events`).
--   4. Bổ sung bảng theo dõi thao tác idempotent (`storage_operations`).
--   5. Bổ sung bảng saga xóa tài khoản không bị CASCADE (`account_deletion_jobs`).
--   6. Bổ sung bảng lịch sử đối soát (`storage_reconciliation_runs`).
--   7. Sửa trạng thái reservation hết TTL: chuyển sang `reconciliation_required`,
--      KHÔNG tự giải phóng quota khi chưa xác minh object vật lý.
--   8. Sửa `admin_sync_storage_object` bỏ kiểm tra `current_user`, thay bằng JWT
--      `service_role` hoặc `public.is_admin()`.
--   9. Ghi `admin_audit_logs` nguyên tử trong cùng transaction khi Admin đổi quota.
--  10. Bổ sung các RPC nội bộ chỉ dành riêng cho `service_role` (`svc_*`).
--  11. Sửa trigger `sync_library_image_storage_integrity()` khớp owner + provider + path.
-- =============================================================================

-- 1. Chuẩn hóa unique constraint 3 phần trên `public.storage_objects`
ALTER TABLE public.storage_objects
  DROP CONSTRAINT IF EXISTS storage_objects_provider_path_unique;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'storage_objects_identity_unique'
      AND conrelid = 'public.storage_objects'::regclass
  ) THEN
    ALTER TABLE public.storage_objects
      ADD CONSTRAINT storage_objects_identity_unique
      UNIQUE (storage_provider, bucket, object_path);
  END IF;
END $$;

-- Mở rộng lifecycle_status hỗ trợ máy trạng thái đầy đủ
ALTER TABLE public.storage_objects
  DROP CONSTRAINT IF EXISTS storage_objects_lifecycle_status_check;

ALTER TABLE public.storage_objects
  ADD CONSTRAINT storage_objects_lifecycle_status_check
  CHECK (lifecycle_status IN (
    'uploading',
    'uploaded',
    'active',
    'pending_delete',
    'deleting',
    'pending_cleanup',
    'deleted'
  ));

-- 2. Mở rộng `public.storage_quota_reservations` (thêm bucket, operation_id, reconciliation_required)
ALTER TABLE public.storage_quota_reservations
  ADD COLUMN IF NOT EXISTS bucket text NOT NULL DEFAULT 'default';

ALTER TABLE public.storage_quota_reservations
  ADD COLUMN IF NOT EXISTS operation_id uuid;

ALTER TABLE public.storage_quota_reservations
  DROP CONSTRAINT IF EXISTS storage_quota_reservations_status_check;

ALTER TABLE public.storage_quota_reservations
  ADD CONSTRAINT storage_quota_reservations_status_check
  CHECK (status IN (
    'reserved',
    'uploading',
    'committed',
    'released',
    'reconciliation_required',
    'pending_cleanup',
    'expired'
  ));

CREATE INDEX IF NOT EXISTS idx_storage_reservations_operation_id
  ON public.storage_quota_reservations (operation_id)
  WHERE operation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_storage_reservations_reconciliation
  ON public.storage_quota_reservations (expires_at)
  WHERE status IN ('reserved', 'uploading', 'reconciliation_required', 'pending_cleanup');

-- 3. Bảng cấu hình dung lượng theo provider/bucket
CREATE TABLE IF NOT EXISTS public.storage_provider_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_provider text NOT NULL CHECK (storage_provider IN ('r2', 'supabase')),
  bucket text NOT NULL,
  capacity_bytes bigint CHECK (capacity_bytes IS NULL OR capacity_bytes >= 0),
  safety_reserve_bytes bigint NOT NULL DEFAULT 0 CHECK (safety_reserve_bytes >= 0),
  is_enabled boolean NOT NULL DEFAULT true,
  accounting_complete boolean NOT NULL DEFAULT false,
  last_reconciled_at timestamptz,
  last_scan_id uuid,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT storage_provider_configs_unique UNIQUE (storage_provider, bucket)
);

ALTER TABLE public.storage_provider_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read provider configs" ON public.storage_provider_configs;
CREATE POLICY "Admins can read provider configs"
  ON public.storage_provider_configs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 4. Bảng theo dõi idempotency cho upload/delete operations
CREATE TABLE IF NOT EXISTS public.storage_operations (
  operation_id uuid PRIMARY KEY,
  idempotency_key text NOT NULL,
  owner_id uuid NOT NULL,
  operation_type text NOT NULL CHECK (operation_type IN ('upload', 'delete', 'replace', 'reconcile')),
  storage_provider text NOT NULL CHECK (storage_provider IN ('r2', 'supabase')),
  bucket text NOT NULL,
  object_path text NOT NULL,
  status text NOT NULL CHECK (status IN (
    'reserved',
    'uploading',
    'uploaded',
    'committed',
    'released',
    'pending_delete',
    'deleting',
    'deleted',
    'pending_cleanup',
    'reconciliation_required',
    'failed'
  )),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT storage_operations_owner_idem_unique UNIQUE (owner_id, idempotency_key)
);

ALTER TABLE public.storage_operations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins or owners can read storage operations" ON public.storage_operations;
CREATE POLICY "Admins or owners can read storage operations"
  ON public.storage_operations
  FOR SELECT
  TO authenticated
  USING (owner_id = (select auth.uid()) OR public.is_admin());

-- 5. Nhật ký sự kiện lưu trữ bất biến (append-only)
CREATE TABLE IF NOT EXISTS public.storage_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid,
  object_id uuid REFERENCES public.storage_objects(id) ON DELETE SET NULL,
  owner_id uuid,
  storage_provider text NOT NULL CHECK (storage_provider IN ('r2', 'supabase')),
  bucket text NOT NULL,
  object_path text NOT NULL,
  event_type text NOT NULL CHECK (event_type IN (
    'reservation_created',
    'upload_started',
    'upload_succeeded',
    'reservation_committed',
    'reservation_released',
    'reservation_reconciliation_required',
    'upload_rollback',
    'pending_cleanup_created',
    'delete_started',
    'delete_succeeded',
    'delete_failed',
    'reconciliation_discovered',
    'reconciliation_corrected'
  )),
  byte_delta bigint NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_storage_events_owner_created
  ON public.storage_events (owner_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_storage_events_operation
  ON public.storage_events (operation_id)
  WHERE operation_id IS NOT NULL;

ALTER TABLE public.storage_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins or owners can read storage events" ON public.storage_events;
CREATE POLICY "Admins or owners can read storage events"
  ON public.storage_events
  FOR SELECT
  TO authenticated
  USING (owner_id = (select auth.uid()) OR public.is_admin());

-- 6. Bảng saga xóa tài khoản (KHÔNG đặt FK CASCADE tới auth.users để không mất manifest)
CREATE TABLE IF NOT EXISTS public.account_deletion_jobs (
  job_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL,
  target_email_hash text NOT NULL,
  requested_by uuid,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending',
    'manifest_captured',
    'deleting_objects',
    'objects_deleted',
    'auth_deleted',
    'completed',
    'failed'
  )),
  manifest jsonb NOT NULL DEFAULT '[]'::jsonb,
  deleted_objects jsonb NOT NULL DEFAULT '[]'::jsonb,
  failed_objects jsonb NOT NULL DEFAULT '[]'::jsonb,
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

ALTER TABLE public.account_deletion_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read account deletion jobs" ON public.account_deletion_jobs;
CREATE POLICY "Admins can read account deletion jobs"
  ON public.account_deletion_jobs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 7. Bảng lịch sử đối soát
CREATE TABLE IF NOT EXISTS public.storage_reconciliation_runs (
  scan_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_provider text NOT NULL CHECK (storage_provider IN ('r2', 'supabase')),
  bucket text NOT NULL,
  dry_run boolean NOT NULL DEFAULT true,
  complete boolean NOT NULL DEFAULT false,
  pages_scanned integer NOT NULL DEFAULT 0,
  storage_object_count integer NOT NULL DEFAULT 0,
  storage_total_bytes bigint NOT NULL DEFAULT 0,
  ledger_object_count integer NOT NULL DEFAULT 0,
  ledger_total_bytes bigint NOT NULL DEFAULT 0,
  discrepancy_count integer NOT NULL DEFAULT 0,
  report jsonb NOT NULL DEFAULT '{}'::jsonb,
  error text,
  started_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  finished_at timestamptz
);

ALTER TABLE public.storage_reconciliation_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read reconciliation runs" ON public.storage_reconciliation_runs;
CREATE POLICY "Admins can read reconciliation runs"
  ON public.storage_reconciliation_runs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- 8. Sửa trigger bảo vệ `library_images`: khớp owner + storage_provider + object_path
CREATE OR REPLACE FUNCTION public.sync_library_image_storage_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actual bigint;
  v_orig bigint;
  v_sha text;
BEGIN
  SELECT so.actual_size_bytes, so.original_size_bytes, so.checksum_sha256
    INTO v_actual, v_orig, v_sha
  FROM public.storage_objects so
  WHERE so.owner_id = NEW.owner_id
    AND so.storage_provider = COALESCE(NEW.storage_provider, 'r2')
    AND so.object_path = NEW.object_path
    AND so.lifecycle_status = 'active'
  ORDER BY so.updated_at DESC
  LIMIT 1;

  IF FOUND THEN
    NEW.size_bytes := v_actual;
    NEW.original_size_bytes := COALESCE(NEW.original_size_bytes, v_orig);
    NEW.checksum_sha256 := COALESCE(NEW.checksum_sha256, v_sha);
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sync_library_image_storage_integrity() FROM PUBLIC, anon, authenticated;

-- 9. Sửa `admin_sync_storage_object`: KHÔNG dùng `current_user`, chỉ nhận `service_role` JWT hoặc `public.is_admin()`
CREATE OR REPLACE FUNCTION public.admin_sync_storage_object(
  p_owner_id uuid,
  p_storage_provider text,
  p_bucket text,
  p_object_path text,
  p_file_category text,
  p_mime_type text,
  p_actual_size_bytes bigint,
  p_original_size_bytes bigint DEFAULT NULL,
  p_checksum_sha256 text DEFAULT NULL,
  p_lifecycle_status text DEFAULT 'active'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jwt_role text := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_id uuid;
  v_orig bigint := GREATEST(COALESCE(p_original_size_bytes, p_actual_size_bytes), p_actual_size_bytes, 0);
  v_ratio numeric(10, 4);
BEGIN
  IF v_jwt_role <> 'service_role' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin or service_role required' USING ERRCODE = '42501';
  END IF;

  IF p_storage_provider NOT IN ('r2', 'supabase') THEN
    RAISE EXCEPTION 'Invalid storage_provider' USING ERRCODE = '22023';
  END IF;

  IF p_bucket IS NULL OR trim(p_bucket) = '' THEN
    RAISE EXCEPTION 'Bucket is required' USING ERRCODE = '22023';
  END IF;

  IF p_object_path IS NULL OR p_object_path LIKE '/%' OR position('..' IN p_object_path) > 0 OR position('\' IN p_object_path) > 0 THEN
    RAISE EXCEPTION 'Invalid object_path' USING ERRCODE = '22023';
  END IF;

  v_ratio := ROUND((GREATEST(p_actual_size_bytes, 0)::numeric / GREATEST(v_orig, 1)::numeric), 4);

  INSERT INTO public.storage_objects (
    owner_id,
    storage_provider,
    bucket,
    object_path,
    file_category,
    mime_type,
    actual_size_bytes,
    original_size_bytes,
    compression_ratio,
    checksum_sha256,
    lifecycle_status
  )
  VALUES (
    p_owner_id,
    p_storage_provider,
    trim(p_bucket),
    p_object_path,
    p_file_category,
    COALESCE(NULLIF(trim(p_mime_type), ''), 'application/octet-stream'),
    GREATEST(p_actual_size_bytes, 0),
    v_orig,
    v_ratio,
    NULLIF(trim(COALESCE(p_checksum_sha256, '')), ''),
    p_lifecycle_status
  )
  ON CONFLICT (storage_provider, bucket, object_path) DO UPDATE
  SET
    owner_id = EXCLUDED.owner_id,
    file_category = EXCLUDED.file_category,
    mime_type = EXCLUDED.mime_type,
    actual_size_bytes = EXCLUDED.actual_size_bytes,
    original_size_bytes = GREATEST(public.storage_objects.original_size_bytes, EXCLUDED.actual_size_bytes),
    compression_ratio = ROUND(
      (EXCLUDED.actual_size_bytes::numeric / GREATEST(public.storage_objects.original_size_bytes, EXCLUDED.actual_size_bytes, 1)::numeric),
      4
    ),
    checksum_sha256 = COALESCE(EXCLUDED.checksum_sha256, public.storage_objects.checksum_sha256),
    lifecycle_status = EXCLUDED.lifecycle_status,
    updated_at = timezone('utc', now())
  RETURNING id INTO v_id;

  INSERT INTO public.storage_events (
    object_id,
    owner_id,
    storage_provider,
    bucket,
    object_path,
    event_type,
    byte_delta,
    metadata
  )
  VALUES (
    v_id,
    p_owner_id,
    p_storage_provider,
    trim(p_bucket),
    p_object_path,
    'reconciliation_corrected',
    GREATEST(p_actual_size_bytes, 0),
    jsonb_build_object('lifecycleStatus', p_lifecycle_status)
  );

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_sync_storage_object(uuid, text, text, text, text, text, bigint, bigint, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_sync_storage_object(uuid, text, text, text, text, text, bigint, bigint, text, text) TO authenticated, service_role;

-- 10. Ghi `admin_audit_logs` nguyên tử trong cùng transaction khi Admin chỉnh quota
CREATE OR REPLACE FUNCTION public.admin_set_user_storage_quota(
  target_user_id uuid,
  next_quota_bytes bigint DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_prev bigint;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin privileges required' USING ERRCODE = '42501';
  END IF;

  IF next_quota_bytes IS NOT NULL AND next_quota_bytes < 0 THEN
    RAISE EXCEPTION 'Quota cannot be negative' USING ERRCODE = '22023';
  END IF;

  SELECT p.email, p.storage_quota_bytes
    INTO v_email, v_prev
  FROM public.profiles p
  WHERE p.id = target_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.profiles
  SET storage_quota_bytes = next_quota_bytes
  WHERE id = target_user_id;

  INSERT INTO public.admin_audit_logs (actor_id, target_user_id, target_label, action, details)
  VALUES (
    auth.uid(),
    target_user_id,
    COALESCE(v_email, target_user_id::text),
    'update_user_storage_quota',
    jsonb_build_object('previousQuotaBytes', v_prev, 'nextQuotaBytes', next_quota_bytes)
  );

  RETURN true;
END;
$$;

-- 11. RPC nội bộ chỉ dành cho `service_role`: đặt chỗ nguyên tử với lock & kiểm tra hết hạn an toàn
CREATE OR REPLACE FUNCTION public.svc_reserve_storage_quota(
  p_owner_id uuid,
  p_operation_id uuid,
  p_reserved_bytes bigint,
  p_file_category text,
  p_storage_provider text,
  p_bucket text,
  p_object_path text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg public.storage_system_config%ROWTYPE;
  v_role text := 'member';
  v_is_active boolean := true;
  v_custom_quota bigint := NULL;
  v_user_quota bigint;
  v_user_active bigint := 0;
  v_user_reserved bigint := 0;
  v_global_active bigint := 0;
  v_global_reserved bigint := 0;
  v_provider_used bigint := 0;
  v_provider_cap bigint := NULL;
  v_provider_reserve bigint := 0;
  v_existing_overwrite_bytes bigint := 0;
  v_reservation_id uuid;
  v_now timestamptz := timezone('utc', now());
  v_expires timestamptz;
BEGIN
  IF p_owner_id IS NULL OR p_operation_id IS NULL OR p_reserved_bytes IS NULL OR p_reserved_bytes <= 0 THEN
    RAISE EXCEPTION 'Invalid reservation parameters' USING ERRCODE = '22023';
  END IF;

  IF p_object_path IS NULL OR p_object_path NOT LIKE ('users/' || p_owner_id::text || '/%') THEN
    RAISE EXCEPTION 'Object path must belong to owner' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(7786277, 1);

  -- Idempotency: nếu operation đã có reservation còn hiệu lực thì trả lại luôn
  SELECT id, expires_at INTO v_reservation_id, v_expires
  FROM public.storage_quota_reservations
  WHERE operation_id = p_operation_id
    AND owner_id = p_owner_id
    AND status IN ('reserved', 'uploading')
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object('allowed', true, 'reservationId', v_reservation_id, 'expiresAt', v_expires, 'idempotent', true);
  END IF;

  -- Chuyển reservation quá hạn sang `reconciliation_required` (KHÔNG tự động giải phóng dung lượng!)
  UPDATE public.storage_quota_reservations
  SET status = 'reconciliation_required', updated_at = v_now
  WHERE status IN ('reserved', 'uploading')
    AND expires_at <= v_now;

  SELECT * INTO v_cfg FROM public.storage_system_config WHERE id = 1;
  IF NOT FOUND THEN
    INSERT INTO public.storage_system_config (id) VALUES (1) RETURNING * INTO v_cfg;
  END IF;

  SELECT COALESCE(p.role, 'member'), COALESCE(p.is_active, true), p.storage_quota_bytes
    INTO v_role, v_is_active, v_custom_quota
  FROM public.profiles p
  WHERE p.id = p_owner_id;

  IF NOT v_is_active THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'account_disabled');
  END IF;

  v_user_quota := COALESCE(
    v_custom_quota,
    CASE v_role
      WHEN 'admin' THEN v_cfg.admin_quota_bytes
      WHEN 'moderator' THEN v_cfg.moderator_quota_bytes
      ELSE v_cfg.member_quota_bytes
    END
  );

  SELECT COALESCE(actual_size_bytes, 0) INTO v_existing_overwrite_bytes
  FROM public.storage_objects
  WHERE owner_id = p_owner_id
    AND storage_provider = p_storage_provider
    AND bucket = p_bucket
    AND object_path = p_object_path
    AND lifecycle_status IN ('active', 'pending_cleanup', 'pending_delete', 'deleting')
  LIMIT 1;

  SELECT COALESCE(SUM(actual_size_bytes), 0)::bigint INTO v_user_active
  FROM public.storage_objects
  WHERE owner_id = p_owner_id
    AND lifecycle_status IN ('active', 'pending_cleanup', 'pending_delete', 'deleting', 'uploaded');

  SELECT COALESCE(SUM(reserved_bytes), 0)::bigint INTO v_user_reserved
  FROM public.storage_quota_reservations
  WHERE owner_id = p_owner_id
    AND status IN ('reserved', 'uploading', 'reconciliation_required');

  SELECT COALESCE(SUM(actual_size_bytes), 0)::bigint INTO v_global_active
  FROM public.storage_objects
  WHERE lifecycle_status IN ('active', 'pending_cleanup', 'pending_delete', 'deleting', 'uploaded');

  SELECT COALESCE(SUM(reserved_bytes), 0)::bigint INTO v_global_reserved
  FROM public.storage_quota_reservations
  WHERE status IN ('reserved', 'uploading', 'reconciliation_required');

  IF GREATEST(0, v_user_active - v_existing_overwrite_bytes) + v_user_reserved + p_reserved_bytes > v_user_quota THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'user_quota_exceeded', 'userUsedBytes', v_user_active, 'userReservedBytes', v_user_reserved, 'userQuotaBytes', v_user_quota);
  END IF;

  IF GREATEST(0, v_global_active - v_existing_overwrite_bytes) + v_global_reserved + p_reserved_bytes > v_cfg.global_quota_bytes THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'global_quota_exceeded', 'globalUsedBytes', v_global_active, 'globalReservedBytes', v_global_reserved, 'globalQuotaBytes', v_cfg.global_quota_bytes);
  END IF;

  -- Kiểm tra hạn mức ở tầng provider/bucket nếu đã cấu hình
  SELECT spc.capacity_bytes, spc.safety_reserve_bytes
    INTO v_provider_cap, v_provider_reserve
  FROM public.storage_provider_configs spc
  WHERE spc.storage_provider = p_storage_provider
    AND spc.bucket = p_bucket;

  IF FOUND AND v_provider_cap IS NOT NULL THEN
    SELECT COALESCE(SUM(actual_size_bytes), 0)::bigint INTO v_provider_used
    FROM public.storage_objects
    WHERE storage_provider = p_storage_provider
      AND bucket = p_bucket
      AND lifecycle_status IN ('active', 'pending_cleanup', 'pending_delete', 'deleting', 'uploaded');
    IF GREATEST(0, v_provider_used - v_existing_overwrite_bytes) + p_reserved_bytes > GREATEST(0, v_provider_cap - COALESCE(v_provider_reserve, 0)) THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'provider_quota_exceeded');
    END IF;
  END IF;

  v_expires := v_now + make_interval(secs => v_cfg.reservation_ttl_seconds);

  INSERT INTO public.storage_quota_reservations (
    owner_id,
    operation_id,
    reserved_bytes,
    file_category,
    storage_provider,
    bucket,
    object_path,
    status,
    expires_at
  )
  VALUES (
    p_owner_id,
    p_operation_id,
    p_reserved_bytes,
    p_file_category,
    p_storage_provider,
    p_bucket,
    p_object_path,
    'reserved',
    v_expires
  )
  RETURNING id INTO v_reservation_id;

  INSERT INTO public.storage_events (
    operation_id,
    owner_id,
    storage_provider,
    bucket,
    object_path,
    event_type,
    byte_delta,
    metadata
  )
  VALUES (
    p_operation_id,
    p_owner_id,
    p_storage_provider,
    p_bucket,
    p_object_path,
    'reservation_created',
    p_reserved_bytes,
    jsonb_build_object('reservationId', v_reservation_id, 'fileCategory', p_file_category)
  );

  RETURN jsonb_build_object(
    'allowed', true,
    'reservationId', v_reservation_id,
    'expiresAt', v_expires,
    'userUsedBytes', v_user_active,
    'userReservedBytes', v_user_reserved + p_reserved_bytes,
    'userQuotaBytes', v_user_quota,
    'globalUsedBytes', v_global_active,
    'globalReservedBytes', v_global_reserved + p_reserved_bytes,
    'globalQuotaBytes', v_cfg.global_quota_bytes
  );
END;
$$;

REVOKE ALL ON FUNCTION public.svc_reserve_storage_quota(uuid, uuid, bigint, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.svc_reserve_storage_quota(uuid, uuid, bigint, text, text, text, text) TO service_role;

-- 12. RPC nội bộ `svc_commit_storage_reservation` (kiểm tra khớp tuyệt đối với reservation gốc!)
CREATE OR REPLACE FUNCTION public.svc_commit_storage_reservation(
  p_owner_id uuid,
  p_reservation_id uuid,
  p_operation_id uuid,
  p_storage_provider text,
  p_bucket text,
  p_object_path text,
  p_file_category text,
  p_mime_type text,
  p_actual_size_bytes bigint,
  p_original_size_bytes bigint,
  p_checksum_sha256 text DEFAULT NULL,
  p_source_sha256 text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_res public.storage_quota_reservations%ROWTYPE;
  v_obj_id uuid;
  v_ratio numeric(10, 4);
BEGIN
  PERFORM pg_advisory_xact_lock(7786277, 1);

  SELECT * INTO v_res
  FROM public.storage_quota_reservations
  WHERE id = p_reservation_id
    AND owner_id = p_owner_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_res.operation_id IS DISTINCT FROM p_operation_id
     OR v_res.storage_provider IS DISTINCT FROM p_storage_provider
     OR v_res.bucket IS DISTINCT FROM p_bucket
     OR v_res.object_path IS DISTINCT FROM p_object_path
     OR v_res.file_category IS DISTINCT FROM p_file_category THEN
    RAISE EXCEPTION 'Reservation metadata mismatch' USING ERRCODE = '42501';
  END IF;

  IF v_res.status NOT IN ('reserved', 'uploading', 'reconciliation_required') THEN
    RAISE EXCEPTION 'Reservation is no longer committable (%)', v_res.status USING ERRCODE = 'P0001';
  END IF;

  IF p_actual_size_bytes <= 0 OR p_actual_size_bytes > v_res.reserved_bytes THEN
    RAISE EXCEPTION 'Invalid actual_size_bytes' USING ERRCODE = '22023';
  END IF;

  v_ratio := ROUND((p_actual_size_bytes::numeric / GREATEST(COALESCE(p_original_size_bytes, p_actual_size_bytes), 1)::numeric), 4);

  INSERT INTO public.storage_objects (
    owner_id,
    storage_provider,
    bucket,
    object_path,
    file_category,
    mime_type,
    actual_size_bytes,
    original_size_bytes,
    compression_ratio,
    checksum_sha256,
    source_sha256,
    lifecycle_status
  )
  VALUES (
    p_owner_id,
    p_storage_provider,
    p_bucket,
    p_object_path,
    p_file_category,
    COALESCE(NULLIF(trim(p_mime_type), ''), 'application/octet-stream'),
    p_actual_size_bytes,
    GREATEST(COALESCE(p_original_size_bytes, p_actual_size_bytes), p_actual_size_bytes),
    v_ratio,
    NULLIF(trim(COALESCE(p_checksum_sha256, '')), ''),
    NULLIF(trim(COALESCE(p_source_sha256, '')), ''),
    'active'
  )
  ON CONFLICT (storage_provider, bucket, object_path) DO UPDATE
  SET
    owner_id = EXCLUDED.owner_id,
    file_category = EXCLUDED.file_category,
    mime_type = EXCLUDED.mime_type,
    actual_size_bytes = EXCLUDED.actual_size_bytes,
    original_size_bytes = EXCLUDED.original_size_bytes,
    compression_ratio = EXCLUDED.compression_ratio,
    checksum_sha256 = COALESCE(EXCLUDED.checksum_sha256, public.storage_objects.checksum_sha256),
    source_sha256 = COALESCE(EXCLUDED.source_sha256, public.storage_objects.source_sha256),
    lifecycle_status = 'active',
    updated_at = timezone('utc', now())
  RETURNING id INTO v_obj_id;

  UPDATE public.storage_quota_reservations
  SET status = 'committed', updated_at = timezone('utc', now())
  WHERE id = p_reservation_id;

  INSERT INTO public.storage_events (
    operation_id,
    object_id,
    owner_id,
    storage_provider,
    bucket,
    object_path,
    event_type,
    byte_delta,
    metadata
  )
  VALUES (
    p_operation_id,
    v_obj_id,
    p_owner_id,
    p_storage_provider,
    p_bucket,
    p_object_path,
    'reservation_committed',
    p_actual_size_bytes,
    jsonb_build_object('originalBytes', p_original_size_bytes, 'reservationId', p_reservation_id)
  );

  RETURN jsonb_build_object('committed', true, 'storageObjectId', v_obj_id);
END;
$$;

REVOKE ALL ON FUNCTION public.svc_commit_storage_reservation(uuid, uuid, uuid, text, text, text, text, text, bigint, bigint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.svc_commit_storage_reservation(uuid, uuid, uuid, text, text, text, text, text, bigint, bigint, text, text) TO service_role;

NOTIFY pgrst, 'reload schema';
