"use client";

import {
  Activity,
  ArrowRight,
  Ban,
  BookHeart,
  Database,
  HardDrive,
  History,
  Music2,
  Presentation,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";

import { AUDIT_ACTION_DARK_META, type AdminSectionId } from "@/components/admin/admin-types";
import type { AdminAuditLogItem, AdminSystemStats } from "@/lib/admin";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

type AdminOverviewProps = {
  stats: AdminSystemStats;
  recentAuditLogs: AdminAuditLogItem[];
  storageConfigured: boolean;
  serviceRoleConfigured: boolean;
  rpcMissing: boolean;
  onNavigate: (section: AdminSectionId) => void;
};

export function AdminOverview({
  stats,
  recentAuditLogs,
  storageConfigured,
  serviceRoleConfigured,
  rpcMissing,
  onNavigate,
}: AdminOverviewProps) {
  const maxDailySignup = Math.max(1, ...stats.signupTrend.map((d) => d.count));

  const primaryKpis = [
    {
      label: "Tổng người dùng",
      value: stats.totalUsers,
      sub: `+${stats.newUsersLast7Days} trong 7 ngày qua`,
      icon: Users,
      iconTone: "bg-violet-500/15 text-violet-300 border-violet-500/25",
    },
    {
      label: "Đang hoạt động",
      value: stats.activeUsers,
      sub: `${stats.totalUsers > 0 ? Math.round((stats.activeUsers / stats.totalUsers) * 100) : 0}% tổng tài khoản`,
      icon: UserCheck,
      iconTone: "bg-emerald-500/15 text-emerald-300 border-emerald-500/25",
    },
    {
      label: "Bị vô hiệu hóa",
      value: stats.disabledUsers,
      sub: stats.disabledUsers > 0 ? "Đã thu hồi quyền truy cập" : "Không có tài khoản bị khóa",
      icon: Ban,
      iconTone: "bg-amber-500/15 text-amber-300 border-amber-500/25",
    },
    {
      label: "Admin & Moderator",
      value: `${stats.adminUsers} / ${stats.moderatorUsers}`,
      sub: `${stats.adminUsers} Admin · ${stats.moderatorUsers} Moderator`,
      icon: ShieldCheck,
      iconTone: "bg-sky-500/15 text-sky-300 border-sky-500/25",
    },
  ];

  const resourceStats = [
    { label: "Bài trình chiếu", value: stats.totalSlides, icon: Presentation },
    { label: "Bài hát (Công khai)", value: `${stats.totalSongs} (${stats.publicSongs})`, icon: Music2 },
    { label: "Kinh phụng vụ", value: stats.totalPrayers, icon: BookHeart },
    {
      label: "Lưu trữ R2",
      value: `${formatFileSize(stats.totalStorageBytes)} · ${stats.totalStorageFiles} tệp`,
      icon: HardDrive,
    },
  ];

  return (
    <div className="space-y-6">
      {rpcMissing && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          Một số hàm RPC quản trị mới chưa được cập nhật trên Supabase. Hãy chạy file{" "}
          <code className="font-mono font-bold text-amber-100">
            supabase/migrations/20261219_admin_and_image_library.sql
          </code>{" "}
          trong Supabase SQL Editor để kích hoạt đầy đủ phân trang server và bảo vệ Admin cuối cùng.
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {primaryKpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="rounded-xl border border-slate-800/90 bg-[#0f1624] p-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-slate-400">{item.label}</p>
                <span className={cn("flex size-8 items-center justify-center rounded-lg border", item.iconTone)}>
                  <Icon className="size-4" />
                </span>
              </div>
              <p className="mt-2.5 text-2xl font-extrabold tracking-tight tabular-nums text-white">
                {item.value}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">{item.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Growth Chart + System Health & Resources */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        {/* 14-day User Registration Chart */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0f1624] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="size-4 text-violet-400" />
                <h2 className="text-sm font-bold text-white">Tăng trưởng đăng ký (14 ngày gần nhất)</h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {stats.newUsersLast30Days} người dùng mới trong 30 ngày · Dữ liệu thời gian thực từ cơ sở dữ liệu
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("users")}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              Quản lý người dùng <ArrowRight className="size-3.5" />
            </button>
          </div>

          {stats.signupTrend.length === 0 ? (
            <div className="mt-6 flex h-40 items-center justify-center rounded-lg border border-dashed border-slate-800 text-xs text-slate-500">
              Chưa có dữ liệu chuỗi thời gian đăng ký.
            </div>
          ) : (
            <div className="mt-6 flex h-44 items-end gap-1.5 sm:gap-2.5">
              {stats.signupTrend.map((point) => {
                const heightPct = point.count === 0 ? 6 : Math.max(14, Math.round((point.count / maxDailySignup) * 100));
                return (
                  <div key={point.date} className="group flex min-w-0 flex-1 flex-col items-center gap-1.5">
                    <span className="text-[10px] font-bold tabular-nums text-slate-400 opacity-0 transition group-hover:opacity-100">
                      {point.count}
                    </span>
                    <div className="flex h-32 w-full items-end rounded-md bg-slate-900/90 p-0.5">
                      <div
                        style={{ height: `${heightPct}%` }}
                        title={`${point.label}: ${point.count} tài khoản mới`}
                        className={cn(
                          "w-full rounded-xs transition-all",
                          point.count > 0
                            ? "bg-violet-500 group-hover:bg-violet-400"
                            : "bg-slate-800",
                        )}
                      />
                    </div>
                    <span className="truncate text-[10px] tabular-nums text-slate-500">{point.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Content & Infrastructure Status */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800/90 bg-[#0f1624] p-5">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="size-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-white">Tài nguyên & Hạ tầng</h2>
            </div>
            <div className="mt-3.5 space-y-2.5">
              {resourceStats.map((res) => {
                const Icon = res.icon;
                return (
                  <div
                    key={res.label}
                    className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/60 px-3 py-2"
                  >
                    <span className="flex items-center gap-2 text-xs text-slate-300">
                      <Icon className="size-3.5 text-slate-400" />
                      {res.label}
                    </span>
                    <span className="text-xs font-bold tabular-nums text-white">{res.value}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 border-t border-slate-800/80 pt-3 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-400">
                <Database className="size-3.5" /> Cloudflare R2 Storage
              </span>
              <span className={cn("font-bold", storageConfigured ? "text-emerald-400" : "text-amber-400")}>
                {storageConfigured ? "Đã kết nối" : "Dự phòng Supabase"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-400">
                <UserPlus className="size-3.5" /> Supabase Service Role
              </span>
              <span className={cn("font-bold", serviceRoleConfigured ? "text-emerald-400" : "text-slate-400")}>
                {serviceRoleConfigured ? "Đã kích hoạt" : "Chế độ RPC an toàn"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Audit Activity */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0f1624] p-5">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="size-4 text-sky-400" />
            <h2 className="text-sm font-bold text-white">Hoạt động quản trị gần đây</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("audit")}
            className="text-xs font-semibold text-violet-300 hover:text-violet-200 hover:underline"
          >
            Xem toàn bộ nhật ký →
          </button>
        </div>

        {recentAuditLogs.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">Chưa có bản ghi nhật ký quản trị nào.</p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {recentAuditLogs.slice(0, 6).map((log) => {
              const meta = AUDIT_ACTION_DARK_META[log.action] ?? {
                label: log.action,
                badgeClass: "border-slate-700 bg-slate-800 text-slate-300",
              };
              return (
                <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold", meta.badgeClass)}>
                      {meta.label}
                    </span>
                    <span className="truncate text-slate-300">
                      <strong className="font-semibold text-white">{log.actorName}</strong> tác động lên{" "}
                      <span className="font-mono text-slate-200">{log.targetLabel}</span>
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] tabular-nums text-slate-500">{log.createdAtLabel}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
