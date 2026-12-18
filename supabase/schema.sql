-- Chạy script này trong Supabase Dashboard -> SQL Editor để tạo hoặc cập nhật các bảng dữ liệu.

-- ==========================================
-- 1. BẢNG BÀI HÁT (public.songs)
-- ==========================================
create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author text,
  notes text,
  pdf_url text,
  is_public boolean not null default true,
  categories text[] not null default '{}',
  topics text[] not null default '{}',
  parts jsonb not null default '[]'::jsonb,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.songs add column if not exists is_public boolean not null default true;
alter table public.songs add column if not exists pdf_url text;
alter table public.songs drop column if exists created_by_name;
alter table public.songs drop column if exists updated_by_name;

create index if not exists songs_updated_at_idx on public.songs (updated_at desc);
create index if not exists songs_visibility_idx on public.songs (is_public, created_by);
create index if not exists songs_created_by_idx on public.songs (created_by);

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_songs_updated_at on public.songs;
create trigger set_songs_updated_at
  before update on public.songs
  for each row
  execute function public.handle_updated_at();

alter table public.songs enable row level security;

drop policy if exists "Authenticated users can read songs" on public.songs;
drop policy if exists "Users can read public or own songs" on public.songs;
create policy "Users can read public or own songs"
  on public.songs
  for select
  to authenticated
  using (is_public = true or auth.uid() = created_by);

drop policy if exists "Authenticated users can insert songs" on public.songs;
drop policy if exists "Users can insert own songs" on public.songs;
create policy "Users can insert own songs"
  on public.songs
  for insert
  to authenticated
  with check (auth.uid() = created_by);

drop policy if exists "Authenticated users can update songs" on public.songs;
drop policy if exists "Users can update own songs" on public.songs;
create policy "Users can update own songs"
  on public.songs
  for update
  to authenticated
  using (auth.uid() = created_by)
  with check (auth.uid() = created_by);

drop policy if exists "Authenticated users can delete songs" on public.songs;
drop policy if exists "Users can delete own songs" on public.songs;
create policy "Users can delete own songs"
  on public.songs
  for delete
  to authenticated
  using (auth.uid() = created_by);

-- ==========================================
-- 2. BẢNG HỒ SƠ & PHÂN QUYỀN NGƯỜI DÙNG (public.profiles)
--    Thay thế hoàn toàn bảng admin_users cũ; lưu tập trung thông tin cá nhân & quyền (member / admin).
-- ==========================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null,
  saint_name text,
  date_of_birth date,
  phone text,
  parish_name text,
  diocese_name text,
  ministry_role text,
  avatar_url text,
  bio text,
  role text not null default 'member' check (role in ('member', 'moderator', 'admin')),
  favorite_color text not null default 'violet',
  default_aspect_ratio text not null default '16:9' check (default_aspect_ratio in ('16:9', '4:3')),
  default_slide_padding jsonb not null default '{"top":20,"bottom":20,"left":24,"right":24}'::jsonb,
  admin_note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists favorite_color text not null default 'violet';
alter table public.profiles add column if not exists default_aspect_ratio text not null default '16:9';
alter table public.profiles add column if not exists default_slide_padding jsonb not null default '{"top":20,"bottom":20,"left":24,"right":24}'::jsonb;
alter table public.profiles add column if not exists admin_note text;
alter table public.profiles drop column if exists storage_quota_mb cascade;

-- Cập nhật ràng buộc phân quyền 3 cấp: member (Thành viên) | moderator (Quản trị viên nội dung) | admin (Admin tối cao)
do $$
declare
  v_con text;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint %I', v_con);
  end loop;
  alter table public.profiles
    add constraint profiles_role_check check (role in ('member', 'moderator', 'admin'));
end;
$$;

-- Bảo đảm ràng buộc tỉ lệ khung chiếu (16:9 / 4:3) trên các bảng profiles đã tạo trước đó
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_default_aspect_ratio_check'
  ) then
    alter table public.profiles
      add constraint profiles_default_aspect_ratio_check
      check (default_aspect_ratio in ('16:9', '4:3'));
  end if;
