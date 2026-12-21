-- =============================================================================
-- SQL Integration Test Script: supabase/tests/storage_hardening_integration.sql
-- Cách chạy trên staging / local Postgres (KHÔNG chạy trên production!):
--   psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/storage_hardening_integration.sql
-- Mọi thay đổi đều nằm trong BEGIN ... ROLLBACK nên không để lại dữ liệu rác.
-- =============================================================================
BEGIN;

-- 1. Kiểm tra unique constraint 3 phần tồn tại
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conname = 'storage_objects_identity_unique'
      AND conrelid = 'public.storage_objects'::regclass
  ) THEN
    RAISE EXCEPTION 'FAIL: missing storage_objects_identity_unique constraint';
  END IF;
END $$;

-- 2. Kiểm tra authenticated KHÔNG có quyền EXECUTE các mutation RPC cũ
DO $$
BEGIN
  IF has_function_privilege('authenticated', 'public.reserve_storage_quota(bigint, text, text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: authenticated still has EXECUTE on legacy reserve_storage_quota';
  END IF;
  IF has_function_privilege('authenticated', 'public.commit_storage_reservation(uuid, text, text, text, text, text, bigint, bigint, text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: authenticated still has EXECUTE on legacy commit_storage_reservation';
  END IF;
  IF has_function_privilege('authenticated', 'public.release_storage_reservation(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: authenticated still has EXECUTE on legacy release_storage_reservation';
  END IF;
  IF has_function_privilege('authenticated', 'public.mark_storage_pending_cleanup(uuid, text, text, text, text, text, bigint)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: authenticated still has EXECUTE on legacy mark_storage_pending_cleanup';
  END IF;
  IF has_function_privilege('authenticated', 'public.mark_storage_objects_deleted(text[], text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: authenticated still has EXECUTE on legacy mark_storage_objects_deleted';
  END IF;
END $$;

-- 3. Kiểm tra authenticated KHÔNG có quyền EXECUTE trên svc_* RPC nội bộ
DO $$
BEGIN
  IF has_function_privilege('authenticated', 'public.svc_reserve_storage_quota(uuid, uuid, bigint, text, text, text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: authenticated must not execute svc_reserve_storage_quota';
  END IF;
  IF has_function_privilege('authenticated', 'public.svc_commit_storage_reservation(uuid, uuid, uuid, text, text, text, text, text, bigint, bigint, text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: authenticated must not execute svc_commit_storage_reservation';
  END IF;
  IF has_function_privilege('authenticated', 'public.svc_mark_storage_objects_deleted(uuid, jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FAIL: authenticated must not execute svc_mark_storage_objects_deleted';
  END IF;
END $$;

-- 4. Kiểm tra storage_events thực sự append-only (UPDATE/DELETE bị trigger chặn)
DO $$
DECLARE
  v_ev_id uuid;
BEGIN
  INSERT INTO public.storage_events (storage_provider, bucket, object_path, event_type, byte_delta)
  VALUES ('r2', 'test-bucket', 'users/test/a.jpg', 'reservation_created', 100)
  RETURNING event_id INTO v_ev_id;

  BEGIN
    UPDATE public.storage_events SET byte_delta = 0 WHERE event_id = v_ev_id;
    RAISE EXCEPTION 'FAIL: storage_events allowed UPDATE';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    DELETE FROM public.storage_events WHERE event_id = v_ev_id;
    RAISE EXCEPTION 'FAIL: storage_events allowed DELETE';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END $$;

ROLLBACK;
