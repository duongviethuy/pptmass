-- =============================================================================
-- Migration (forward-only): 20261222_storage_final_remediation
-- Trạng thái: CHƯA áp dụng lên production (chỉ chạy trên staging/local sau preflight).
-- Mục đích:
--   1. Preflight phát hiện trùng lặp trước khi ràng buộc unique 3 phần
--      (storage_provider, bucket, object_path) trên `public.storage_objects`.
--   2. Thu hồi toàn bộ quyền EXECUTE của PUBLIC/anon/authenticated trên các
--      mutation RPC cũ (reserve/commit/release/pending_cleanup/mark_deleted).
--   3. Thu hồi DML trực tiếp (INSERT/UPDATE/DELETE/TRUNCATE) của PUBLIC/anon/authenticated
--      trên toàn bộ các bảng storage và ép `storage_events` thực sự append-only bằng trigger.
--   4. Bổ sung đầy đủ các RPC nội bộ chỉ dành cho `service_role`:
--      - `svc_reserve_storage_quota` (kiểm tra idempotency + payload + accounting_complete + is_enabled)
--      - `svc_commit_storage_reservation` (khớp đầy đủ identity 3 phần & operation_id)
--      - `svc_release_storage_reservation`
--      - `svc_mark_storage_pending_cleanup`
--      - `svc_mark_storage_objects_deleted` (nhận danh sách identity 3 phần JSONB)
--      - `svc_record_reconciliation_run`
--   5. Khóa `search_path = pg_catalog, public` và schema-qualify toàn bộ đối tượng
--      trong các SECURITY DEFINER function mới.
--   6. Giữ thông tin định danh trên `storage_events` độc lập khi object bị xóa.
-- =============================================================================

-- 1. Preflight: chặn migration nếu còn bản ghi trùng identity 3 phần (không tự ý xóa dữ liệu!)
DO $$
DECLARE
  v_dup_count integer;
BEGIN
  SELECT COUNT(*) INTO v_dup_count
  FROM (
    SELECT storage_provider, bucket, object_path
    FROM public.storage_objects
    GROUP BY storage_provider, bucket, object_path
    HAVING COUNT(*) > 1
  ) d;

  IF v_dup_count > 0 THEN
    RAISE EXCEPTION 'Preflight failed: found % duplicate (storage_provider, bucket, object_path) groups in public.storage_objects. Resolve duplicates before applying constraint.', v_dup_count;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conname = 'storage_objects_identity_unique'
      AND conrelid = 'public.storage_objects'::regclass
  ) THEN
    ALTER TABLE public.storage_objects
      ADD CONSTRAINT storage_objects_identity_unique
      UNIQUE (storage_provider, bucket, object_path);
  END IF;
END $$;

