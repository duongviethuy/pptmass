-- =============================================================================
-- Migration: 20261221_storage_accounting_and_quota
-- Mục đích:
--   1. Tạo bảng cấu hình hạn mức lưu trữ 2 tầng `public.storage_system_config`
--      (Global Quota + Per-Role Default Quota + Ngưỡng cảnh báo 70/85/95%).
--   2. Bổ sung cột `storage_quota_bytes` trên `public.profiles` (Admin tùy chỉnh
--      hạn mức riêng cho từng người dùng; RLS khóa chặt không cho user tự sửa).
--   3. Bổ sung cột `original_size_bytes` và `checksum_sha256` trên `public.library_images`.
--   4. Tạo sổ cái đối soát tài sản lưu trữ `public.storage_objects` (hỗ trợ cả
--      Cloudflare R2 và Supabase Storage) cùng bảng đặt chỗ nguyên tử
--      `public.storage_quota_reservations`.
--   5. Cung cấp hệ thống RPC nguyên tử (sử dụng `pg_advisory_xact_lock`) cho
--      `reserve` -> `commit` / `release` / `pending_cleanup` / `mark_deleted`,
--      quản trị quota và đối soát kho lưu trữ.
--   6. Nâng cấp `admin_list_users` & `admin_query_users` đọc dung lượng tức thì từ sổ cái.
--
-- Kế hoạch Rollback (chỉ chạy thủ công khi cần hoàn tác toàn bộ tính năng quota):
--   DROP FUNCTION IF EXISTS public.admin_sync_storage_object(uuid, text, text, text, text, text, bigint, bigint, text, text);
--   DROP FUNCTION IF EXISTS public.admin_update_storage_config(bigint, bigint, bigint, bigint, integer, integer, integer);
--   DROP FUNCTION IF EXISTS public.admin_set_user_storage_quota(uuid, bigint);
--   DROP FUNCTION IF EXISTS public.mark_storage_objects_deleted(text[], text);
--   DROP FUNCTION IF EXISTS public.mark_storage_pending_cleanup(uuid, text, text, text, text, text, bigint);
--   DROP FUNCTION IF EXISTS public.release_storage_reservation(uuid);
--   DROP FUNCTION IF EXISTS public.commit_storage_reservation(uuid, text, text, text, text, text, bigint, bigint, text, text);
--   DROP FUNCTION IF EXISTS public.reserve_storage_quota(bigint, text, text, text);
--   DROP FUNCTION IF EXISTS public.get_storage_quota_snapshot(uuid);
--   DROP TABLE IF EXISTS public.storage_quota_reservations;
--   DROP TABLE IF EXISTS public.storage_objects;
--   DROP TABLE IF EXISTS public.storage_system_config;
-- =============================================================================

-- 1. Bảng cấu hình hạn mức hệ thống (Singleton id = 1)
CREATE TABLE IF NOT EXISTS public.storage_system_config (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  global_quota_bytes bigint NOT NULL DEFAULT 5368709120 CHECK (global_quota_bytes >= 1048576),
  member_quota_bytes bigint NOT NULL DEFAULT 52428800 CHECK (member_quota_bytes >= 0),
  moderator_quota_bytes bigint NOT NULL DEFAULT 209715200 CHECK (moderator_quota_bytes >= 0),
  admin_quota_bytes bigint NOT NULL DEFAULT 524288000 CHECK (admin_quota_bytes >= 0),
  warn_soft_pct integer NOT NULL DEFAULT 70 CHECK (warn_soft_pct BETWEEN 10 AND 99),
  warn_medium_pct integer NOT NULL DEFAULT 85 CHECK (warn_medium_pct BETWEEN 10 AND 99),
  warn_critical_pct integer NOT NULL DEFAULT 95 CHECK (warn_critical_pct BETWEEN 10 AND 100),
  reservation_ttl_seconds integer NOT NULL DEFAULT 900 CHECK (reservation_ttl_seconds BETWEEN 60 AND 7200),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT storage_system_config_thresholds_order CHECK (
    warn_soft_pct < warn_medium_pct AND warn_medium_pct <= warn_critical_pct
  )
);

CREATE INDEX IF NOT EXISTS storage_system_config_updated_by_idx
  ON public.storage_system_config (updated_by);

INSERT INTO public.storage_system_config (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS set_storage_system_config_updated_at ON public.storage_system_config;
CREATE TRIGGER set_storage_system_config_updated_at
  BEFORE UPDATE ON public.storage_system_config
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.storage_system_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read storage config" ON public.storage_system_config;
CREATE POLICY "Authenticated users can read storage config"
  ON public.storage_system_config
  FOR SELECT
  TO authenticated
  USING (true);

-- 2. Hạn mức riêng từng người dùng trên `public.profiles` (NULL = kế thừa mặc định theo vai trò)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS storage_quota_bytes bigint
  CHECK (storage_quota_bytes IS NULL OR storage_quota_bytes >= 0);

-- Khóa chặt RLS trên `public.profiles` để người dùng không bao giờ tự nâng `storage_quota_bytes` từ client
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (
    ((select auth.uid()) = id)
    AND (role = 'member'::text)
    AND (is_active = true)
    AND (admin_note IS NULL)
    AND (storage_quota_bytes IS NULL)
  );

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK (
    ((select auth.uid()) = id)
    AND (role = (SELECT p.role FROM public.profiles p WHERE p.id = (select auth.uid())))
    AND (is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = (select auth.uid())))
    AND (NOT (admin_note IS DISTINCT FROM (SELECT p.admin_note FROM public.profiles p WHERE p.id = (select auth.uid()))))
    AND (NOT (storage_quota_bytes IS DISTINCT FROM (SELECT p.storage_quota_bytes FROM public.profiles p WHERE p.id = (select auth.uid()))))
  );

