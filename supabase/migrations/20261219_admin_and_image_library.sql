-- =====================================================================
-- Migration: Admin Dashboard Hardening & Enterprise Image Library (Folders, Favorites, Private Fallback)
-- Chạy an toàn nhiều lần (idempotent). Không xóa bất kỳ dữ liệu hiện có nào.
-- =====================================================================

-- 1. Khóa riêng tư bucket dự phòng Supabase Storage `mass-images`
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

-- 2. Bảng thư mục hình ảnh `public.library_folders`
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
  using (owner_id = (select auth.uid()))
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
  using (owner_id = (select auth.uid()));

-- 3. Mở rộng bảng `public.library_images` (folder_id, is_favorite, storage_provider)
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

create index if not exists idx_library_images_folder
  on public.library_images (folder_id);

-- 4. Bảo vệ Admin cuối cùng & RPC quản trị phân trang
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

notify pgrst, 'reload schema';