end;
$$;

-- Gỡ bỏ 2 index không có truy vấn SQL nào sử dụng (lọc role & giáo xứ thực hiện phía client)
drop index if exists public.profiles_role_idx;
drop index if exists public.profiles_parish_idx;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.handle_updated_at();

-- Hàm kiểm tra quyền Admin tối cao (chỉ cấp trực tiếp trong DB, quản lý tài khoản & toàn hệ thống)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and is_active = true
  );
$$;

-- Hàm kiểm tra quyền Admin hoặc Quản trị viên nội dung (moderator: được quản lý kinh & quản lý bài hát toàn hệ thống, KHÔNG có quyền trên tài khoản khác)
create or replace function public.is_moderator_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role in ('admin', 'moderator')
      and is_active = true
  );
$$;

-- Cho phép Admin và Quản trị viên (moderator) xem toàn bộ bài hát trong hệ thống (kể cả bài riêng tư)
drop policy if exists "Moderators and admins can read all songs" on public.songs;
create policy "Moderators and admins can read all songs"
  on public.songs
  for select
  to authenticated
  using (public.is_moderator_or_admin());

-- Hàm tra cứu tên hiển thị theo danh sách UUID (chỉ trả về id & display_name, giữ kín các thông tin cá nhân khác)
create or replace function public.get_profile_display_names(user_ids uuid[])
returns table (id uuid, display_name text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.display_name
  from public.profiles p
  where p.id = any(user_ids);
$$;

revoke all on function public.get_profile_display_names(uuid[]) from public;
grant execute on function public.get_profile_display_names(uuid[]) to authenticated;

-- Tự động tạo hồ sơ trong public.profiles khi có tài khoản mới đăng ký trên auth.users
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(new.email, ''), '@', 1),
    'Thành viên'
  );

  insert into public.profiles (id, email, display_name, parish_name, ministry_role)
  values (
    new.id,
    coalesce(new.email, ''),
    v_name,
    nullif(trim(new.raw_user_meta_data ->> 'parish_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'role_title'), '')
  )
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row
  execute function public.handle_new_user_profile();

-- Đồng bộ email khi người dùng đổi email trên auth.users
create or replace function public.handle_auth_user_email_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
    set email = coalesce(new.email, '')
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  execute function public.handle_auth_user_email_sync();

-- Đổ dữ liệu hồ sơ cho các tài khoản đã tạo trước đó
insert into public.profiles (id, email, display_name, parish_name, ministry_role)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(
    nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(u.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(u.email, ''), '@', 1),
    'Thành viên'
  ),
  nullif(trim(u.raw_user_meta_data ->> 'parish_name'), ''),
  nullif(trim(u.raw_user_meta_data ->> 'role_title'), '')
from auth.users u
on conflict (id) do nothing;

-- Di chuyển tự động danh sách Admin từ bảng cũ admin_users (nếu còn tồn tại) sang profiles.role = 'admin' rồi xóa bảng cũ
do $$
begin
  if to_regclass('public.admin_users') is not null then
    update public.profiles p
    set role = 'admin'
    from public.admin_users a
    where p.id = a.user_id;

    drop table public.admin_users cascade;
  end if;
end;
$$;

alter table public.profiles enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id or public.is_admin());

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (
    auth.uid() = id
    and role = 'member'
    and is_active = true
    and admin_note is null
  );

-- Chống tự nâng quyền: người dùng chỉ được sửa hồ sơ của mình, không được tự đổi role, is_active hay admin_note
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
    and is_active = (select p.is_active from public.profiles p where p.id = auth.uid())
    and admin_note is not distinct from (select p.admin_note from public.profiles p where p.id = auth.uid())
  );

