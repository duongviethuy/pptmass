import { createClient } from "@/lib/supabase/server";

export type CurrentUser = { id: string; name: string; email: string };

/**
 * Đọc người dùng đang đăng nhập. Phụ thuộc request nên phải gọi bên trong <Suspense>.
 * `use cache: private` cho phép đọc cookies và dùng thời gian (Supabase kiểm tra hạn token)
 * trong lúc prerender/prefetch; kết quả chỉ được giữ theo từng phiên, không lưu chung trên server.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  "use cache: private";

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return null;

  const email = typeof claims.email === "string" ? claims.email : "";
  const metadata = (claims.user_metadata ?? {}) as Record<string, unknown>;
  const name =
    [metadata.display_name, metadata.full_name, metadata.name].find((value): value is string => typeof value === "string" && value.trim().length > 0) ??
    email.split("@")[0];

  return { id: claims.sub, name, email };
}

export type UserRole = "member" | "moderator" | "admin";

/** Đọc vai trò hiện tại của tài khoản từ `public.profiles` (`admin` | `moderator` | `member`). */
export async function getUserRole(userId?: string): Promise<UserRole> {
  "use cache: private";

  if (!userId) return "member";

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return "member";
    console.error("[auth] Failed to check user role:", error.code, error.message);
    return "member";
  }

  if (data?.is_active === false) return "member";
  if (data?.role === "admin") return "admin";
  if (data?.role === "moderator") return "moderator";
  return "member";
}

/** Kiểm tra tài khoản hiện tại có quyền Admin tối cao (`role = 'admin'`) hay không. */
export async function isAdminUser(userId?: string): Promise<boolean> {
  const role = await getUserRole(userId);
  return role === "admin";
}

/** Kiểm tra tài khoản hiện tại có quyền Quản trị viên nội dung (`moderator`) hoặc `admin` hay không. */
export async function isModeratorOrAdmin(userId?: string): Promise<boolean> {
  const role = await getUserRole(userId);
  return role === "admin" || role === "moderator";
}

const PROFILE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Tra cứu tên hiển thị (`display_name`) từ bảng `public.profiles` theo danh sách UUID.
 * Dùng RPC `get_profile_display_names` (SECURITY DEFINER) để đọc được tên tác giả của bài hát/kinh công khai
 * mà không để lộ thông tin cá nhân khác (email, số điện thoại, ngày sinh...).
 */
export async function resolveProfileDisplayNames(
  userIds: Array<string | null | undefined>,
  fallbackUsers?: Array<{ id: string; name: string }>,
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (fallbackUsers) {
    for (const user of fallbackUsers) {
      if (user.id && user.name.trim()) {
        result.set(user.id, user.name.trim());
      }
    }
  }

  const uniqueIds = Array.from(
    new Set(
      userIds
        .filter((id): id is string => typeof id === "string" && PROFILE_UUID_RE.test(id.trim()))
        .map((id) => id.trim()),
    ),
  );
  if (uniqueIds.length === 0) return result;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_profile_display_names", {
    user_ids: uniqueIds,
  });

  if (!error && Array.isArray(data)) {
    for (const row of data as Array<{ id?: string; display_name?: string | null }>) {
      if (row.id && typeof row.display_name === "string" && row.display_name.trim()) {
        result.set(row.id, row.display_name.trim());
      }
    }
    return result;
  }

  // Fallback an toàn nếu hàm RPC chưa được tạo trong SQL Editor (vẫn tra cứu được hồ sơ của chính người dùng)
  const { data: fallbackRows } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", uniqueIds);

  if (Array.isArray(fallbackRows)) {
    for (const row of fallbackRows as Array<{ id?: string; display_name?: string | null }>) {
      if (row.id && typeof row.display_name === "string" && row.display_name.trim()) {
        result.set(row.id, row.display_name.trim());
      }
    }
  }

  return result;
}