-- 3. Mở rộng `public.library_images` để lưu dung lượng gốc & mã băm SHA-256 phục vụ khử trùng lặp
ALTER TABLE public.library_images
  ADD COLUMN IF NOT EXISTS original_size_bytes bigint
  CHECK (original_size_bytes IS NULL OR original_size_bytes >= 0);

ALTER TABLE public.library_images
  ADD COLUMN IF NOT EXISTS checksum_sha256 text;

CREATE INDEX IF NOT EXISTS idx_library_images_owner_sha256
  ON public.library_images (owner_id, checksum_sha256)
  WHERE checksum_sha256 IS NOT NULL;

-- 4. Bảng sổ cái tài sản lưu trữ thống nhất (`public.storage_objects`)
CREATE TABLE IF NOT EXISTS public.storage_objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  storage_provider text NOT NULL CHECK (storage_provider IN ('r2', 'supabase')),
  bucket text NOT NULL,
  object_path text NOT NULL,
  file_category text NOT NULL CHECK (
    file_category IN ('library-image', 'slide-image', 'section-image', 'song-pdf', 'avatar-image')
  ),
  mime_type text NOT NULL,
  actual_size_bytes bigint NOT NULL CHECK (actual_size_bytes >= 0),
  original_size_bytes bigint NOT NULL CHECK (original_size_bytes >= 0),
  compression_ratio numeric(10, 4) NOT NULL DEFAULT 1.0000 CHECK (compression_ratio >= 0),
  checksum_sha256 text,
  source_sha256 text,
  lifecycle_status text NOT NULL DEFAULT 'active' CHECK (
    lifecycle_status IN ('active', 'pending_cleanup', 'deleted')
  ),
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT storage_objects_provider_path_unique UNIQUE (storage_provider, object_path)
);

CREATE INDEX IF NOT EXISTS idx_storage_objects_owner_status
  ON public.storage_objects (owner_id, lifecycle_status);

CREATE INDEX IF NOT EXISTS idx_storage_objects_owner_checksum
  ON public.storage_objects (owner_id, checksum_sha256)
  WHERE lifecycle_status = 'active' AND checksum_sha256 IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_storage_objects_owner_source_sha
  ON public.storage_objects (owner_id, source_sha256)
  WHERE lifecycle_status = 'active' AND source_sha256 IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_storage_objects_pending_cleanup
  ON public.storage_objects (updated_at ASC)
  WHERE lifecycle_status = 'pending_cleanup';

DROP TRIGGER IF EXISTS set_storage_objects_updated_at ON public.storage_objects;
CREATE TRIGGER set_storage_objects_updated_at
  BEFORE UPDATE ON public.storage_objects
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.storage_objects ENABLE ROW LEVEL SECURITY;

-- Chỉ cho phép đọc sổ cái của chính mình (hoặc Admin); CẤM ghi trực tiếp từ client (bắt buộc qua RPC kiểm định)
DROP POLICY IF EXISTS "Users can read own or admin storage objects" ON public.storage_objects;
CREATE POLICY "Users can read own or admin storage objects"
  ON public.storage_objects
  FOR SELECT
  TO authenticated
  USING ((owner_id = (select auth.uid())) OR public.is_admin());

-- 5. Bảng đặt chỗ hạn mức nguyên tử (`public.storage_quota_reservations`)
CREATE TABLE IF NOT EXISTS public.storage_quota_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reserved_bytes bigint NOT NULL CHECK (reserved_bytes > 0),
  file_category text NOT NULL CHECK (
    file_category IN ('library-image', 'slide-image', 'section-image', 'song-pdf', 'avatar-image')
  ),
  storage_provider text CHECK (storage_provider IS NULL OR storage_provider IN ('r2', 'supabase')),
  object_path text,
  status text NOT NULL DEFAULT 'reserved' CHECK (
    status IN ('reserved', 'committed', 'released', 'expired', 'pending_cleanup')
  ),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_storage_reservations_owner_active
  ON public.storage_quota_reservations (owner_id, expires_at)
  WHERE status = 'reserved';

CREATE INDEX IF NOT EXISTS idx_storage_reservations_active_exp
  ON public.storage_quota_reservations (expires_at)
  WHERE status = 'reserved';

DROP TRIGGER IF EXISTS set_storage_reservations_updated_at ON public.storage_quota_reservations;
CREATE TRIGGER set_storage_reservations_updated_at
  BEFORE UPDATE ON public.storage_quota_reservations
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

ALTER TABLE public.storage_quota_reservations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own or admin quota reservations" ON public.storage_quota_reservations;
CREATE POLICY "Users can read own or admin quota reservations"
  ON public.storage_quota_reservations
  FOR SELECT
  TO authenticated
  USING ((owner_id = (select auth.uid())) OR public.is_admin());

-- =============================================================================
-- 6. CÁC HÀM RPC QUẢN LÝ QUOTA NGUYÊN TỬ & SỔ CÁI
-- =============================================================================

