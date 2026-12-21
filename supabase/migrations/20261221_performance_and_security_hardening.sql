-- =============================================================================
-- Migration: 20261221_performance_and_security_hardening
-- Mục đích:
--   1. Khắc phục 16 cảnh báo `auth_rls_initplan` (dùng `(select auth.uid())`).
--   2. Gộp 2 policy SELECT trùng trên `public.songs` thành 1 policy duy nhất.
--   3. Xóa index trùng `library_images_folder_id_idx`, thêm index cho FK thiếu.
--   4. Cố định `search_path = ''` cho `public.handle_updated_at`.
--   5. Thu hồi quyền EXECUTE của `anon` / `public` trên các hàm SECURITY DEFINER.
-- Không xóa bảng hoặc dữ liệu người dùng.
-- =============================================================================

-- 1. Cố định search_path cho trigger function `handle_updated_at`
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- 2. Tối ưu indexes: bỏ index trùng & bổ sung index cho khóa ngoại
DROP INDEX IF EXISTS public.library_images_folder_id_idx;
DROP INDEX IF EXISTS public.library_folders_visibility_idx;

CREATE INDEX IF NOT EXISTS admin_audit_logs_actor_id_idx
  ON public.admin_audit_logs (actor_id);

CREATE INDEX IF NOT EXISTS songs_updated_by_idx
  ON public.songs (updated_by);

-- 3. Tối ưu RLS policies sang `(select auth.uid())` & gộp SELECT policy trùng trên `songs`

-- 3a. public.songs
DROP POLICY IF EXISTS "Moderators and admins can read all songs" ON public.songs;
DROP POLICY IF EXISTS "Users can read public or own songs" ON public.songs;
CREATE POLICY "Users can read public or own songs"
  ON public.songs
  FOR SELECT
  TO authenticated
  USING (
    is_public = true
    OR (select auth.uid()) = created_by
    OR public.is_moderator_or_admin()
  );

DROP POLICY IF EXISTS "Users can insert own songs" ON public.songs;
CREATE POLICY "Users can insert own songs"
  ON public.songs
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = created_by);

DROP POLICY IF EXISTS "Users can update own songs" ON public.songs;
CREATE POLICY "Users can update own songs"
  ON public.songs
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = created_by)
  WITH CHECK ((select auth.uid()) = created_by);

DROP POLICY IF EXISTS "Users can delete own songs" ON public.songs;
CREATE POLICY "Users can delete own songs"
  ON public.songs
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = created_by);

-- 3b. public.profiles
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
CREATE POLICY "Users can read own profile"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (((select auth.uid()) = id) OR public.is_admin());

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
  );

-- 3c. public.saved_sections
DROP POLICY IF EXISTS "Users can read own saved sections" ON public.saved_sections;
CREATE POLICY "Users can read own saved sections"
  ON public.saved_sections
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = created_by);

DROP POLICY IF EXISTS "Users can insert own saved sections" ON public.saved_sections;
CREATE POLICY "Users can insert own saved sections"
  ON public.saved_sections
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = created_by);

DROP POLICY IF EXISTS "Users can update own saved sections" ON public.saved_sections;
CREATE POLICY "Users can update own saved sections"
  ON public.saved_sections
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = created_by)
  WITH CHECK ((select auth.uid()) = created_by);

DROP POLICY IF EXISTS "Users can delete own saved sections" ON public.saved_sections;
CREATE POLICY "Users can delete own saved sections"
  ON public.saved_sections
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = created_by);

-- 3d. public.slides
DROP POLICY IF EXISTS "Users can read own slides" ON public.slides;
CREATE POLICY "Users can read own slides"
  ON public.slides
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = created_by);

DROP POLICY IF EXISTS "Users can insert own slides" ON public.slides;
CREATE POLICY "Users can insert own slides"
  ON public.slides
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = created_by);

DROP POLICY IF EXISTS "Users can update own slides" ON public.slides;
CREATE POLICY "Users can update own slides"
  ON public.slides
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = created_by)
  WITH CHECK ((select auth.uid()) = created_by);

DROP POLICY IF EXISTS "Users can delete own slides" ON public.slides;
CREATE POLICY "Users can delete own slides"
  ON public.slides
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = created_by);

-- 3e. public.admin_audit_logs
DROP POLICY IF EXISTS "Admins can insert audit logs" ON public.admin_audit_logs;
CREATE POLICY "Admins can insert audit logs"
  ON public.admin_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_moderator_or_admin() AND (actor_id = (select auth.uid())));

-- 4. Thu hồi quyền EXECUTE từ `anon` và `PUBLIC` cho các hàm SECURITY DEFINER
REVOKE EXECUTE ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_list_users() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_moderate_song(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_active(uuid, boolean, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_update_user_note(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_profile_display_names(uuid[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_moderator_or_admin() FROM PUBLIC, anon;

-- Hai hàm trigger chỉ chạy nội bộ khi tạo/đổi email auth.users, không cần gọi qua RPC từ client
REVOKE EXECUTE ON FUNCTION public.handle_new_user_profile() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_auth_user_email_sync() FROM PUBLIC, anon, authenticated;