-- ==========================================
-- 3. BẢNG CÁC KINH (public.prayers) — Admin & Quản trị viên (moderator) được thêm/sửa/xóa
-- ==========================================
create table if not exists public.prayers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text not null,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.prayers drop column if exists created_by_name;

-- Chuyển khóa ngoại created_by sang ON DELETE SET NULL để khi xóa tài khoản Quản trị viên không làm mất các bài kinh dùng chung
do $$
declare
  v_fk text;
begin
  alter table public.prayers alter column created_by drop not null;
  for v_fk in
    select conname
    from pg_constraint
    where conrelid = 'public.prayers'::regclass
      and contype = 'f'
      and pg_get_constraintdef(oid) ilike '%created_by%'
  loop
    execute format('alter table public.prayers drop constraint %I', v_fk);
  end loop;
  alter table public.prayers
    add constraint prayers_created_by_fkey
    foreign key (created_by) references auth.users(id) on delete set null;
end;
$$;

-- Dùng index theo title (khớp truy vấn ORDER BY title ASC), gỡ index updated_at không sử dụng
drop index if exists public.prayers_updated_at_idx;
create index if not exists prayers_title_idx on public.prayers (title asc);

drop trigger if exists set_prayers_updated_at on public.prayers;
create trigger set_prayers_updated_at
  before update on public.prayers
  for each row
  execute function public.handle_updated_at();

alter table public.prayers enable row level security;

drop policy if exists "Authenticated users can read prayers" on public.prayers;
create policy "Authenticated users can read prayers"
  on public.prayers
  for select
  to authenticated
  using (true);

drop policy if exists "Admins can insert prayers" on public.prayers;
create policy "Admins can insert prayers"
  on public.prayers
  for insert
  to authenticated
  with check (public.is_moderator_or_admin());

drop policy if exists "Admins can update prayers" on public.prayers;
create policy "Admins can update prayers"
  on public.prayers
  for update
  to authenticated
  using (public.is_moderator_or_admin())
  with check (public.is_moderator_or_admin());

drop policy if exists "Admins can delete prayers" on public.prayers;
create policy "Admins can delete prayers"
  on public.prayers
  for delete
  to authenticated
  using (public.is_moderator_or_admin());

-- ==========================================
-- 4. STORAGE BUCKET ẢNH THÁNH LỄ (storage.buckets: mass-images)
--    DỰ PHÒNG PRIVATE STORAGE: Khi chưa cấu hình Cloudflare R2 (R2_*), tệp ảnh được lưu riêng tư tại đây
--    và cấp phát qua Signed URL ngắn hạn sau khi kiểm tra quyền tại /api/images/[id].
-- ==========================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mass-images',
  'mass-images',
  false,
  15728640,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 15728640,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

drop policy if exists "Public read mass images" on storage.objects;
drop policy if exists "Authenticated users can read own mass images" on storage.objects;
create policy "Authenticated users can read own mass images"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'mass-images'
    and (
      ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = (select auth.uid())::text)
      or (storage.foldername(name))[1] = (select auth.uid())::text
      or name = ('avatar/' || (select auth.uid())::text || '.jpg')
    )
  );

drop policy if exists "Authenticated users can upload mass images" on storage.objects;
create policy "Authenticated users can upload mass images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'mass-images'
    and (
      ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = (select auth.uid())::text)
      or (storage.foldername(name))[1] = (select auth.uid())::text
      or name = ('avatar/' || (select auth.uid())::text || '.jpg')
    )
  );

drop policy if exists "Authenticated users can update own mass images" on storage.objects;
create policy "Authenticated users can update own mass images"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'mass-images'
    and (
      ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = (select auth.uid())::text)
      or (storage.foldername(name))[1] = (select auth.uid())::text
      or name = ('avatar/' || (select auth.uid())::text || '.jpg')
    )
  )
  with check (
    bucket_id = 'mass-images'
    and (
      ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = (select auth.uid())::text)
      or (storage.foldername(name))[1] = (select auth.uid())::text
      or name = ('avatar/' || (select auth.uid())::text || '.jpg')
    )
  );

