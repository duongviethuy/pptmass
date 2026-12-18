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
    badgeClass: "border-violet-500/35 bg-violet-500/15 text-violet-200",
    dotClass: "bg-violet-400",
  },
  moderator: {
    label: "Quản trị viên",
    shortLabel: "Moderator",
    badgeClass: "border-sky-500/35 bg-sky-500/15 text-sky-200",
    dotClass: "bg-sky-400",
  },
  member: {
    label: "Thành viên",
    shortLabel: "Member",
    badgeClass: "border-slate-700 bg-slate-800/80 text-slate-300",
    dotClass: "bg-slate-400",
  },
};

export const AUDIT_ACTION_DARK_META: Record<
  string,
  { label: string; badgeClass: string; category: "user" | "role" | "security" | "content" }
> = {
  disable_user: {
    label: "Khóa tài khoản",
    badgeClass: "border-amber-500/35 bg-amber-500/15 text-amber-200",
    category: "security",
  },
  enable_user: {
    label: "Mở khóa tài khoản",
    badgeClass: "border-emerald-500/35 bg-emerald-500/15 text-emerald-200",
    category: "security",
  },
  send_password_reset: {
    label: "Gửi email đặt lại MK",
    badgeClass: "border-sky-500/35 bg-sky-500/15 text-sky-200",
    category: "security",
  },
  set_password_direct: {
    label: "Đặt mật khẩu trực tiếp",
    badgeClass: "border-indigo-500/35 bg-indigo-500/15 text-indigo-200",
    category: "security",
  },
  delete_user: {
    label: "Xóa tài khoản",
    badgeClass: "border-rose-500/35 bg-rose-500/15 text-rose-200",
    category: "user",
  },
  promote_moderator: {
    label: "Cấp quyền Moderator",
    badgeClass: "border-sky-500/35 bg-sky-500/15 text-sky-200",
    category: "role",
  },
  promote_admin: {
    label: "Cấp quyền Admin",
    badgeClass: "border-violet-500/35 bg-violet-500/15 text-violet-200",
    category: "role",
  },
  demote_member: {
    label: "Chuyển về Member",
    badgeClass: "border-slate-600 bg-slate-800 text-slate-300",
    category: "role",
  },
  update_note: {
    label: "Cập nhật ghi chú",
    badgeClass: "border-slate-700 bg-slate-800/80 text-slate-300",
    category: "user",
  },
  update_user_profile: {
    label: "Chỉnh sửa hồ sơ",
    badgeClass: "border-teal-500/35 bg-teal-500/15 text-teal-200",
    category: "user",
  },
  delete_public_song: {
    label: "Xóa bài hát",
    badgeClass: "border-rose-500/35 bg-rose-500/15 text-rose-200",
    category: "content",
  },
};
