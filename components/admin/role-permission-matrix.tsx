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
    description: "Toàn quyền tạo, chỉnh sửa và quản lý bài trình chiếu, slide nhỏ của riêng mình.",
    member: true,
    moderator: true,
    admin: true,
  },
  {
    group: "Tài khoản & Lưu trữ",
    capability: "Quản lý hồ sơ cá nhân & tải ảnh Riêng tư",
    description: "Chỉ chủ sở hữu mới có quyền xem và quản lý hình ảnh riêng tư của mình.",
    member: true,
    moderator: true,
    admin: true,
  },
  {
    group: "Kho hình ảnh",
    capability: "Đăng tải & chuyển đổi ảnh Công khai dùng chung",
    description: "Cho phép chia sẻ hình ảnh và thư mục công khai cho toàn bộ thành viên sử dụng.",
    member: false,
    moderator: true,
    admin: true,
  },
  {
    group: "Kiểm duyệt nội dung",
    capability: "Kiểm duyệt Bài hát vi phạm trong hệ thống",
    description: "Gỡ bài hát vi phạm khỏi hệ thống và tự động lưu vào Nhật ký quản trị.",
    member: false,
    moderator: true,
    admin: true,
  },
  {
    group: "Quản trị tài khoản",
    capability: "Xem danh sách người dùng, chỉnh sửa hồ sơ, khóa/mở khóa, xóa tài khoản",
    description: "Chỉ Quản trị viên mới được phép thao tác; không cho phép khóa hoặc xóa tài khoản Quản trị viên.",
    member: false,
    moderator: false,
    admin: true,
  },
  {
    group: "Phân quyền hệ thống",
    capability: "Thay đổi vai trò (Member / Moderator / Admin)",
    description: "Yêu cầu xác thực lại mật khẩu quản trị và bảo vệ tài khoản Quản trị viên cuối cùng.",
    member: false,
    moderator: false,
    admin: true,
  },
  {
    group: "Kiểm toán & Bảo mật",
    capability: "Truy cập Nhật ký quản trị",
    description: "Chỉ Quản trị viên được xem lịch sử; mọi thao tác quan trọng đều được lưu lại tự động.",
    member: false,
    moderator: "Chỉ ghi khi kiểm duyệt",
    admin: true,
  },
];

function renderCell(val: boolean | string) {
  if (val === true) {
    return (
      <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
        <Check className="size-3.5" aria-label="Được phép" />
      </span>
    );
  }
  if (val === false) {
    return (
      <span className="inline-flex size-6 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <Minus className="size-3.5" aria-label="Không được phép" />
      </span>
    );
  }
  return (
    <span className="inline-block rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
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
      summary: "Quản trị viên nội dung phụ trách ảnh công khai dùng chung và kiểm duyệt bài hát.",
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
            <div key={card.role} className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold", meta.badgeClass)}>
                  <span className={cn("size-1.5 rounded-full", meta.dotClass)} />
                  {meta.label}
                </span>
                <span className="text-sm font-extrabold tabular-nums text-slate-900">{card.count}</span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-500">{card.summary}</p>
            </div>
          );
        })}
      </div>

      {/* Enforcement Matrix */}
      <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-violet-600" />
            <h2 className="text-sm font-bold text-slate-900">Bảng phân quyền hệ thống</h2>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
            <Lock className="size-3" /> Tự động kiểm soát quyền truy cập ở mọi thao tác
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">Quyền hạn &amp; Nghiệp vụ</th>
                <th className="w-28 px-3 py-3 text-center">Member</th>
                <th className="w-36 px-3 py-3 text-center">Moderator</th>
                <th className="w-28 px-3 py-3 text-center">Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PERMISSION_ROWS.map((row) => (
                <tr key={row.capability} className="transition hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-violet-700">
                      {row.group}
                    </span>
                    <p className="mt-0.5 font-semibold text-slate-900">{row.capability}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{row.description}</p>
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
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-2xs">
        <Shield className="mt-0.5 size-4 shrink-0 text-violet-600" />
        <div className="space-y-1 leading-relaxed">
          <p className="font-bold text-slate-900">Chính sách an toàn quản trị đang áp dụng:</p>
          <p className="text-slate-500">
            • Không cho phép tự thay đổi vai trò, tự khóa hoặc tự xóa tài khoản quản trị của chính mình. • Hệ thống luôn giữ lại ít nhất một tài khoản quản trị đang hoạt động. • Mọi thao tác đổi vai trò đều yêu cầu nhập lại mật khẩu xác nhận để đảm bảo an toàn.
          </p>
        </div>
      </div>
    </div>
  );
}