-- 6a. Đọc ảnh chụp nhanh hạn mức & mức sử dụng của người dùng + hệ thống
CREATE OR REPLACE FUNCTION public.get_storage_quota_snapshot(
  p_target_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_target uuid;
  v_is_admin boolean := public.is_admin();
  v_cfg public.storage_system_config%ROWTYPE;
  v_role text := 'member';
  v_custom_quota bigint := NULL;
  v_effective_user_quota bigint;
  v_user_active bigint := 0;
  v_user_original bigint := 0;
  v_user_files bigint := 0;
  v_user_reserved bigint := 0;
  v_global_active bigint := 0;
  v_global_reserved bigint := 0;
  v_now timestamptz := timezone('utc', now());
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  v_target := COALESCE(p_target_user_id, v_caller);
  IF v_target <> v_caller AND NOT v_is_admin THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_cfg FROM public.storage_system_config WHERE id = 1;
  IF NOT FOUND THEN
    INSERT INTO public.storage_system_config (id) VALUES (1) RETURNING * INTO v_cfg;
  END IF;

  SELECT COALESCE(p.role, 'member'), p.storage_quota_bytes
    INTO v_role, v_custom_quota
  FROM public.profiles p
  WHERE p.id = v_target;

  v_effective_user_quota := COALESCE(
    v_custom_quota,
    CASE v_role
      WHEN 'admin' THEN v_cfg.admin_quota_bytes
      WHEN 'moderator' THEN v_cfg.moderator_quota_bytes
      ELSE v_cfg.member_quota_bytes
    END
  );

  SELECT
    COALESCE(SUM(actual_size_bytes), 0)::bigint,
    COALESCE(SUM(GREATEST(original_size_bytes, actual_size_bytes)), 0)::bigint,
    COUNT(*)::bigint
    INTO v_user_active, v_user_original, v_user_files
  FROM public.storage_objects
  WHERE owner_id = v_target
    AND lifecycle_status IN ('active', 'pending_cleanup');

  SELECT COALESCE(SUM(reserved_bytes), 0)::bigint
    INTO v_user_reserved
  FROM public.storage_quota_reservations
  WHERE owner_id = v_target
    AND status = 'reserved'
    AND expires_at > v_now;

  SELECT COALESCE(SUM(actual_size_bytes), 0)::bigint
    INTO v_global_active
  FROM public.storage_objects
  WHERE lifecycle_status IN ('active', 'pending_cleanup');

  SELECT COALESCE(SUM(reserved_bytes), 0)::bigint
    INTO v_global_reserved
  FROM public.storage_quota_reservations
  WHERE status = 'reserved'
    AND expires_at > v_now;

  RETURN jsonb_build_object(
    'userId', v_target,
    'role', COALESCE(v_role, 'member'),
    'userUsedBytes', v_user_active,
    'userReservedBytes', v_user_reserved,
    'userQuotaBytes', v_effective_user_quota,
    'userCustomQuotaBytes', v_custom_quota,
    'userOriginalBytes', v_user_original,
    'userSavedBytes', GREATEST(0, v_user_original - v_user_active),
    'userFilesCount', v_user_files,
    'globalUsedBytes', v_global_active,
    'globalReservedBytes', v_global_reserved,
    'globalQuotaBytes', v_cfg.global_quota_bytes,
    'memberQuotaBytes', v_cfg.member_quota_bytes,
    'moderatorQuotaBytes', v_cfg.moderator_quota_bytes,
    'adminQuotaBytes', v_cfg.admin_quota_bytes,
    'warnSoftPct', v_cfg.warn_soft_pct,
    'warnMediumPct', v_cfg.warn_medium_pct,
    'warnCriticalPct', v_cfg.warn_critical_pct
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_storage_quota_snapshot(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_storage_quota_snapshot(uuid) TO authenticated;

-- 6b. Đặt chỗ quota nguyên tử trước khi ghi lên R2 / Supabase Storage
CREATE OR REPLACE FUNCTION public.reserve_storage_quota(
  p_reserved_bytes bigint,
  p_file_category text,
  p_storage_provider text DEFAULT 'r2',
  p_object_path text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_cfg public.storage_system_config%ROWTYPE;
  v_role text := 'member';
  v_is_active boolean := true;
  v_custom_quota bigint := NULL;
  v_user_quota bigint;
  v_user_active bigint := 0;
  v_user_reserved bigint := 0;
  v_global_active bigint := 0;
  v_global_reserved bigint := 0;
  v_existing_overwrite_bytes bigint := 0;
  v_reservation_id uuid;
  v_now timestamptz := timezone('utc', now());
  v_expires timestamptz;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_reserved_bytes IS NULL OR p_reserved_bytes <= 0 THEN
    RAISE EXCEPTION 'Invalid reserved_bytes' USING ERRCODE = '22023';
  END IF;

  IF p_file_category NOT IN ('library-image', 'slide-image', 'section-image', 'song-pdf', 'avatar-image') THEN
    RAISE EXCEPTION 'Invalid file_category' USING ERRCODE = '22023';
  END IF;

  IF p_storage_provider IS NOT NULL AND p_storage_provider NOT IN ('r2', 'supabase') THEN
    RAISE EXCEPTION 'Invalid storage_provider' USING ERRCODE = '22023';
  END IF;

  IF p_object_path IS NOT NULL AND p_object_path NOT LIKE ('users/' || v_caller::text || '/%') THEN
    RAISE EXCEPTION 'Object path must belong to caller' USING ERRCODE = '42501';
  END IF;

  -- Khóa tuần tự hóa toàn cục ở mức giao dịch (< 1ms) chống race condition khi nhiều upload đồng thời
  PERFORM pg_advisory_xact_lock(7786277, 1);

  SELECT * INTO v_cfg FROM public.storage_system_config WHERE id = 1;
  IF NOT FOUND THEN
    INSERT INTO public.storage_system_config (id) VALUES (1) RETURNING * INTO v_cfg;
  END IF;

  -- Thu hồi tự động các đặt chỗ bị treo đã quá hạn TTL
  UPDATE public.storage_quota_reservations
  SET status = 'expired', updated_at = v_now
  WHERE status = 'reserved'
    AND expires_at <= v_now;

  SELECT COALESCE(p.role, 'member'), COALESCE(p.is_active, true), p.storage_quota_bytes
    INTO v_role, v_is_active, v_custom_quota
  FROM public.profiles p
  WHERE p.id = v_caller;

  IF NOT v_is_active THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'account_disabled',
      'userUsedBytes', 0,
      'userQuotaBytes', 0
    );
  END IF;

  v_user_quota := COALESCE(
    v_custom_quota,
    CASE v_role
      WHEN 'admin' THEN v_cfg.admin_quota_bytes
      WHEN 'moderator' THEN v_cfg.moderator_quota_bytes
      ELSE v_cfg.member_quota_bytes
    END
  );

  -- Nếu ghi đè trực tiếp cùng một đường dẫn của chính user (VD: avatar.jpg), trừ phần dung lượng cũ sẽ bị thay thế
  IF p_object_path IS NOT NULL AND p_storage_provider IS NOT NULL THEN
    SELECT COALESCE(actual_size_bytes, 0)
      INTO v_existing_overwrite_bytes
    FROM public.storage_objects
    WHERE owner_id = v_caller
      AND storage_provider = p_storage_provider
      AND object_path = p_object_path
      AND lifecycle_status IN ('active', 'pending_cleanup')
    LIMIT 1;
  END IF;

  SELECT COALESCE(SUM(actual_size_bytes), 0)::bigint
    INTO v_user_active
  FROM public.storage_objects
  WHERE owner_id = v_caller
    AND lifecycle_status IN ('active', 'pending_cleanup');

  SELECT COALESCE(SUM(reserved_bytes), 0)::bigint
    INTO v_user_reserved
  FROM public.storage_quota_reservations
  WHERE owner_id = v_caller
    AND status = 'reserved'
    AND expires_at > v_now;

  SELECT COALESCE(SUM(actual_size_bytes), 0)::bigint
    INTO v_global_active
  FROM public.storage_objects
  WHERE lifecycle_status IN ('active', 'pending_cleanup');

  SELECT COALESCE(SUM(reserved_bytes), 0)::bigint
    INTO v_global_reserved
  FROM public.storage_quota_reservations
  WHERE status = 'reserved'
    AND expires_at > v_now;

  IF GREATEST(0, v_user_active - v_existing_overwrite_bytes) + v_user_reserved + p_reserved_bytes > v_user_quota THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'user_quota_exceeded',
      'userUsedBytes', v_user_active,
      'userReservedBytes', v_user_reserved,
      'userQuotaBytes', v_user_quota,
      'globalUsedBytes', v_global_active,
      'globalReservedBytes', v_global_reserved,
      'globalQuotaBytes', v_cfg.global_quota_bytes
    );
  END IF;

  IF GREATEST(0, v_global_active - v_existing_overwrite_bytes) + v_global_reserved + p_reserved_bytes > v_cfg.global_quota_bytes THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'global_quota_exceeded',
      'userUsedBytes', v_user_active,
      'userReservedBytes', v_user_reserved,
      'userQuotaBytes', v_user_quota,
      'globalUsedBytes', v_global_active,
      'globalReservedBytes', v_global_reserved,
      'globalQuotaBytes', v_cfg.global_quota_bytes
    );
  END IF;

  v_expires := v_now + make_interval(secs => v_cfg.reservation_ttl_seconds);

  INSERT INTO public.storage_quota_reservations (
    owner_id,
    reserved_bytes,
    file_category,
    storage_provider,
    object_path,
    status,
    expires_at
  )
  VALUES (
    v_caller,
    p_reserved_bytes,
    p_file_category,
    p_storage_provider,
    p_object_path,
    'reserved',
    v_expires
  )
  RETURNING id INTO v_reservation_id;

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

REVOKE ALL ON FUNCTION public.reserve_storage_quota(bigint, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reserve_storage_quota(bigint, text, text, text) TO authenticated;

-- 6c. Chốt đặt chỗ (Commit) sau khi đã ghi tệp thành công lên Storage
CREATE OR REPLACE FUNCTION public.commit_storage_reservation(
  p_reservation_id uuid,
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
  v_caller uuid := auth.uid();
  v_res public.storage_quota_reservations%ROWTYPE;
  v_obj_id uuid;
  v_ratio numeric(10, 4);
  v_existing public.storage_objects%ROWTYPE;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_storage_provider NOT IN ('r2', 'supabase') THEN
    RAISE EXCEPTION 'Invalid storage_provider' USING ERRCODE = '22023';
  END IF;

  IF p_file_category NOT IN ('library-image', 'slide-image', 'section-image', 'song-pdf', 'avatar-image') THEN
    RAISE EXCEPTION 'Invalid file_category' USING ERRCODE = '22023';
  END IF;

  IF p_object_path IS NULL OR p_object_path NOT LIKE ('users/' || v_caller::text || '/%') THEN
    RAISE EXCEPTION 'Invalid object_path ownership' USING ERRCODE = '42501';
  END IF;

  IF p_actual_size_bytes IS NULL OR p_actual_size_bytes <= 0 THEN
    RAISE EXCEPTION 'Invalid actual_size_bytes' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(7786277, 1);

  SELECT * INTO v_res
  FROM public.storage_quota_reservations
  WHERE id = p_reservation_id
    AND owner_id = v_caller
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_res.status <> 'reserved' THEN
    RAISE EXCEPTION 'Reservation is no longer active (%)' , v_res.status USING ERRCODE = 'P0001';
  END IF;

  IF p_actual_size_bytes > v_res.reserved_bytes THEN
    RAISE EXCEPTION 'Actual bytes exceed reserved bytes' USING ERRCODE = '22023';
  END IF;

  -- Chống ghi đè giả mạo làm giảm size của tệp không phải avatar đang active
  SELECT * INTO v_existing
  FROM public.storage_objects
  WHERE storage_provider = p_storage_provider
    AND object_path = p_object_path;

  IF FOUND AND v_existing.lifecycle_status = 'active' AND p_file_category <> 'avatar-image' THEN
    IF p_actual_size_bytes < v_existing.actual_size_bytes THEN
      RAISE EXCEPTION 'Cannot shrink active non-avatar storage object record' USING ERRCODE = '42501';
    END IF;
  END IF;

  v_ratio := ROUND(
    (p_actual_size_bytes::numeric / GREATEST(COALESCE(p_original_size_bytes, p_actual_size_bytes), 1)::numeric),
    4
  );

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
    v_caller,
    p_storage_provider,
    COALESCE(NULLIF(trim(p_bucket), ''), 'default'),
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
  ON CONFLICT (storage_provider, object_path) DO UPDATE
  SET
    owner_id = EXCLUDED.owner_id,
    bucket = EXCLUDED.bucket,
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
  SET
    status = 'committed',
    storage_provider = p_storage_provider,
    object_path = p_object_path,
    updated_at = timezone('utc', now())
  WHERE id = p_reservation_id;

  RETURN jsonb_build_object(
    'committed', true,
    'storageObjectId', v_obj_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.commit_storage_reservation(uuid, text, text, text, text, text, bigint, bigint, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.commit_storage_reservation(uuid, text, text, text, text, text, bigint, bigint, text, text) TO authenticated;

-- 6d. Giải phóng đặt chỗ (Release) khi upload thất bại hoặc đã rollback xóa tệp thành công
CREATE OR REPLACE FUNCTION public.release_storage_reservation(
  p_reservation_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(7786277, 1);

  UPDATE public.storage_quota_reservations
  SET status = 'released', updated_at = timezone('utc', now())
  WHERE id = p_reservation_id
    AND (owner_id = v_caller OR public.is_admin())
    AND status = 'reserved';

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.release_storage_reservation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.release_storage_reservation(uuid) TO authenticated;

-- 6e. Ghi nhận trạng thái chờ dọn dẹp (`pending_cleanup`) khi tệp đã lên Storage nhưng ghi DB lỗi và xóa rollback tức thì thất bại
--     (KHÔNG giải phóng quota cho tới khi xác minh tệp vật lý đã bị xóa)
CREATE OR REPLACE FUNCTION public.mark_storage_pending_cleanup(
  p_reservation_id uuid,
  p_storage_provider text,
  p_bucket text,
  p_object_path text,
  p_file_category text,
  p_mime_type text,
  p_actual_size_bytes bigint
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_object_path IS NULL OR p_object_path NOT LIKE ('users/' || v_caller::text || '/%') THEN
    RAISE EXCEPTION 'Invalid object_path ownership' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(7786277, 1);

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
    lifecycle_status
  )
  VALUES (
    v_caller,
    p_storage_provider,
    COALESCE(NULLIF(trim(p_bucket), ''), 'default'),
    p_object_path,
    p_file_category,
    COALESCE(NULLIF(trim(p_mime_type), ''), 'application/octet-stream'),
    GREATEST(COALESCE(p_actual_size_bytes, 0), 0),
    GREATEST(COALESCE(p_actual_size_bytes, 0), 0),
    1.0000,
    'pending_cleanup'
  )
  ON CONFLICT (storage_provider, object_path) DO UPDATE
  SET
    actual_size_bytes = GREATEST(EXCLUDED.actual_size_bytes, public.storage_objects.actual_size_bytes),
    lifecycle_status = 'pending_cleanup',
    updated_at = timezone('utc', now());

  IF p_reservation_id IS NOT NULL THEN
    UPDATE public.storage_quota_reservations
    SET
      status = 'pending_cleanup',
      storage_provider = p_storage_provider,
      object_path = p_object_path,
      updated_at = timezone('utc', now())
    WHERE id = p_reservation_id
      AND owner_id = v_caller;
  END IF;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_storage_pending_cleanup(uuid, text, text, text, text, text, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_storage_pending_cleanup(uuid, text, text, text, text, text, bigint) TO authenticated;

-- 6f. Đánh dấu tệp đã xóa vật lý khỏi Storage (chống giả mạo: từ chối nếu tệp vẫn còn tồn tại trong `library_images` hoặc `songs.pdf_url`)
CREATE OR REPLACE FUNCTION public.mark_storage_objects_deleted(
  p_object_paths text[],
  p_storage_provider text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_is_admin boolean := public.is_admin();
  v_updated integer := 0;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_object_paths IS NULL OR array_length(p_object_paths, 1) IS NULL THEN
    RETURN 0;
  END IF;

  PERFORM pg_advisory_xact_lock(7786277, 1);

  UPDATE public.storage_objects so
  SET
    lifecycle_status = 'deleted',
    updated_at = timezone('utc', now())
  WHERE so.object_path = ANY(p_object_paths)
    AND (p_storage_provider IS NULL OR so.storage_provider = p_storage_provider)
    AND so.lifecycle_status <> 'deleted'
    AND (v_is_admin OR so.owner_id = v_caller)
    AND NOT EXISTS (
      SELECT 1
      FROM public.library_images li
      WHERE li.object_path = so.object_path
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.songs s
      WHERE s.created_by = so.owner_id
        AND s.pdf_url IS NOT NULL
        AND position(so.object_path IN s.pdf_url) > 0
    );

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_storage_objects_deleted(text[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_storage_objects_deleted(text[], text) TO authenticated;

-- 6g. Trigger bảo vệ bất biến trên `public.library_images`: không cho client chèn/sửa `size_bytes` nhỏ hơn thực tế trong `storage_objects`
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
  SELECT actual_size_bytes, original_size_bytes, checksum_sha256
    INTO v_actual, v_orig, v_sha
  FROM public.storage_objects
  WHERE object_path = NEW.object_path
    AND lifecycle_status = 'active'
  ORDER BY updated_at DESC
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

DROP TRIGGER IF EXISTS enforce_library_image_storage_size ON public.library_images;
CREATE TRIGGER enforce_library_image_storage_size
  BEFORE INSERT OR UPDATE ON public.library_images
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_library_image_storage_integrity();

-- =============================================================================
-- 7. CÁC HÀM QUẢN TRỊ QUOTA & ĐỐI SOÁT DÀNH RIÊNG CHO ADMIN
-- =============================================================================

-- 7a. Điều chỉnh hạn mức lưu trữ riêng cho một tài khoản (NULL = đặt về mặc định theo vai trò)
CREATE OR REPLACE FUNCTION public.admin_set_user_storage_quota(
  target_user_id uuid,
  next_quota_bytes bigint DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin privileges required' USING ERRCODE = '42501';
  END IF;

  IF next_quota_bytes IS NOT NULL AND next_quota_bytes < 0 THEN
    RAISE EXCEPTION 'Quota cannot be negative' USING ERRCODE = '22023';
  END IF;

  UPDATE public.profiles
  SET storage_quota_bytes = next_quota_bytes
  WHERE id = target_user_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_storage_quota(uuid, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_storage_quota(uuid, bigint) TO authenticated;

-- 7b. Điều chỉnh cấu hình hạn mức toàn hệ thống & ngưỡng cảnh báo
CREATE OR REPLACE FUNCTION public.admin_update_storage_config(
  p_global_quota_bytes bigint,
  p_member_quota_bytes bigint,
  p_moderator_quota_bytes bigint,
  p_admin_quota_bytes bigint,
  p_warn_soft_pct integer DEFAULT 70,
  p_warn_medium_pct integer DEFAULT 85,
  p_warn_critical_pct integer DEFAULT 95
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin privileges required' USING ERRCODE = '42501';
  END IF;

  IF p_global_quota_bytes < 1048576
     OR p_member_quota_bytes < 0
     OR p_moderator_quota_bytes < 0
     OR p_admin_quota_bytes < 0 THEN
    RAISE EXCEPTION 'Invalid quota byte values' USING ERRCODE = '22023';
  END IF;

  IF NOT (p_warn_soft_pct BETWEEN 10 AND 99
          AND p_warn_medium_pct BETWEEN 10 AND 99
          AND p_warn_critical_pct BETWEEN 10 AND 100
          AND p_warn_soft_pct < p_warn_medium_pct
          AND p_warn_medium_pct <= p_warn_critical_pct) THEN
    RAISE EXCEPTION 'Invalid warning percentage thresholds' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.storage_system_config (
    id,
    global_quota_bytes,
    member_quota_bytes,
    moderator_quota_bytes,
    admin_quota_bytes,
    warn_soft_pct,
    warn_medium_pct,
    warn_critical_pct,
    updated_by
  )
  VALUES (
    1,
    p_global_quota_bytes,
    p_member_quota_bytes,
    p_moderator_quota_bytes,
    p_admin_quota_bytes,
    p_warn_soft_pct,
    p_warn_medium_pct,
    p_warn_critical_pct,
    auth.uid()
  )
  ON CONFLICT (id) DO UPDATE
  SET
    global_quota_bytes = EXCLUDED.global_quota_bytes,
    member_quota_bytes = EXCLUDED.member_quota_bytes,
    moderator_quota_bytes = EXCLUDED.moderator_quota_bytes,
    admin_quota_bytes = EXCLUDED.admin_quota_bytes,
    warn_soft_pct = EXCLUDED.warn_soft_pct,
    warn_medium_pct = EXCLUDED.warn_medium_pct,
    warn_critical_pct = EXCLUDED.warn_critical_pct,
    updated_by = auth.uid(),
    updated_at = timezone('utc', now());

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_storage_config(bigint, bigint, bigint, bigint, integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_storage_config(bigint, bigint, bigint, bigint, integer, integer, integer) TO authenticated;

-- 7c. Đồng bộ bản ghi đối soát từ Storage thực tế vào sổ cái (chỉ Admin)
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
  v_id uuid;
  v_orig bigint := GREATEST(COALESCE(p_original_size_bytes, p_actual_size_bytes), p_actual_size_bytes, 0);
  v_ratio numeric(10, 4);
BEGIN
  IF NOT public.is_admin() AND current_user NOT IN ('postgres', 'supabase_admin', 'service_role') THEN
    RAISE EXCEPTION 'Forbidden: Admin privileges required' USING ERRCODE = '42501';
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
    COALESCE(NULLIF(trim(p_bucket), ''), 'default'),
    p_object_path,
    p_file_category,
    COALESCE(NULLIF(trim(p_mime_type), ''), 'application/octet-stream'),
    GREATEST(p_actual_size_bytes, 0),
    v_orig,
    v_ratio,
    NULLIF(trim(COALESCE(p_checksum_sha256, '')), ''),
    p_lifecycle_status
  )
  ON CONFLICT (storage_provider, object_path) DO UPDATE
  SET
    owner_id = EXCLUDED.owner_id,
    bucket = EXCLUDED.bucket,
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

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_sync_storage_object(uuid, text, text, text, text, text, bigint, bigint, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_sync_storage_object(uuid, text, text, text, text, text, bigint, bigint, text, text) TO authenticated;

-- =============================================================================
-- 8. NÂNG CẤP `admin_list_users` & `admin_query_users` TRẢ VỀ QUOTA & USAGE TỨC THÌ
-- =============================================================================

DROP FUNCTION IF EXISTS public.admin_list_users();
CREATE OR REPLACE FUNCTION public.admin_list_users()
RETURNS TABLE (
  id uuid,
  email text,
  display_name text,
  saint_name text,
  date_of_birth date,
  phone text,
  parish_name text,
  diocese_name text,
  ministry_role text,
  avatar_url text,
  bio text,
  role text,
  favorite_color text,
  admin_note text,
  is_active boolean,
  storage_quota_bytes bigint,
  effective_quota_bytes bigint,
  used_storage_bytes bigint,
  used_files_count bigint,
  created_at timestamptz,
  updated_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  songs_count bigint,
  slides_count bigint,
  sections_count bigint,
  prayers_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_cfg public.storage_system_config%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_cfg FROM public.storage_system_config cfg WHERE cfg.id = 1;

  RETURN QUERY
  SELECT
    p.id,
    p.email,
    p.display_name,
    p.saint_name,
    p.date_of_birth,
    p.phone,
    p.parish_name,
    p.diocese_name,
    p.ministry_role,
    p.avatar_url,
    p.bio,
    p.role,
    p.favorite_color,
    p.admin_note,
    p.is_active,
    p.storage_quota_bytes,
    COALESCE(
      p.storage_quota_bytes,
      CASE p.role
        WHEN 'admin' THEN COALESCE(v_cfg.admin_quota_bytes, 524288000)
        WHEN 'moderator' THEN COALESCE(v_cfg.moderator_quota_bytes, 209715200)
        ELSE COALESCE(v_cfg.member_quota_bytes, 52428800)
      END
    )::bigint AS effective_quota_bytes,
    COALESCE(so.used_bytes, 0)::bigint AS used_storage_bytes,
    COALESCE(so.files_cnt, 0)::bigint AS used_files_count,
    p.created_at,
    p.updated_at,
    u.email_confirmed_at,
    u.last_sign_in_at,
    COALESCE(s.cnt, 0)::bigint AS songs_count,
    COALESCE(sl.cnt, 0)::bigint AS slides_count,
    COALESCE(ss.cnt, 0)::bigint AS sections_count,
    COALESCE(pr.cnt, 0)::bigint AS prayers_count
  FROM public.profiles p
  LEFT JOIN auth.users u ON u.id = p.id
  LEFT JOIN (
    SELECT
      owner_id,
      COALESCE(SUM(actual_size_bytes), 0)::bigint AS used_bytes,
      COUNT(*)::bigint AS files_cnt
    FROM public.storage_objects
    WHERE lifecycle_status IN ('active', 'pending_cleanup')
    GROUP BY owner_id
  ) so ON so.owner_id = p.id
  LEFT JOIN (SELECT created_by, COUNT(*) AS cnt FROM public.songs GROUP BY created_by) s ON s.created_by = p.id
  LEFT JOIN (SELECT created_by, COUNT(*) AS cnt FROM public.slides GROUP BY created_by) sl ON sl.created_by = p.id
  LEFT JOIN (SELECT created_by, COUNT(*) AS cnt FROM public.saved_sections GROUP BY created_by) ss ON ss.created_by = p.id
  LEFT JOIN (SELECT created_by, COUNT(*) AS cnt FROM public.prayers GROUP BY created_by) pr ON pr.created_by = p.id
  ORDER BY p.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_users() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_users() TO authenticated;

DROP FUNCTION IF EXISTS public.admin_query_users(text, text, text, text, integer, integer);
CREATE OR REPLACE FUNCTION public.admin_query_users(
  p_search text DEFAULT '',
  p_role text DEFAULT 'all',
  p_status text DEFAULT 'all',
  p_sort text DEFAULT 'newest',
  p_page integer DEFAULT 1,
  p_page_size integer DEFAULT 20
)
RETURNS TABLE (
  id uuid,
  email text,
  display_name text,
  saint_name text,
  date_of_birth date,
  phone text,
  parish_name text,
  diocese_name text,
  ministry_role text,
  avatar_url text,
  bio text,
  role text,
  favorite_color text,
  admin_note text,
  is_active boolean,
  storage_quota_bytes bigint,
  effective_quota_bytes bigint,
  used_storage_bytes bigint,
  used_files_count bigint,
  created_at timestamptz,
  updated_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  songs_count bigint,
  slides_count bigint,
  sections_count bigint,
  prayers_count bigint,
  total_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_needle text := lower(trim(coalesce(p_search, '')));
  v_limit integer := greatest(1, least(100, coalesce(p_page_size, 20)));
  v_offset integer := greatest(0, (greatest(1, coalesce(p_page, 1)) - 1) * v_limit);
  v_cfg public.storage_system_config%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: Admin privileges required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_cfg FROM public.storage_system_config cfg WHERE cfg.id = 1;

  RETURN QUERY
  WITH filtered AS (
    SELECT
      p.id,
      p.email,
      p.display_name,
      p.saint_name,
      p.date_of_birth,
      p.phone,
      p.parish_name,
      p.diocese_name,
      p.ministry_role,
      p.avatar_url,
      p.bio,
      p.role,
      p.favorite_color,
      p.admin_note,
      p.is_active,
      p.storage_quota_bytes,
      p.created_at,
      p.updated_at,
      u.email_confirmed_at,
      u.last_sign_in_at
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    WHERE
      (p_role = 'all' OR p.role = p_role)
      AND (
        p_status = 'all'
        OR (p_status = 'active' AND p.is_active = true)
        OR (p_status = 'disabled' AND p.is_active = false)
      )
      AND (
        v_needle = ''
        OR lower(coalesce(p.display_name, '')) LIKE '%' || v_needle || '%'
        OR lower(coalesce(p.email, '')) LIKE '%' || v_needle || '%'
        OR lower(coalesce(p.parish_name, '')) LIKE '%' || v_needle || '%'
      )
  )
  SELECT
    f.id,
    f.email,
    f.display_name,
    f.saint_name,
    f.date_of_birth,
    f.phone,
    f.parish_name,
    f.diocese_name,
    f.ministry_role,
    f.avatar_url,
    f.bio,
    f.role,
    f.favorite_color,
    f.admin_note,
    f.is_active,
    f.storage_quota_bytes,
    COALESCE(
      f.storage_quota_bytes,
      CASE f.role
        WHEN 'admin' THEN COALESCE(v_cfg.admin_quota_bytes, 524288000)
        WHEN 'moderator' THEN COALESCE(v_cfg.moderator_quota_bytes, 209715200)
        ELSE COALESCE(v_cfg.member_quota_bytes, 52428800)
      END
    )::bigint AS effective_quota_bytes,
    COALESCE(so.used_bytes, 0)::bigint AS used_storage_bytes,
    COALESCE(so.files_cnt, 0)::bigint AS used_files_count,
    f.created_at,
    f.updated_at,
    f.email_confirmed_at,
    f.last_sign_in_at,
    COALESCE(s.cnt, 0)::bigint AS songs_count,
    COALESCE(sl.cnt, 0)::bigint AS slides_count,
    COALESCE(ss.cnt, 0)::bigint AS sections_count,
    COALESCE(pr.cnt, 0)::bigint AS prayers_count,
    COUNT(*) OVER ()::bigint AS total_count
  FROM filtered f
  LEFT JOIN (
    SELECT
      owner_id,
      COALESCE(SUM(actual_size_bytes), 0)::bigint AS used_bytes,
      COUNT(*)::bigint AS files_cnt
    FROM public.storage_objects
    WHERE lifecycle_status IN ('active', 'pending_cleanup')
    GROUP BY owner_id
  ) so ON so.owner_id = f.id
  LEFT JOIN (SELECT created_by, COUNT(*) AS cnt FROM public.songs GROUP BY created_by) s ON s.created_by = f.id
  LEFT JOIN (SELECT created_by, COUNT(*) AS cnt FROM public.slides GROUP BY created_by) sl ON sl.created_by = f.id
  LEFT JOIN (SELECT created_by, COUNT(*) AS cnt FROM public.saved_sections GROUP BY created_by) ss ON ss.created_by = f.id
  LEFT JOIN (SELECT created_by, COUNT(*) AS cnt FROM public.prayers GROUP BY created_by) pr ON pr.created_by = f.id
  ORDER BY
    CASE WHEN p_sort = 'oldest' THEN f.created_at END ASC,
    CASE WHEN p_sort = 'name_asc' THEN lower(f.display_name) END ASC,
    CASE WHEN p_sort NOT IN ('oldest', 'name_asc') THEN f.created_at END DESC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_query_users(text, text, text, text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_query_users(text, text, text, text, integer, integer) TO authenticated;

-- =============================================================================
-- 9. BACKFILL BAN ĐẦU TỪ `public.library_images` VÀ `storage.objects` (SUPABASE FALLBACK)
--    (Các tệp trên Cloudflare R2 sẽ được đồng bộ đầy đủ bởi quy trình Reconciliation)
-- =============================================================================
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
  lifecycle_status,
  created_at,
  updated_at
)
SELECT
  li.owner_id,
  COALESCE(li.storage_provider, 'r2'),
  CASE WHEN li.storage_provider = 'supabase' THEN 'mass-images' ELSE 'r2' END,
  li.object_path,
  CASE
    WHEN li.object_path LIKE 'users/%/slides/%' THEN 'slide-image'
    WHEN li.object_path LIKE 'users/%/sections/%' THEN 'section-image'
    ELSE 'library-image'
  END,
  COALESCE(NULLIF(trim(li.mime_type), ''), 'image/jpeg'),
  GREATEST(COALESCE(li.size_bytes, 0), 0),
  GREATEST(COALESCE(li.original_size_bytes, li.size_bytes, 0), 0),
  1.0000,
  li.checksum_sha256,
  'active',
  li.created_at,
  li.updated_at
FROM public.library_images li
WHERE EXISTS (SELECT 1 FROM auth.users u WHERE u.id = li.owner_id)
ON CONFLICT (storage_provider, object_path) DO NOTHING;

-- Cho phép bucket dự phòng `mass-images` lưu cả tệp `application/pdf` khi chưa cấu hình R2
UPDATE storage.buckets
SET
  file_size_limit = GREATEST(COALESCE(file_size_limit, 15728640), 15728640),
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
WHERE id = 'mass-images';

-- Backfill các tệp vật lý hiện có trên Supabase Storage (`storage.objects`) chưa có trong sổ cái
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
  lifecycle_status,
  created_at,
  updated_at
)
SELECT
  (split_part(so.name, '/', 2))::uuid AS owner_id,
  'supabase',
  so.bucket_id,
  so.name,
  CASE
    WHEN so.name LIKE 'users/%/songs/%' THEN 'song-pdf'
    WHEN so.name LIKE 'users/%/avatar%' THEN 'avatar-image'
    WHEN so.name LIKE 'users/%/slides/%' THEN 'slide-image'
    WHEN so.name LIKE 'users/%/sections/%' THEN 'section-image'
    ELSE 'library-image'
  END,
  COALESCE(NULLIF(trim(so.metadata ->> 'mimetype'), ''), 'application/octet-stream'),
  GREATEST(COALESCE((so.metadata ->> 'size')::bigint, 0), 0),
  GREATEST(COALESCE((so.metadata ->> 'size')::bigint, 0), 0),
  1.0000,
  'active',
  COALESCE(so.created_at, timezone('utc', now())),
  COALESCE(so.updated_at, timezone('utc', now()))
FROM storage.objects so
WHERE so.bucket_id = 'mass-images'
  AND so.name ~ '^users/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/'
  AND EXISTS (
    SELECT 1 FROM auth.users u WHERE u.id = (split_part(so.name, '/', 2))::uuid
  )
ON CONFLICT (storage_provider, object_path) DO UPDATE
SET
  actual_size_bytes = CASE
    WHEN EXCLUDED.actual_size_bytes > 0 THEN EXCLUDED.actual_size_bytes
    ELSE public.storage_objects.actual_size_bytes
  END,
  updated_at = timezone('utc', now());

NOTIFY pgrst, 'reload schema';

