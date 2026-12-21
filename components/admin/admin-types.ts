import type { UserRole } from "@/lib/auth";

export type AdminSectionId = "overview" | "users" | "roles" | "moderation" | "audit";

export type AdminToastMessage = {
  id: string;
  type: "success" | "error";
  message: string;
};

export const ROLE_BADGE_META: Record<
  UserRole,
  { label: string; shortLabel: string; badgeClass: string; dotClass: string }
> = {
  admin: {
    label: "Admin hệ thống",
    shortLabel: "Admin",
    badgeClass: "border-violet-200 bg-violet-50 text-violet-700",
    dotClass: "bg-violet-500",
  },
  moderator: {
    label: "Quản trị viên",
    shortLabel: "Moderator",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-700",
    dotClass: "bg-sky-500",
  },
  member: {
    label: "Thành viên",
    shortLabel: "Member",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-600",
    dotClass: "bg-slate-400",
  },
};

export const AUDIT_ACTION_META: Record<
  string,
  { label: string; badgeClass: string; category: "user" | "role" | "security" | "content" }
> = {
  disable_user: {
    label: "Khóa tài khoản",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
    category: "security",
  },
  enable_user: {
    label: "Mở khóa tài khoản",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
    category: "security",
  },
  send_password_reset: {
    label: "Gửi email đặt lại MK",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
    category: "security",
  },
  set_password_direct: {
    label: "Đặt mật khẩu trực tiếp",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
    category: "security",
  },
  delete_user: {
    label: "Xóa tài khoản",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
    category: "user",
  },
  promote_moderator: {
    label: "Cấp quyền Moderator",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-800",
    category: "role",
  },
  promote_admin: {
    label: "Cấp quyền Admin",
    badgeClass: "border-violet-200 bg-violet-50 text-violet-800",
    category: "role",
  },
  demote_member: {
    label: "Chuyển về Member",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
    category: "role",
  },
  update_note: {
    label: "Cập nhật ghi chú",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
    category: "user",
  },
  update_user_profile: {
    label: "Chỉnh sửa hồ sơ",
    badgeClass: "border-teal-200 bg-teal-50 text-teal-800",
    category: "user",
  },
  delete_public_song: {
    label: "Xóa bài hát",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
    category: "content",
  },
  update_user_storage_quota: {
    label: "Chỉnh hạn mức lưu trữ",
    badgeClass: "border-violet-200 bg-violet-50 text-violet-800",
    category: "user",
  },
  update_storage_config: {
    label: "Cấu hình hạn mức hệ thống",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
    category: "security",
  },
};
