-- Migration: Phân quyền Thư mục kiểu Google Drive & đồng bộ kế thừa Công khai/Riêng tư
-- Bất biến bảo mật:
-- 1. Chỉ Admin / Quản trị viên (moderator) mới được tạo hoặc chuyển thư mục sang `public`.
-- 2. Thư mục con luôn kế thừa `visibility` từ thư mục cha.
-- 3. Mọi ảnh nằm trong thư mục luôn có cùng `visibility` với thư mục đó (cả khi tạo, di chuyển hay đổi chế độ thư mục).

create index if not exists library_folders_parent_id_idx on public.library_folders (parent_id);
create index if not exists library_folders_visibility_idx on public.library_folders (visibility);
create index if not exists library_images_folder_id_idx on public.library_images (folder_id);

-- 1. BEFORE INSERT OR UPDATE trên library_folders:
--    - Nếu có thư mục cha: ép kế thừa visibility của thư mục cha (chặn tạo/đổi thư mục con lệch quyền cha).
--    - Chống gán parent_id trỏ vào chính nó.
create or replace function public.enforce_library_folder_visibility()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_parent_visibility text;
  v_parent_owner uuid;
begin
  if new.parent_id is not null then
    if new.parent_id = new.id then
      raise exception 'Không thể đặt thư mục làm thư mục cha của chính nó.';
    end if;

    select visibility, owner_id
    into v_parent_visibility, v_parent_owner
    from public.library_folders
    where id = new.parent_id;

    if v_parent_visibility is null then
      raise exception 'Thư mục cha không tồn tại.';
    end if;

    if v_parent_owner <> new.owner_id then
      raise exception 'Thư mục cha không thuộc cùng chủ sở hữu.';
    end if;

    new.visibility := v_parent_visibility;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_library_folder_visibility on public.library_folders;
create trigger trg_enforce_library_folder_visibility
before insert or update of parent_id, visibility on public.library_folders
for each row
execute function public.enforce_library_folder_visibility();

-- 2. AFTER UPDATE OF visibility trên library_folders:
--    - Tự động đồng bộ visibility xuống toàn bộ thư mục con cháu và toàn bộ ảnh bên trong.
create or replace function public.cascade_library_folder_visibility()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.visibility is distinct from old.visibility then
    -- Đồng bộ trực tiếp các thư mục con cấp 1 (trigger sẽ tự lan tiếp xuống cấp sâu hơn)
    update public.library_folders
    set visibility = new.visibility
    where parent_id = new.id
      and owner_id = new.owner_id
      and visibility is distinct from new.visibility;

    -- Đồng bộ toàn bộ hình ảnh nằm trong thư mục hiện tại
    update public.library_images
    set visibility = new.visibility
    where folder_id = new.id
      and owner_id = new.owner_id
      and visibility is distinct from new.visibility;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_cascade_library_folder_visibility on public.library_folders;
create trigger trg_cascade_library_folder_visibility
after update of visibility on public.library_folders
for each row
execute function public.cascade_library_folder_visibility();

-- 3. BEFORE INSERT OR UPDATE OF folder_id, visibility trên library_images:
--    - Nếu ảnh nằm trong thư mục (folder_id IS NOT NULL), ép visibility của ảnh luôn khớp với thư mục đó.
create or replace function public.enforce_library_image_folder_visibility()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_folder_visibility text;
  v_folder_owner uuid;
begin
  if new.folder_id is not null then
    select visibility, owner_id
    into v_folder_visibility, v_folder_owner
    from public.library_folders
    where id = new.folder_id;

    if v_folder_visibility is null then
      raise exception 'Thư mục lưu trữ không tồn tại.';
    end if;

    if v_folder_owner <> new.owner_id then
      raise exception 'Không thể đặt hình ảnh vào thư mục không thuộc quyền sở hữu của bạn.';
    end if;

    new.visibility := v_folder_visibility;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_library_image_folder_visibility on public.library_images;
create trigger trg_enforce_library_image_folder_visibility
before insert or update of folder_id, visibility on public.library_images
for each row
execute function public.enforce_library_image_folder_visibility();

-- 4. Đồng bộ lại dữ liệu hiện có (nếu trước đây có ảnh trong thư mục bị lệch visibility với thư mục chứa nó)
update public.library_images as img
set visibility = f.visibility
from public.library_folders as f
where img.folder_id = f.id
  and img.owner_id = f.owner_id
  and img.visibility is distinct from f.visibility;
