"use client";

import { Check, Lock, Minus, Shield, ShieldCheck } from "lucide-react";

import { ROLE_BADGE_META } from "@/components/admin/admin-types";
import { cn } from "@/lib/utils";

type PermissionRow = {
  group: string;
  capability: string;
  description: string;
  member: boolean | string;
  moderator: boolean | string;
  admin: boolean | string;
};

const PERMISSION_ROWS: PermissionRow[] = [
  {
    group: "Không gian làm việc",
    capability: "Soạn & trình chiếu Thánh lễ, lưu Slide nhỏ",
    description: "Toàn quyền trên dữ liệu bài trình chiếu và mẫu cá nhân của chính mình (RLS owner_id).",
    member: true,
    moderator: true,
    admin: true,
  },
  {
    group: "Tài khoản & Lưu trữ",
    capability: "Quản lý hồ sơ cá nhân & tải ảnh Riêng tư",
    description: "Ảnh riêng tư được bảo vệ qua cổng kiểm quyền /api/images/[id] + Signed URL ngắn hạn.",
    member: true,
    moderator: true,
    admin: true,
  },
  {
    group: "Kho hình ảnh",
    capability: "Đăng tải & chuyển đổi ảnh Công khai dùng chung",
    description: "Thực thi đồng thời tại API upload/PATCH và RLS bảng public.library_images.",
    member: false,
    moderator: true,
    admin: true,
  },
  {
    group: "Kiểm duyệt nội dung",
    capability: "Quản lý Kinh phụng vụ & kiểm duyệt Bài hát vi phạm",
    description: "Thêm/sửa/xóa Kinh dùng chung; gỡ bài hát vi phạm qua RPC admin_moderate_song.",
    member: false,
    moderator: true,
    admin: true,
  },
  {
    group: "Quản trị tài khoản",
    capability: "Xem danh sách người dùng, chỉnh sửa hồ sơ, khóa/mở khóa, xóa tài khoản",
    description: "Bảo vệ bằng RPC SECURITY DEFINER kiểm tra public.is_admin(); cấm khóa hoặc xóa Admin.",
    member: false,
    moderator: false,
    admin: true,
  },
  {
    group: "Phân quyền hệ thống",
    capability: "Thay đổi vai trò (Member / Moderator / Admin)",
    description: "Bắt buộc xác thực lại mật khẩu gắn với phiên Admin hiện tại + bảo vệ Admin cuối cùng.",
    member: false,
    moderator: false,
    admin: true,
  },
  {
    group: "Kiểm toán & Bảo mật",
    capability: "Truy cập Nhật ký quản trị (Audit Logs)",
    description: "Chỉ Admin được đọc nhật ký; mọi thao tác nhạy cảm đều tự động ghi vết bất biến.",
    member: false,
    moderator: "Chỉ ghi khi kiểm duyệt",
    admin: true,
  },
];

function renderCell(val: boolean | string) {
  if (val === true) {
    return (
      <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
        <Check className="size-3.5" aria-label="Được phép" />
      </span>
    );
  }
  if (val === false) {
    return (
      <span className="inline-flex size-6 items-center justify-center rounded-full bg-slate-800/80 text-slate-500">
        <Minus className="size-3.5" aria-label="Không được phép" />
      </span>
    );
  }
  return (
    <span className="inline-block rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
      {val}
    </span>
  );
}

export function RolePermissionMatrix({
  adminCount,
  moderatorCount,
  memberCount,
}: {
  adminCount: number;
  moderatorCount: number;
  memberCount: number;
}) {
  const roleCards = [
    {
      role: "member" as const,
      count: memberCount,
      summary: "Người dùng tiêu chuẩn soạn bài trình chiếu, bài hát và quản lý kho ảnh riêng tư cá nhân.",
    },
    {
      role: "moderator" as const,
      count: moderatorCount,
      summary: "Quản trị viên nội dung phụ trách Kinh phụng vụ, ảnh công khai dùng chung và kiểm duyệt bài hát.",
    },
    {
      role: "admin" as const,
      count: adminCount,
      summary: "Quản trị hệ thống toàn quyền quản lý người dùng, phân quyền (kèm xác thực lại mật khẩu) và kiểm toán.",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Role Summary Cards */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {roleCards.map((card) => {
          const meta = ROLE_BADGE_META[card.role];
          return (
            <div key={card.role} className="rounded-xl border border-slate-800/90 bg-[#0f1624] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold", meta.badgeClass)}>
                  <span className={cn("size-1.5 rounded-full", meta.dotClass)} />
                  {meta.label}
                </span>
                <span className="text-sm font-extrabold tabular-nums text-white">{card.count}</span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-400">{card.summary}</p>
            </div>
          );
        })}
      </div>

      {/* Enforcement Matrix */}
      <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0f1624]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-violet-400" />
            <h2 className="text-sm font-bold text-white">Ma trận phân quyền hệ thống (RBAC + Postgres RLS)</h2>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
            <Lock className="size-3" /> Thực thi tại Server Actions, Route Handlers &amp; Database RLS
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800/90 bg-slate-900/60 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3">Quyền hạn &amp; Nghiệp vụ</th>
                <th className="w-28 px-3 py-3 text-center">Member</th>
                <th className="w-36 px-3 py-3 text-center">Moderator</th>
                <th className="w-28 px-3 py-3 text-center">Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {PERMISSION_ROWS.map((row) => (
                <tr key={row.capability} className="transition hover:bg-slate-900/40">
                  <td className="px-5 py-3.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-violet-300/90">
                      {row.group}
                    </span>
                    <p className="mt-0.5 font-semibold text-slate-100">{row.capability}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{row.description}</p>
                  </td>
                  <td className="px-3 py-3.5 text-center">{renderCell(row.member)}</td>
                  <td className="px-3 py-3.5 text-center">{renderCell(row.moderator)}</td>
                  <td className="px-3 py-3.5 text-center">{renderCell(row.admin)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Security Guardrails Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-slate-800/90 bg-slate-900/50 p-4 text-xs text-slate-300">
        <Shield className="mt-0.5 size-4 shrink-0 text-violet-400" />
        <div className="space-y-1 leading-relaxed">
          <p className="font-bold text-white">Chính sách an toàn quản trị đang áp dụng:</p>
          <p className="text-slate-400">
            • Không cho phép tự thay đổi vai trò, tự khóa hoặc tự xóa tài khoản Admin của chính mình. • Chặn hạ quyền tài khoản Admin hoạt động cuối cùng ở tầng cơ sở dữ liệu. • Mọi thao tác nâng/hạ quyền đều yêu cầu xác thực lại mật khẩu gắn trực tiếp với UUID phiên Admin hiện tại và giới hạn tần suất chống dò mật khẩu.
          </p>
        </div>
      </div>
    </div>
  );
}