drop policy if exists "Users can delete own mass images" on storage.objects;
create policy "Users can delete own mass images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'mass-images'
    and (
      ((storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = (select auth.uid())::text)
      or (storage.foldername(name))[1] = (select auth.uid())::text
      or name = ('avatar/' || (select auth.uid())::text || '.jpg')
    )
  );

-- ==========================================
-- 5. BẢNG SECTION ĐÃ LƯU CÁ NHÂN (public.saved_sections)
--    Chỉ người tạo mới có quyền xem, sử dụng, chỉnh sửa và xóa.
-- ==========================================
create table if not exists public.saved_sections (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null check (kind in ('image', 'text', 'song', 'prayer')),
  section_data jsonb not null,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.saved_sections drop column if exists created_by_name;

create index if not exists saved_sections_owner_updated_idx on public.saved_sections (created_by, updated_at desc);

drop trigger if exists set_saved_sections_updated_at on public.saved_sections;
create trigger set_saved_sections_updated_at
  before update on public.saved_sections
  for each row
  execute function public.handle_updated_at();

alter table public.saved_sections enable row level security;

drop policy if exists "Users can read own saved sections" on public.saved_sections;
create policy "Users can read own saved sections"
  on public.saved_sections
  for select
  to authenticated
  using (auth.uid() = created_by);

drop policy if exists "Users can insert own saved sections" on public.saved_sections;
create policy "Users can insert own saved sections"
  on public.saved_sections
  for insert
  to authenticated
  with check (auth.uid() = created_by);

drop policy if exists "Users can update own saved sections" on public.saved_sections;
create policy "Users can update own saved sections"
  on public.saved_sections
  for update
  to authenticated
  using (auth.uid() = created_by)
  with check (auth.uid() = created_by);

drop policy if exists "Users can delete own saved sections" on public.saved_sections;
create policy "Users can delete own saved sections"
  on public.saved_sections
  for delete
  to authenticated
  using (auth.uid() = created_by);

-- ==========================================
-- 6. BẢNG BÀI TRÌNH CHIẾU THÁNH LỄ (public.slides)
--    Mỗi bài slide thuộc riêng tư của người tạo.
--    Hình ảnh đi kèm lưu trên Bunny Storage theo cấu trúc: mass-images/{created_by}/{id}/{ten-anh}
-- ==========================================
create table if not exists public.slides (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  celebration_date date,
  aspect_ratio text not null default '16:9' check (aspect_ratio in ('16:9', '4:3')),
  slide_padding jsonb not null default '{"top":20,"bottom":20,"left":24,"right":24}'::jsonb,
  theme_id text not null default 'pure-white' check (theme_id in ('pure-white', 'warm-light', 'lenten-violet', 'feast-red', 'custom')),
  custom_theme jsonb,
  sections jsonb not null default '[]'::jsonb,
  section_count integer not null default 0 check (section_count >= 0),
  slide_count integer not null default 0 check (slide_count >= 0),
  cover_image_url text,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.slides drop column if exists created_by_name;
alter table public.slides add column if not exists slide_padding jsonb not null default '{"top":20,"bottom":20,"left":24,"right":24}'::jsonb;

create index if not exists slides_owner_updated_idx on public.slides (created_by, updated_at desc);
-- Gỡ bỏ index không có truy vấn SQL nào sử dụng (sắp xếp theo ngày lễ thực hiện phía client)
drop index if exists public.slides_owner_date_idx;

drop trigger if exists set_slides_updated_at on public.slides;
create trigger set_slides_updated_at
  before update on public.slides
  for each row
  execute function public.handle_updated_at();

alter table public.slides enable row level security;

drop policy if exists "Users can read own slides" on public.slides;
create policy "Users can read own slides"
  on public.slides
  for select
  to authenticated
  using (auth.uid() = created_by);

drop policy if exists "Users can insert own slides" on public.slides;
create policy "Users can insert own slides"
  on public.slides
  for insert
  to authenticated
  with check (auth.uid() = created_by);

drop policy if exists "Users can update own slides" on public.slides;
create policy "Users can update own slides"
  on public.slides
  for update
  to authenticated
  using (auth.uid() = created_by)
  with check (auth.uid() = created_by);

drop policy if exists "Users can delete own slides" on public.slides;
create policy "Users can delete own slides"
  on public.slides
  for delete
  to authenticated
  using (auth.uid() = created_by);

-- ==========================================
-- 7. BẢNG NHẬT KÝ & HÀM QUẢN TRỊ VIÊN (ADMIN CONSOLE)
--    Tất cả hàm RPC đều kiểm tra nghiêm ngặt public.is_admin() trước khi thực thi.
-- ==========================================
create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  target_user_id uuid,
  target_label text not null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);

alter table public.admin_audit_logs enable row level security;

drop policy if exists "Admins can read audit logs" on public.admin_audit_logs;
create policy "Admins can read audit logs"
  on public.admin_audit_logs
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can insert audit logs" on public.admin_audit_logs;
create policy "Admins can insert audit logs"
  on public.admin_audit_logs
  for insert
  to authenticated
  with check (public.is_moderator_or_admin() and actor_id = auth.uid());

-- Liệt kê toàn bộ tài khoản kèm số lượng bài hát, slide, section, kinh & thời điểm đăng nhập cuối
drop function if exists public.admin_list_users();
create or replace function public.admin_list_users()
returns table (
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
  created_at timestamptz,
  updated_at timestamptz,
  email_confirmed_at timestamptz,
  last_sign_in_at timestamptz,
  songs_count bigint,
  slides_count bigint,
  sections_count bigint,
  prayers_count bigint
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin privileges required' using errcode = '42501';
  end if;

  return query
  select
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
    p.created_at,
    p.updated_at,
    u.email_confirmed_at,
    u.last_sign_in_at,
    coalesce(s.cnt, 0)::bigint as songs_count,
    coalesce(sl.cnt, 0)::bigint as slides_count,
    coalesce(ss.cnt, 0)::bigint as sections_count,
    coalesce(pr.cnt, 0)::bigint as prayers_count
  from public.profiles p
  left join auth.users u on u.id = p.id
  left join (select created_by, count(*) as cnt from public.songs group by created_by) s on s.created_by = p.id
  left join (select created_by, count(*) as cnt from public.slides group by created_by) sl on sl.created_by = p.id
  left join (select created_by, count(*) as cnt from public.saved_sections group by created_by) ss on ss.created_by = p.id
  left join (select created_by, count(*) as cnt from public.prayers group by created_by) pr on pr.created_by = p.id
  order by p.created_at desc;
end;
$$;

revoke all on function public.admin_list_users() from public;
grant execute on function public.admin_list_users() to authenticated;

-- Tạm khóa hoặc mở khóa tài khoản thường
create or replace function public.admin_set_user_active(
  target_user_id uuid,
  next_active boolean,
  note text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_role text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin privileges required' using errcode = '42501';
  end if;

  if target_user_id = auth.uid() then
    raise exception 'Cannot disable your own admin account' using errcode = 'P0001';
  end if;

  select role into v_target_role from public.profiles where id = target_user_id;
  if v_target_role is null then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  if v_target_role = 'admin' then
    raise exception 'Cannot disable an admin account' using errcode = 'P0001';
  end if;

  update public.profiles
  set
    is_active = next_active,
    admin_note = case when note is not null then nullif(trim(note), '') else admin_note end
  where id = target_user_id;

  return true;
end;
$$;

revoke all on function public.admin_set_user_active(uuid, boolean, text) from public;
grant execute on function public.admin_set_user_active(uuid, boolean, text) to authenticated;

-- Cập nhật ghi chú nội bộ của Admin về một tài khoản
create or replace function public.admin_update_user_note(
  target_user_id uuid,
  note text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin privileges required' using errcode = '42501';
  end if;

  update public.profiles
  set admin_note = nullif(trim(coalesce(note, '')), '')
  where id = target_user_id;

  return found;
end;
$$;

revoke all on function public.admin_update_user_note(uuid, text) from public;
grant execute on function public.admin_update_user_note(uuid, text) to authenticated;

-- Cấp / thay đổi quyền tài khoản (member / moderator / admin) — yêu cầu xác thực mật khẩu Admin ở tầng ứng dụng, không cho tự đổi quyền chính mình và không cho làm mất Admin hoạt động cuối cùng
create or replace function public.admin_set_user_role(
  target_user_id uuid,
  next_role text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target_role text;
  v_remaining_admins bigint;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin privileges required' using errcode = '42501';
  end if;

  if next_role not in ('member', 'moderator', 'admin') then
    raise exception 'Invalid target role' using errcode = '22023';
  end if;

  if target_user_id = auth.uid() then
    raise exception 'Cannot change your own role' using errcode = 'P0001';
  end if;

  select role into v_target_role from public.profiles where id = target_user_id for update;
  if v_target_role is null then
    raise exception 'User not found' using errcode = 'P0002';
  end if;

  if v_target_role = 'admin' and next_role <> 'admin' then
    select count(*) into v_remaining_admins
    from public.profiles
    where role = 'admin' and is_active = true and id <> target_user_id;

    if coalesce(v_remaining_admins, 0) < 1 then
      raise exception 'Cannot demote the last active admin account' using errcode = 'P0001';
    end if;
  end if;

  update public.profiles
  set role = next_role
  where id = target_user_id;

  return found;
end;
$$;

revoke all on function public.admin_set_user_role(uuid, text) from public;
grant execute on function public.admin_set_user_role(uuid, text) to authenticated;

-- Xóa vĩnh viễn tài khoản thường (cascade profiles, songs, slides, saved_sections)
create or replace function public.admin_delete_user(target_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_target_role text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin privileges required' using errcode = '42501';
  end if;

  if target_user_id = auth.uid() then
    raise exception 'Cannot delete your own account' using errcode = 'P0001';
  end if;

  select role into v_target_role from public.profiles where id = target_user_id;
  if v_target_role = 'admin' then
    raise exception 'Cannot delete an admin account' using errcode = 'P0001';
  end if;

  delete from auth.users where id = target_user_id;
  return found;
end;
$$;

revoke all on function public.admin_delete_user(uuid) from public;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- Quản lý bài hát (Chỉ người tạo mới có quyền chỉnh riêng tư; Admin và Quản trị viên chỉ xem hoặc xóa bài hát vi phạm)
create or replace function public.admin_moderate_song(
  target_song_id uuid,
  moderation_action text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pdf_url text;
begin
  if not public.is_moderator_or_admin() then
    raise exception 'Forbidden: Moderator or Admin privileges required' using errcode = '42501';
  end if;

  select pdf_url into v_pdf_url from public.songs where id = target_song_id;
  if not found then
    raise exception 'Song not found' using errcode = 'P0002';
  end if;

  if moderation_action = 'delete' then
    delete from public.songs where id = target_song_id;
    return v_pdf_url;
  else
    raise exception 'Only delete action is allowed for song moderation' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.admin_moderate_song(uuid, text) from public;
grant execute on function public.admin_moderate_song(uuid, text) to authenticated;

-- =====================================================================
-- 9. Thư mục & Kho lưu trữ hình ảnh (public.library_folders & public.library_images)
-- =====================================================================
create table if not exists public.library_folders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  parent_id uuid references public.library_folders (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint library_folders_no_self_parent check (parent_id is distinct from id)
);

create index if not exists idx_library_folders_owner_parent
  on public.library_folders (owner_id, parent_id, created_at asc);

create index if not exists idx_library_folders_public
  on public.library_folders (parent_id, created_at asc)
  where visibility = 'public';

drop trigger if exists set_library_folders_updated_at on public.library_folders;
create trigger set_library_folders_updated_at
  before update on public.library_folders
  for each row
  execute function public.handle_updated_at();

alter table public.library_folders enable row level security;

drop policy if exists "Users can read public or own library folders" on public.library_folders;
create policy "Users can read public or own library folders"
  on public.library_folders
  for select
  using (
    visibility = 'public'
    or owner_id = (select auth.uid())
  );

drop policy if exists "Users can insert own library folders" on public.library_folders;
create policy "Users can insert own library folders"
  on public.library_folders
  for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and (
      visibility = 'private'
      or public.is_moderator_or_admin()
    )
  );

drop policy if exists "Owners can update own library folders" on public.library_folders;
create policy "Owners can update own library folders"
  on public.library_folders
  for update
  to authenticated
  using (
    owner_id = (select auth.uid())
  )
  with check (
    owner_id = (select auth.uid())
    and (
      visibility = 'private'
      or public.is_moderator_or_admin()
    )
  );

drop policy if exists "Owners can delete own library folders" on public.library_folders;
create policy "Owners can delete own library folders"
  on public.library_folders
  for delete
  to authenticated
  using (
    owner_id = (select auth.uid())
  );

create table if not exists public.library_images (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  folder_id uuid references public.library_folders (id) on delete set null,
  object_path text not null unique,
  display_name text not null,
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  is_favorite boolean not null default false,
  storage_provider text not null default 'r2' check (storage_provider in ('r2', 'supabase')),
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  mime_type text not null default 'image/jpeg',
  width integer,
  height integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.library_images
  add column if not exists folder_id uuid references public.library_folders (id) on delete set null;
alter table public.library_images
  add column if not exists is_favorite boolean not null default false;
alter table public.library_images
  add column if not exists storage_provider text not null default 'r2' check (storage_provider in ('r2', 'supabase'));

create index if not exists idx_library_images_owner_created
  on public.library_images (owner_id, created_at desc);

create index if not exists idx_library_images_public_created
  on public.library_images (created_at desc)
  where visibility = 'public';

create index if not exists idx_library_images_folder
  on public.library_images (folder_id);

drop trigger if exists set_library_images_updated_at on public.library_images;
create trigger set_library_images_updated_at
  before update on public.library_images
  for each row
  execute function public.handle_updated_at();

alter table public.library_images enable row level security;

drop policy if exists "Users can read public or own library images" on public.library_images;
create policy "Users can read public or own library images"
  on public.library_images
  for select
  using (
    visibility = 'public'
    or owner_id = (select auth.uid())
  );

drop policy if exists "Users can insert library images with visibility check" on public.library_images;
create policy "Users can insert library images with visibility check"
  on public.library_images
  for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and (
      visibility = 'private'
      or public.is_moderator_or_admin()
    )
  );

drop policy if exists "Owners and moderators can update library images" on public.library_images;
create policy "Owners and moderators can update library images"
  on public.library_images
  for update
  to authenticated
  using (
    owner_id = (select auth.uid())
  )
  with check (
    owner_id = (select auth.uid())
    and (
      visibility = 'private'
      or public.is_moderator_or_admin()
    )
  );

drop policy if exists "Owners and moderators can delete library images" on public.library_images;
create policy "Owners and moderators can delete library images"
  on public.library_images
  for delete
  to authenticated
  using (
    owner_id = (select auth.uid())
  );

-- =====================================================================
-- 10. Các hàm RPC Quản trị nâng cao (Phân trang server, thống kê & sửa hồ sơ)
-- =====================================================================

-- Cập nhật thông tin hồ sơ được phép chỉnh sửa của người dùng từ Admin Dashboard
create or replace function public.admin_update_user_profile(
  target_user_id uuid,
  next_display_name text,
  next_saint_name text default null,
  next_phone text default null,
  next_parish_name text default null,
  next_diocese_name text default null,
  next_ministry_role text default null,
  next_note text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin privileges required' using errcode = '42501';
  end if;

  if char_length(trim(coalesce(next_display_name, ''))) < 2 then
    raise exception 'Display name too short' using errcode = '22023';
  end if;

  update public.profiles
  set
    display_name = left(trim(next_display_name), 80),
    saint_name = nullif(left(trim(coalesce(next_saint_name, '')), 60), ''),
    phone = nullif(left(trim(coalesce(next_phone, '')), 24), ''),
    parish_name = nullif(left(trim(coalesce(next_parish_name, '')), 120), ''),
    diocese_name = nullif(left(trim(coalesce(next_diocese_name, '')), 120), ''),
    ministry_role = nullif(left(trim(coalesce(next_ministry_role, '')), 80), ''),
    admin_note = nullif(left(trim(coalesce(next_note, '')), 400), '')
  where id = target_user_id;

  return found;
end;
$$;

revoke all on function public.admin_update_user_profile(uuid, text, text, text, text, text, text, text) from public;
grant execute on function public.admin_update_user_profile(uuid, text, text, text, text, text, text, text) to authenticated;

-- Truy vấn danh sách người dùng có tìm kiếm, lọc và phân trang trực tiếp tại Postgres
drop function if exists public.admin_query_users(text, text, text, text, integer, integer);
create or replace function public.admin_query_users(
  p_search text default '',
  p_role text default 'all',
  p_status text default 'all',
  p_sort text default 'newest',
  p_page integer default 1,
  p_page_size integer default 20
)
returns table (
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
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_needle text := lower(trim(coalesce(p_search, '')));
  v_limit integer := greatest(1, least(100, coalesce(p_page_size, 20)));
  v_offset integer := greatest(0, (greatest(1, coalesce(p_page, 1)) - 1) * v_limit);
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin privileges required' using errcode = '42501';
  end if;

  return query
  with filtered as (
    select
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
      p.created_at,
      p.updated_at,
      u.email_confirmed_at,
      u.last_sign_in_at
    from public.profiles p
    left join auth.users u on u.id = p.id
    where
      (p_role = 'all' or p.role = p_role)
      and (
        p_status = 'all'
        or (p_status = 'active' and p.is_active = true)
        or (p_status = 'disabled' and p.is_active = false)
      )
      and (
        v_needle = ''
        or lower(coalesce(p.display_name, '')) like '%' || v_needle || '%'
        or lower(coalesce(p.email, '')) like '%' || v_needle || '%'
        or lower(coalesce(p.parish_name, '')) like '%' || v_needle || '%'
      )
  )
  select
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
    f.created_at,
    f.updated_at,
    f.email_confirmed_at,
    f.last_sign_in_at,
    coalesce(s.cnt, 0)::bigint as songs_count,
    coalesce(sl.cnt, 0)::bigint as slides_count,
    coalesce(ss.cnt, 0)::bigint as sections_count,
    coalesce(pr.cnt, 0)::bigint as prayers_count,
    count(*) over ()::bigint as total_count
  from filtered f
  left join (select created_by, count(*) as cnt from public.songs group by created_by) s on s.created_by = f.id
  left join (select created_by, count(*) as cnt from public.slides group by created_by) sl on sl.created_by = f.id
  left join (select created_by, count(*) as cnt from public.saved_sections group by created_by) ss on ss.created_by = f.id
  left join (select created_by, count(*) as cnt from public.prayers group by created_by) pr on pr.created_by = f.id
  order by
    case when p_sort = 'oldest' then f.created_at end asc,
    case when p_sort = 'name_asc' then lower(f.display_name) end asc,
    f.created_at desc
  limit v_limit
  offset v_offset;
end;
$$;

revoke all on function public.admin_query_users(text, text, text, text, integer, integer) from public;
grant execute on function public.admin_query_users(text, text, text, text, integer, integer) to authenticated;

-- Buộc PostgREST tải lại schema cache ngay lập tức sau khi thay đổi cột / hàm
notify pgrst, 'reload schema';