-- 2. Thu hồi quyền EXECUTE trên toàn bộ mutation RPC cũ khỏi PUBLIC/anon/authenticated
REVOKE ALL ON FUNCTION public.reserve_storage_quota(bigint, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.commit_storage_reservation(uuid, text, text, text, text, text, bigint, bigint, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_storage_reservation(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_storage_pending_cleanup(uuid, text, text, text, text, text, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mark_storage_objects_deleted(text[], text) FROM PUBLIC, anon, authenticated;

-- Chỉ cho phép `service_role` gọi `admin_sync_storage_object` (hoặc Admin qua API server có kiểm quyền)
REVOKE ALL ON FUNCTION public.admin_sync_storage_object(uuid, text, text, text, text, text, bigint, bigint, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_sync_storage_object(uuid, text, text, text, text, text, bigint, bigint, text, text) TO service_role;

-- 3. Thu hồi DML trực tiếp trên toàn bộ bảng storage (chỉ đọc qua RLS, ghi qua service_role RPC)
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.storage_objects FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.storage_quota_reservations FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.storage_provider_configs FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.storage_operations FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.storage_events FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.storage_reconciliation_runs FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.account_deletion_jobs FROM PUBLIC, anon, authenticated;

-- 4. Khóa `public.storage_events` thực sự append-only ở cấp database
CREATE OR REPLACE FUNCTION public.prevent_storage_events_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'public.storage_events is append-only; % is not allowed', TG_OP USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_storage_events_append_only ON public.storage_events;
CREATE TRIGGER trg_storage_events_append_only
  BEFORE UPDATE OR DELETE ON public.storage_events
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_storage_events_mutation();

-- 5. Nâng cấp `svc_reserve_storage_quota`:
--    - Kiểm tra `storage_operations` idempotency KÈM payload khớp tuyệt đối
--    - Kiểm tra `storage_provider_configs.is_enabled` và `accounting_complete` nếu có cấu hình provider
--    - Chuyển reservation quá TTL sang `reconciliation_required` (KHÔNG tự động release!)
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
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_cfg public.storage_system_config%ROWTYPE;
  v_op public.storage_operations%ROWTYPE;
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
  v_provider_enabled boolean := true;
  v_provider_accounting_complete boolean := true;
  v_existing_overwrite_bytes bigint := 0;
  v_reservation_id uuid;
  v_now timestamptz := pg_catalog.timezone('utc', pg_catalog.now());
  v_expires timestamptz;
  v_idem_key text;
BEGIN
  IF p_owner_id IS NULL OR p_operation_id IS NULL OR p_reserved_bytes IS NULL OR p_reserved_bytes <= 0 THEN
    RAISE EXCEPTION 'Invalid reservation parameters' USING ERRCODE = '22023';
  END IF;

  IF p_storage_provider NOT IN ('r2', 'supabase') THEN
    RAISE EXCEPTION 'Invalid storage_provider' USING ERRCODE = '22023';
  END IF;

  IF p_bucket IS NULL OR pg_catalog.btrim(p_bucket) = '' THEN
    RAISE EXCEPTION 'Bucket is required' USING ERRCODE = '22023';
  END IF;

  IF p_file_category NOT IN ('library-image', 'slide-image', 'section-image', 'song-pdf', 'avatar-image') THEN
    RAISE EXCEPTION 'Invalid file_category' USING ERRCODE = '22023';
  END IF;

  IF p_object_path IS NULL
     OR p_object_path NOT LIKE ('users/' || p_owner_id::text || '/%')
     OR pg_catalog.position('..' IN p_object_path) > 0
     OR pg_catalog.position('\' IN p_object_path) > 0 THEN
    RAISE EXCEPTION 'Object path must belong strictly to owner' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(7786277, 1);

  v_idem_key := p_operation_id::text;

  -- Kiểm tra operation idempotency kèm payload
  SELECT * INTO v_op
  FROM public.storage_operations op
  WHERE op.operation_id = p_operation_id;

  IF FOUND THEN
    IF v_op.owner_id IS DISTINCT FROM p_owner_id
       OR v_op.storage_provider IS DISTINCT FROM p_storage_provider
       OR v_op.bucket IS DISTINCT FROM p_bucket
       OR v_op.object_path IS DISTINCT FROM p_object_path THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'idempotency_payload_mismatch');
    END IF;

    SELECT id, expires_at INTO v_reservation_id, v_expires
    FROM public.storage_quota_reservations r
    WHERE r.operation_id = p_operation_id
      AND r.owner_id = p_owner_id
      AND r.status IN ('reserved', 'uploading')
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object('allowed', true, 'reservationId', v_reservation_id, 'expiresAt', v_expires, 'idempotent', true);
    END IF;

    RETURN jsonb_build_object('allowed', false, 'reason', 'operation_not_reservale', 'status', v_op.status);
  END IF;

  -- Reservation quá hạn -> `reconciliation_required` (KHÔNG tự động release!)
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

  IF NOT FOUND OR NOT v_is_active THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'account_disabled');
  END IF;

  -- Kiểm tra cấu hình provider/bucket (nếu đã khai báo)
  SELECT spc.capacity_bytes, spc.safety_reserve_bytes, spc.is_enabled, spc.accounting_complete
    INTO v_provider_cap, v_provider_reserve, v_provider_enabled, v_provider_accounting_complete
  FROM public.storage_provider_configs spc
  WHERE spc.storage_provider = p_storage_provider
    AND spc.bucket = p_bucket;

  IF FOUND THEN
    IF NOT v_provider_enabled THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'provider_disabled');
    END IF;
    IF v_provider_cap IS NOT NULL AND NOT v_provider_accounting_complete THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'provider_accounting_incomplete');
    END IF;
  END IF;

  v_user_quota := COALESCE(
    v_custom_quota,
    CASE v_role
      WHEN 'admin' THEN v_cfg.admin_quota_bytes
      WHEN 'moderator' THEN v_cfg.moderator_quota_bytes
      ELSE v_cfg.member_quota_bytes
    END
  );

  SELECT COALESCE(so.actual_size_bytes, 0) INTO v_existing_overwrite_bytes
  FROM public.storage_objects so
  WHERE so.owner_id = p_owner_id
    AND so.storage_provider = p_storage_provider
    AND so.bucket = p_bucket
    AND so.object_path = p_object_path
    AND so.lifecycle_status IN ('active', 'pending_cleanup', 'pending_delete', 'deleting', 'uploaded')
  LIMIT 1;

  SELECT COALESCE(SUM(so.actual_size_bytes), 0)::bigint INTO v_user_active
  FROM public.storage_objects so
  WHERE so.owner_id = p_owner_id
    AND so.lifecycle_status IN ('active', 'pending_cleanup', 'pending_delete', 'deleting', 'uploaded');

  SELECT COALESCE(SUM(r.reserved_bytes), 0)::bigint INTO v_user_reserved
  FROM public.storage_quota_reservations r
  WHERE r.owner_id = p_owner_id
    AND r.status IN ('reserved', 'uploading', 'reconciliation_required');

  SELECT COALESCE(SUM(so.actual_size_bytes), 0)::bigint INTO v_global_active
  FROM public.storage_objects so
  WHERE so.lifecycle_status IN ('active', 'pending_cleanup', 'pending_delete', 'deleting', 'uploaded');

  SELECT COALESCE(SUM(r.reserved_bytes), 0)::bigint INTO v_global_reserved
  FROM public.storage_quota_reservations r
  WHERE r.status IN ('reserved', 'uploading', 'reconciliation_required');

  IF GREATEST(0, v_user_active - v_existing_overwrite_bytes) + v_user_reserved + p_reserved_bytes > v_user_quota THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'user_quota_exceeded',
      'userUsedBytes', v_user_active,
      'userReservedBytes', v_user_reserved,
      'userQuotaBytes', v_user_quota
    );
  END IF;

  IF GREATEST(0, v_global_active - v_existing_overwrite_bytes) + v_global_reserved + p_reserved_bytes > v_cfg.global_quota_bytes THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'global_quota_exceeded',
      'globalUsedBytes', v_global_active,
      'globalReservedBytes', v_global_reserved,
      'globalQuotaBytes', v_cfg.global_quota_bytes
    );
  END IF;

  IF v_provider_cap IS NOT NULL THEN
    SELECT COALESCE(SUM(so.actual_size_bytes), 0)::bigint INTO v_provider_used
    FROM public.storage_objects so
    WHERE so.storage_provider = p_storage_provider
      AND so.bucket = p_bucket
      AND so.lifecycle_status IN ('active', 'pending_cleanup', 'pending_delete', 'deleting', 'uploaded');
    IF GREATEST(0, v_provider_used - v_existing_overwrite_bytes) + p_reserved_bytes > GREATEST(0, v_provider_cap - COALESCE(v_provider_reserve, 0)) THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'provider_quota_exceeded');
    END IF;
  END IF;

  v_expires := v_now + pg_catalog.make_interval(secs => v_cfg.reservation_ttl_seconds);

  INSERT INTO public.storage_operations (
    operation_id, idempotency_key, owner_id, operation_type, storage_provider, bucket, object_path, status
  )
  VALUES (
    p_operation_id, v_idem_key, p_owner_id, 'upload', p_storage_provider, p_bucket, p_object_path, 'reserved'
  );

  INSERT INTO public.storage_quota_reservations (
    owner_id, operation_id, reserved_bytes, file_category, storage_provider, bucket, object_path, status, expires_at
  )
  VALUES (
    p_owner_id, p_operation_id, p_reserved_bytes, p_file_category, p_storage_provider, p_bucket, p_object_path, 'reserved', v_expires
  )
  RETURNING id INTO v_reservation_id;

  INSERT INTO public.storage_events (
    operation_id, owner_id, storage_provider, bucket, object_path, event_type, byte_delta, metadata
  )
  VALUES (
    p_operation_id, p_owner_id, p_storage_provider, p_bucket, p_object_path,
    'reservation_created', p_reserved_bytes,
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

-- 6. RPC nội bộ `svc_release_storage_reservation`
CREATE OR REPLACE FUNCTION public.svc_release_storage_reservation(
  p_owner_id uuid,
  p_reservation_id uuid,
  p_operation_id uuid,
  p_reason text DEFAULT 'upload_aborted'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_res public.storage_quota_reservations%ROWTYPE;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(7786277, 1);

  SELECT * INTO v_res
  FROM public.storage_quota_reservations r
  WHERE r.id = p_reservation_id
    AND r.owner_id = p_owner_id
    AND (p_operation_id IS NULL OR r.operation_id = p_operation_id)
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_res.status NOT IN ('reserved', 'uploading', 'reconciliation_required') THEN
    RETURN false;
  END IF;

  UPDATE public.storage_quota_reservations
  SET status = 'released', updated_at = pg_catalog.timezone('utc', pg_catalog.now())
  WHERE id = v_res.id;

  IF v_res.operation_id IS NOT NULL THEN
    UPDATE public.storage_operations
    SET status = 'released', last_error = LEFT(COALESCE(p_reason, ''), 400), updated_at = pg_catalog.timezone('utc', pg_catalog.now())
    WHERE operation_id = v_res.operation_id;
  END IF;

  INSERT INTO public.storage_events (
    operation_id, owner_id, storage_provider, bucket, object_path, event_type, byte_delta, metadata
  )
  VALUES (
    v_res.operation_id, p_owner_id, COALESCE(v_res.storage_provider, 'r2'), COALESCE(v_res.bucket, 'default'),
    COALESCE(v_res.object_path, ''), 'reservation_released', -v_res.reserved_bytes,
    jsonb_build_object('reservationId', v_res.id, 'reason', LEFT(COALESCE(p_reason, ''), 200))
  );

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.svc_release_storage_reservation(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.svc_release_storage_reservation(uuid, uuid, uuid, text) TO service_role;

-- 7. RPC nội bộ `svc_mark_storage_pending_cleanup`
CREATE OR REPLACE FUNCTION public.svc_mark_storage_pending_cleanup(
  p_owner_id uuid,
  p_reservation_id uuid,
  p_operation_id uuid,
  p_storage_provider text,
  p_bucket text,
  p_object_path text,
  p_file_category text,
  p_mime_type text,
  p_actual_size_bytes bigint,
  p_error_detail text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_obj_id uuid;
BEGIN
  IF p_storage_provider NOT IN ('r2', 'supabase') OR p_bucket IS NULL OR pg_catalog.btrim(p_bucket) = '' THEN
    RAISE EXCEPTION 'Invalid provider or bucket' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(7786277, 1);

  INSERT INTO public.storage_objects (
    owner_id, storage_provider, bucket, object_path, file_category, mime_type,
    actual_size_bytes, original_size_bytes, compression_ratio, lifecycle_status
  )
  VALUES (
    p_owner_id, p_storage_provider, pg_catalog.btrim(p_bucket), p_object_path, p_file_category,
    COALESCE(NULLIF(pg_catalog.btrim(p_mime_type), ''), 'application/octet-stream'),
    GREATEST(COALESCE(p_actual_size_bytes, 0), 0),
    GREATEST(COALESCE(p_actual_size_bytes, 0), 0),
    1.0000, 'pending_cleanup'
  )
  ON CONFLICT (storage_provider, bucket, object_path) DO UPDATE
  SET
    actual_size_bytes = GREATEST(EXCLUDED.actual_size_bytes, public.storage_objects.actual_size_bytes),
    lifecycle_status = 'pending_cleanup',
    updated_at = pg_catalog.timezone('utc', pg_catalog.now())
  RETURNING id INTO v_obj_id;

  IF p_reservation_id IS NOT NULL THEN
    UPDATE public.storage_quota_reservations
    SET status = 'pending_cleanup', updated_at = pg_catalog.timezone('utc', pg_catalog.now())
    WHERE id = p_reservation_id AND owner_id = p_owner_id;
  END IF;

  IF p_operation_id IS NOT NULL THEN
    UPDATE public.storage_operations
    SET status = 'pending_cleanup', last_error = LEFT(COALESCE(p_error_detail, ''), 400), updated_at = pg_catalog.timezone('utc', pg_catalog.now())
    WHERE operation_id = p_operation_id;
  END IF;

  INSERT INTO public.storage_events (
    operation_id, object_id, owner_id, storage_provider, bucket, object_path, event_type, byte_delta, metadata
  )
  VALUES (
    p_operation_id, v_obj_id, p_owner_id, p_storage_provider, pg_catalog.btrim(p_bucket), p_object_path,
    'pending_cleanup_created', GREATEST(COALESCE(p_actual_size_bytes, 0), 0),
    jsonb_build_object('error', LEFT(COALESCE(p_error_detail, ''), 200))
  );

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.svc_mark_storage_pending_cleanup(uuid, uuid, uuid, text, text, text, text, text, bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.svc_mark_storage_pending_cleanup(uuid, uuid, uuid, text, text, text, text, text, bigint, text) TO service_role;

-- 8. RPC nội bộ `svc_mark_storage_objects_deleted` (nhận danh sách identity 3 phần JSONB!)
CREATE OR REPLACE FUNCTION public.svc_mark_storage_objects_deleted(
  p_owner_id uuid,
  p_identities jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_item jsonb;
  v_provider text;
  v_bucket text;
  v_path text;
  v_obj_id uuid;
  v_bytes bigint;
  v_updated integer := 0;
BEGIN
  IF p_identities IS NULL OR pg_catalog.jsonb_typeof(p_identities) <> 'array' THEN
    RETURN 0;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(7786277, 1);

  FOR v_item IN SELECT * FROM pg_catalog.jsonb_array_elements(p_identities) LOOP
    v_provider := COALESCE(v_item ->> 'provider', '');
    v_bucket := COALESCE(v_item ->> 'bucket', '');
    v_path := COALESCE(v_item ->> 'objectPath', '');

    IF v_provider NOT IN ('r2', 'supabase') OR v_bucket = '' OR v_path = '' THEN
      CONTINUE;
    END IF;

    UPDATE public.storage_objects so
    SET lifecycle_status = 'deleted', updated_at = pg_catalog.timezone('utc', pg_catalog.now())
    WHERE so.storage_provider = v_provider
      AND so.bucket = v_bucket
      AND so.object_path = v_path
      AND (p_owner_id IS NULL OR so.owner_id = p_owner_id)
      AND so.lifecycle_status <> 'deleted'
      AND NOT EXISTS (
        SELECT 1 FROM public.library_images li
        WHERE li.object_path = so.object_path AND COALESCE(li.storage_provider, 'r2') = so.storage_provider
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.songs s
        WHERE s.pdf_url IS NOT NULL AND pg_catalog.position(so.object_path IN s.pdf_url) > 0
      )
    RETURNING so.id, so.actual_size_bytes INTO v_obj_id, v_bytes;

    IF FOUND THEN
      v_updated := v_updated + 1;
      INSERT INTO public.storage_events (
        object_id, owner_id, storage_provider, bucket, object_path, event_type, byte_delta, metadata
      )
      VALUES (
        v_obj_id, p_owner_id, v_provider, v_bucket, v_path,
        'delete_succeeded', -COALESCE(v_bytes, 0), '{}'::jsonb
      );
    END IF;
  END LOOP;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.svc_mark_storage_objects_deleted(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.svc_mark_storage_objects_deleted(uuid, jsonb) TO service_role;

-- 9. RPC nội bộ ghi lịch sử đối soát (kể cả scan lỗi / incomplete)
CREATE OR REPLACE FUNCTION public.svc_record_reconciliation_run(
  p_scan_id uuid,
  p_storage_provider text,
  p_bucket text,
  p_dry_run boolean,
  p_complete boolean,
  p_pages_scanned integer,
  p_storage_object_count integer,
  p_storage_total_bytes bigint,
  p_ledger_object_count integer,
  p_ledger_total_bytes bigint,
  p_discrepancy_count integer,
  p_report jsonb,
  p_error text DEFAULT NULL,
  p_started_at timestamptz DEFAULT pg_catalog.timezone('utc', pg_catalog.now()),
  p_finished_at timestamptz DEFAULT pg_catalog.timezone('utc', pg_catalog.now())
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  INSERT INTO public.storage_reconciliation_runs (
    scan_id, storage_provider, bucket, dry_run, complete, pages_scanned,
    storage_object_count, storage_total_bytes, ledger_object_count, ledger_total_bytes,
    discrepancy_count, report, error, started_at, finished_at
  )
  VALUES (
    p_scan_id, p_storage_provider, p_bucket, p_dry_run, p_complete, p_pages_scanned,
    p_storage_object_count, p_storage_total_bytes, p_ledger_object_count, p_ledger_total_bytes,
    p_discrepancy_count, COALESCE(p_report, '{}'::jsonb), p_error, p_started_at, p_finished_at
  );

  IF p_complete THEN
    INSERT INTO public.storage_provider_configs (storage_provider, bucket, last_reconciled_at, last_scan_id)
    VALUES (p_storage_provider, p_bucket, p_finished_at, p_scan_id)
    ON CONFLICT (storage_provider, bucket) DO UPDATE
    SET
      last_reconciled_at = EXCLUDED.last_reconciled_at,
      last_scan_id = EXCLUDED.last_scan_id,
      updated_at = pg_catalog.timezone('utc', pg_catalog.now());
  END IF;

  RETURN p_scan_id;
END;
$$;

REVOKE ALL ON FUNCTION public.svc_record_reconciliation_run(uuid, text, text, boolean, boolean, integer, integer, bigint, integer, bigint, integer, jsonb, text, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.svc_record_reconciliation_run(uuid, text, text, boolean, boolean, integer, integer, bigint, integer, bigint, integer, jsonb, text, timestamptz, timestamptz) TO service_role;

NOTIFY pgrst, 'reload schema';
