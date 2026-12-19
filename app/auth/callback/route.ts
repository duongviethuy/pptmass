import { NextResponse, type NextRequest } from "next/server";

import { resolveOriginFromHeaders } from "@/lib/server-actions";
import { createClient } from "@/lib/supabase/server";

/** Nhận mã xác nhận email từ Supabase và đổi thành session (hỗ trợ chạy sau Reverse Proxy / Nginx / Cloudflare / Vercel). */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const vercelProdUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : undefined;
  const origin = resolveOriginFromHeaders({
    forwardedHost: request.headers.get("x-forwarded-host"),
    forwardedProto: request.headers.get("x-forwarded-proto"),
    host: request.headers.get("host"),
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL || vercelProdUrl,
    fallbackOrigin: request.nextUrl.origin,
  });
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  const safeNext = next?.startsWith("/") && !next.startsWith("//") ? next : "/";

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      if (data.user) {
        const { data: profileStatus } = await supabase
          .from("profiles")
          .select("is_active")
          .eq("id", data.user.id)
          .maybeSingle();

        if (profileStatus && profileStatus.is_active === false) {
          await supabase.auth.signOut();
          return NextResponse.redirect(`${origin}/login?error=account_disabled`);
        }
      }
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback`);
}
