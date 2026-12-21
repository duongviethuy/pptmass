import { cacheTag } from "next/cache";
import { cookies } from "next/headers";

import { isValidUuid } from "@/lib/format";
import { normalizeAvatarDisplayUrl } from "@/lib/library-images";
import type { SlideAspectRatio, SlidePadding } from "@/lib/pptmass-types";
import { DEFAULT_SLIDE_PADDING, normalizeAspectRatio, normalizeSlidePadding } from "@/lib/slide-utils";
import { isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_FAVORITE_COLOR,
  FAVORITE_COLOR_COOKIE_NAME,
  normalizeFavoriteColor,
  parseFavoriteColorCookie,
} from "@/lib/theme-colors";

export type UserRole = "member" | "moderator" | "admin";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
  favoriteColor: string;
  defaultAspectRatio: SlideAspectRatio;
  defaultSlidePadding: SlidePadding;
};

/**
 * Đọc người dùng đang đăng nhập kèm ảnh đại diện và màu yêu thích từ `public.profiles`.
 * Phụ thuộc request nên phải gọi bên trong <Suspense>.
 * `use cache: private` cho phép đọc cookies và dùng thời gian (Supabase kiểm tra hạn token)
 * trong lúc prerender/prefetch; kết quả chỉ được giữ theo từng phiên, không lưu chung trên server.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  "use cache: private";
  cacheTag("current-user");

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) return null;

  const cookieStore = await cookies();
  const cookieColor = parseFavoriteColorCookie(
    cookieStore.get(FAVORITE_COLOR_COOKIE_NAME)?.value,
    claims.sub,
  );

  const email = typeof claims.email === "string" ? claims.email : "";
  const metadata = (claims.user_metadata ?? {}) as Record<string, unknown>;
  const metaName =
    [metadata.display_name, metadata.full_name, metadata.name].find(
      (value): value is string => typeof value === "string" && value.trim().length > 0,
    ) ??
    email.split("@")[0] ??
    "Thành viên";
  const metaAvatar =
    typeof metadata.avatar_url === "string" && metadata.avatar_url.trim().length > 0
      ? metadata.avatar_url.trim()
      : undefined;
  const metaColor =
    typeof metadata.favorite_color === "string" && metadata.favorite_color.trim().length > 0
      ? metadata.favorite_color.trim()
      : DEFAULT_FAVORITE_COLOR;

  const { data: profileRow } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", claims.sub)
    .maybeSingle();

  const row = (profileRow ?? null) as {
    display_name?: string | null;
    avatar_url?: string | null;
    favorite_color?: string | null;
    default_aspect_ratio?: string | null;
    default_slide_padding?: Partial<SlidePadding> | null;
    role?: string | null;
    is_active?: boolean | null;
  } | null;

  const role: UserRole =
    row?.is_active === false
      ? "member"
      : row?.role === "admin"
        ? "admin"
        : row?.role === "moderator"
          ? "moderator"
          : "member";

  const name =
    typeof row?.display_name === "string" && row.display_name.trim().length > 0
      ? row.display_name.trim()
      : metaName;
  const rawAvatarUrl =
    row && "avatar_url" in row
      ? typeof row.avatar_url === "string" && row.avatar_url.trim().length > 0
        ? row.avatar_url.trim()
        : undefined
      : metaAvatar;
  const avatarUrl = rawAvatarUrl ? normalizeAvatarDisplayUrl(rawAvatarUrl) || undefined : undefined;
  const dbColor =
    typeof row?.favorite_color === "string" && row.favorite_color.trim().length > 0
      ? row.favorite_color.trim()
      : null;
  const favoriteColor = normalizeFavoriteColor(cookieColor ?? dbColor ?? metaColor);
  const rawAspect =
    row?.default_aspect_ratio ??
    (typeof metadata.default_aspect_ratio === "string" ? metadata.default_aspect_ratio : undefined);
  const defaultAspectRatio: SlideAspectRatio = normalizeAspectRatio(rawAspect);
  const rawPadding =
    row?.default_slide_padding ??
    (metadata.default_slide_padding && typeof metadata.default_slide_padding === "object"
      ? (metadata.default_slide_padding as Partial<SlidePadding>)
      : null);
  const defaultSlidePadding: SlidePadding = rawPadding
    ? normalizeSlidePadding(rawPadding)
    : { ...DEFAULT_SLIDE_PADDING };

  return {
    id: claims.sub,
    name,
    email,
    role,
    ...(avatarUrl ? { avatarUrl } : {}),
    favoriteColor,
    defaultAspectRatio,
    defaultSlidePadding,
  };
}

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
    if (isMissingTableError(error)) return "member";
    console.error("[auth] Failed to check user role:", error.code, error.message);
    return "member";
  }

  if (data?.is_active === false) return "member";
  if (data?.role === "admin") return "admin";
  if (data?.role === "moderator") return "moderator";
  return "member";
}

/** Kiểm tra tài khoản hiện tại có quyền Quản trị viên nội dung (`moderator`) hoặc `admin` hay không. */
export async function isModeratorOrAdmin(userId?: string): Promise<boolean> {
  const role = await getUserRole(userId);
  return role === "admin" || role === "moderator";
}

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
        .filter((id): id is string => isValidUuid(id))
        .map((id) => id.trim())
        .filter((id) => !result.has(id)),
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
