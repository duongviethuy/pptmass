import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const AUTH_ROUTES = ["/login", "/sign-up"];
const PUBLIC_PREFIXES = ["/auth"];

/** Làm mới session Supabase trên mỗi request và chuyển hướng lạc quan (optimistic) theo trạng thái đăng nhập. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Quan trọng: gọi ngay sau khi tạo client, không chèn logic nào ở giữa.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const isSignedIn = Boolean(claims);
  const { pathname } = request.nextUrl;

  const isAuthRoute = AUTH_ROUTES.includes(pathname);
  const isPublic = isAuthRoute || PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  // Nếu Supabase fallback trả mã xác nhận (?code=...) về trang chủ "/" thay vì "/auth/callback", chuyển tiếp để không mất mã kích hoạt.
  if (pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const callbackUrl = request.nextUrl.clone();
    callbackUrl.pathname = "/auth/callback";
    return NextResponse.redirect(callbackUrl);
  }

  if (!isSignedIn && !isPublic) return redirectKeepingCookies(request, response, "/login");

  // Kiểm tra trạng thái hoạt động của tài khoản: nếu đã bị Admin tạm khóa -> đăng xuất & chặn truy cập ngay lập tức
  if (isSignedIn && claims?.sub && !pathname.startsWith("/auth")) {
    const { data: profileStatus } = await supabase
      .from("profiles")
      .select("is_active")
      .eq("id", claims.sub)
      .maybeSingle();

    if (profileStatus && profileStatus.is_active === false) {
      await supabase.auth.signOut();
      return redirectKeepingCookies(request, response, "/login?error=account_disabled");
    }
  }

  if (isSignedIn && isAuthRoute) return redirectKeepingCookies(request, response, "/");

  return response;
}

function redirectKeepingCookies(request: NextRequest, source: NextResponse, targetPathWithQuery: string) {
  const [pathname, rawSearch] = targetPathWithQuery.split("?");
  const url = request.nextUrl.clone();
  url.pathname = pathname || "/";
  url.search = rawSearch ? `?${rawSearch}` : "";
  const redirect = NextResponse.redirect(url);
  source.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
