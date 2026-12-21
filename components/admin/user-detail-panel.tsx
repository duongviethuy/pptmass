"use client";

/* eslint-disable @next/next/no-img-element -- avatar served through authenticated/signed proxy route. */
import {
  Ban,
  Building2,
  CalendarDays,
  Check,
  Clock,
  Copy,
  HardDrive,
  KeyRound,
  Layers,
  Mail,
  MapPin,
  Music2,
  Pencil,
  Phone,
  Presentation,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { useState } from "react";

import { ROLE_BADGE_META } from "@/components/admin/admin-types";
import type { AdminUserRecord } from "@/lib/admin";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

export type UserDetailActionType = "edit" | "role" | "quota" | "status" | "password" | "delete";

export function UserDetailPanel({
  user,
  currentAdminId,
  onClose,
  onAction,
}: {
  user: AdminUserRecord;
  currentAdminId: string;
  onClose: () => void;
  onAction: (action: UserDetailActionType) => void;
}) {
  const [copiedId, setCopiedId] = useState(false);
  const isSelf = user.id === currentAdminId;
  const isTargetAdmin = user.role === "admin";
  const roleMeta = ROLE_BADGE_META[user.role];
  const initial = user.displayName.trim().charAt(0).toUpperCase() || "?";

  async function copyUserId() {
    try {
      await navigator.clipboard.writeText(user.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard permission failure
    }
  }

  return (
    <div className="flex max-h-[90vh] flex-col bg-white text-slate-700">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3.5">
        <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Chi tiết tài khoản</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng chi tiết tài khoản"
          className="inline-flex size-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
        {/* Identity Header */}
        <div className="flex items-start gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-violet-100 text-base font-extrabold text-violet-700">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.displayName} className="size-full object-cover" />
            ) : (
              initial
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="truncate text-sm font-extrabold text-slate-900">{user.displayName}</h3>
              {isSelf && (
                <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">
                  Bạn
                </span>
              )}
            </div>
            {user.saintName && <p className="text-[11px] font-medium text-violet-700">{user.saintName}</p>}
            <p className="mt-0.5 flex items-center gap-1 truncate text-slate-500">
              <Mail className="size-3 shrink-0" /> {user.email}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold", roleMeta.badgeClass)}>
                <span className={cn("size-1.5 rounded-full", roleMeta.dotClass)} />
                {roleMeta.label}
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                  user.isActive
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-700",
                )}
              >
                <span className={cn("size-1.5 rounded-full", user.isActive ? "bg-emerald-500" : "bg-amber-500")} />
                {user.isActive ? "Đang hoạt động" : "Bị tạm khóa"}
              </span>
            </div>
          </div>
        </div>

        {/* User ID Box */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Mã tài khoản</p>
            <p className="truncate font-mono text-[11px] text-slate-700">{user.id}</p>
          </div>
          <button
            type="button"
            onClick={() => void copyUserId()}
            title="Sao chép mã tài khoản"
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            {copiedId ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
          </button>
        </div>

        {/* Activity Metrics */}
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">Tài nguyên sở hữu</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <Presentation className="size-3.5 text-violet-600" /> Bài trình chiếu
              </span>
              <p className="mt-1 text-sm font-extrabold tabular-nums text-slate-900">{user.slidesCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <Music2 className="size-3.5 text-rose-600" /> Bài hát
              </span>
              <p className="mt-1 text-sm font-extrabold tabular-nums text-slate-900">{user.songsCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <Layers className="size-3.5 text-sky-600" /> Slide nhỏ
              </span>
              <p className="mt-1 text-sm font-extrabold tabular-nums text-slate-900">{user.sectionsCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
              <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <HardDrive className="size-3.5 text-emerald-600" /> Dung lượng lưu trữ
              </span>
              <p className="mt-1 truncate text-xs font-extrabold tabular-nums text-slate-900">
                {formatFileSize(user.usedStorageBytes)} / {formatFileSize(user.effectiveQuotaBytes)}
              </p>
              <p className="text-[10px] text-slate-500">
                {user.usedFilesCount} tệp · {user.storageQuotaBytes !== null ? "Hạn mức riêng" : "Mặc định vai trò"}
              </p>
            </div>
          </div>
        </div>

        {/* Metadata List */}
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-slate-500">
              <CalendarDays className="size-3.5" /> Ngày đăng ký
            </span>
            <span className="font-semibold tabular-nums text-slate-800">{user.createdAtLabel}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-slate-500">
              <Clock className="size-3.5" /> Hoạt động cuối
            </span>
            <span className="font-semibold tabular-nums text-slate-800">{user.lastSignInLabel}</span>
          </div>
          {user.phone && (
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-slate-500">
                <Phone className="size-3.5" /> Điện thoại
              </span>
              <span className="font-semibold text-slate-800">{user.phone}</span>
            </div>
          )}
          {user.parishName && (
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-slate-500">
                <Building2 className="size-3.5" /> Giáo xứ
              </span>
              <span className="truncate font-semibold text-slate-800">{user.parishName}</span>
            </div>
          )}
          {user.dioceseName && (
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-slate-500">
                <MapPin className="size-3.5" /> Giáo phận
              </span>
              <span className="truncate font-semibold text-slate-800">{user.dioceseName}</span>
            </div>
          )}
        </div>

        {user.adminNote && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700">Ghi chú quản trị</p>
            <p className="mt-1 whitespace-pre-line text-amber-950">{user.adminNote}</p>
          </div>
        )}
      </div>

      {/* Action Buttons Footer */}
      <div className="shrink-0 space-y-2 border-t border-slate-200 bg-slate-50/70 p-4">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onAction("edit")}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <Pencil className="size-3.5" /> Chỉnh sửa
          </button>
          <button
            type="button"
            disabled={isSelf}
            onClick={() => onAction("role")}
            title={isSelf ? "Không thể tự đổi vai trò của chính mình" : "Thay đổi vai trò phân quyền"}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3 text-xs font-semibold text-violet-700 transition hover:bg-violet-100 disabled:opacity-40"
          >
            <ShieldCheck className="size-3.5" /> Đổi vai trò
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onAction("password")}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <KeyRound className="size-3.5" /> Cấp lại MK
          </button>
          <button
            type="button"
            disabled={isSelf || isTargetAdmin}
            onClick={() => onAction("status")}
            title={
              isSelf || isTargetAdmin
                ? "Không thể tạm khóa tài khoản có quyền Admin"
                : user.isActive
                  ? "Tạm khóa tài khoản"
                  : "Mở khóa tài khoản"
            }
            className={cn(
              "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition disabled:opacity-40",
              user.isActive
                ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
            )}
          >
            {user.isActive ? <Ban className="size-3.5" /> : <UserCheck className="size-3.5" />}
            {user.isActive ? "Tạm khóa" : "Mở khóa"}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onAction("quota")}
          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
        >
          <HardDrive className="size-3.5" /> Điều chỉnh hạn mức lưu trữ
        </button>

        <button
          type="button"
          disabled={isSelf || isTargetAdmin}
          onClick={() => onAction("delete")}
          title={isSelf || isTargetAdmin ? "Không thể xóa tài khoản đang có quyền Admin" : "Xóa vĩnh viễn tài khoản"}
          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-40"
        >
          <Trash2 className="size-3.5" /> Xóa vĩnh viễn tài khoản
        </button>
      </div>
    </div>
  );
}
