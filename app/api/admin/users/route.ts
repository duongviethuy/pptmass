import { unstable_rethrow } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";

import { queryAdminUsersPage } from "@/lib/admin";
import type { UserRole } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireAuthorizedUser } from "@/lib/server-actions";

/**
 * GET /api/admin/users — Truy vấn danh sách tài khoản có tìm kiếm, lọc và phân trang ở phía server.
 * Chỉ dành riêng cho tài khoản có quyền `admin` (kiểm tra từ cơ sở dữ liệu).
 */
export async function GET(request: NextRequest) {
  try {
    const admin = await requireAuthorizedUser(["admin"]);
    if (!admin) {
      return NextResponse.json({ error: "Chỉ Admin mới có quyền truy cập danh sách người dùng." }, { status: 403 });
    }

    const rate = checkRateLimit(`admin-users-query:${admin.id}`, { limit: 120, windowMs: 60_000 });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Truy vấn quá nhanh. Vui lòng thử lại sau ${rate.retryAfterSeconds} giây.` },
        { status: 429 },
      );
    }

    const sp = request.nextUrl.searchParams;
    const search = sp.get("search")?.trim() ?? "";
    const rawRole = sp.get("role")?.trim() ?? "all";
    const rawStatus = sp.get("status")?.trim() ?? "all";
    const rawSort = sp.get("sort")?.trim() ?? "newest";
    const page = Number.parseInt(sp.get("page") ?? "1", 10) || 1;
    const pageSize = Number.parseInt(sp.get("pageSize") ?? "15", 10) || 15;

    const role = (["all", "admin", "moderator", "member"].includes(rawRole) ? rawRole : "all") as "all" | UserRole;
    const status = (["all", "active", "disabled"].includes(rawStatus) ? rawStatus : "all") as
      | "all"
      | "active"
      | "disabled";
    const sort = (["newest", "oldest", "name_asc"].includes(rawSort) ? rawSort : "newest") as
      | "newest"
      | "oldest"
      | "name_asc";

    const result = await queryAdminUsersPage({
      search,
      role,
      status,
      sort,
      page,
      pageSize,
    });

    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    unstable_rethrow(error);
    console.error("[api/admin/users] Failed to query paginated users:", error);
    return NextResponse.json({ error: "Không thể tải danh sách người dùng." }, { status: 500 });
  }
}
