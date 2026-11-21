"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Ban,
  BookHeart,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Globe,
  HardDrive,
  History,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Music2,
  Phone,
  Presentation,
  Save,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import {
  adminDeleteUserAccount,
  adminModerateSong,
  adminSendPasswordReset,
  adminSetUserPasswordDirect,
  adminSetUserRole,
  adminToggleUserActive,
  adminUpdateUserNote,
} from "@/app/admin/actions";
import { formatFileSize } from "@/components/account-file-manager";
import type {
  AdminAuditLogItem,
  AdminPublicSongItem,
  AdminSystemStats,
  AdminUserRecord,
} from "@/lib/admin";
import { cn } from "@/lib/utils";

type AdminTab = "users" | "moderation" | "audit";
type UserFilter = "all" | "member" | "moderator" | "admin" | "active" | "disabled";

const AUDIT_ACTION_META: Record<string, { label: string; tone: string }> = {
  disable_user: { label: "Khóa tài khoản", tone: "bg-amber-100 text-amber-800" },
  enable_user: { label: "Mở khóa tài khoản", tone: "bg-emerald-100 text-emerald-800" },
  send_password_reset: { label: "Gửi email reset mật khẩu", tone: "bg-sky-100 text-sky-800" },
  set_password_direct: { label: "Đặt mật khẩu trực tiếp", tone: "bg-indigo-100 text-indigo-800" },
  delete_user: { label: "Xóa tài khoản", tone: "bg-rose-100 text-rose-800" },
  promote_moderator: { label: "Cấp quyền Quản trị viên", tone: "bg-violet-100 text-violet-800" },
  promote_admin: { label: "Cấp quyền Admin", tone: "bg-violet-100 text-violet-800" },
  demote_member: { label: "Gỡ quyền Quản trị viên", tone: "bg-slate-200 text-slate-700" },
  update_note: { label: "Cập nhật ghi chú", tone: "bg-slate-100 text-slate-700" },
  hide_public_song: { label: "Ẩn bài hát công khai", tone: "bg-amber-100 text-amber-800" },
  delete_public_song: { label: "Xóa bài hát công khai", tone: "bg-rose-100 text-rose-800" },
};

function formatDateVi(isoDate: string): string {
  if (!isoDate) return "Chưa cập nhật";
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export default function AdminDashboard({
  viewerRole,
  currentAdminId,
  currentAdminName,
  initialUsers,
  initialPublicSongs,
  initialAuditLogs,
  initialStats,
  rpcMissing,
  storageConfigured,
  serviceRoleConfigured,
}: {
  viewerRole: "admin" | "moderator";
  currentAdminId: string;
  currentAdminName: string;
  initialUsers: AdminUserRecord[];
  initialPublicSongs: AdminPublicSongItem[];
  initialAuditLogs: AdminAuditLogItem[];
  initialStats: AdminSystemStats;
  rpcMissing: boolean;
  storageConfigured: boolean;
  serviceRoleConfigured: boolean;
}) {
  const isSuperAdmin = viewerRole === "admin";
  const [activeTab, setActiveTab] = useState<AdminTab>(isSuperAdmin ? "users" : "moderation");
  const [users, setUsers] = useState<AdminUserRecord[]>(initialUsers);
  const [publicSongs, setPublicSongs] = useState<AdminPublicSongItem[]>(initialPublicSongs);
  const [auditLogs] = useState<AdminAuditLogItem[]>(initialAuditLogs);

  // Bộ lọc người dùng
  const [userQuery, setUserQuery] = useState("");
  const [userFilter, setUserFilter] = useState<UserFilter>("all");
  const [songQuery, setSongQuery] = useState("");

  // Thông báo toàn trang
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Các modal thao tác quản trị
  const [detailUser, setDetailUser] = useState<AdminUserRecord | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [isSavingNote, setIsSavingNote] = useState(false);

  const [resetTarget, setResetTarget] = useState<AdminUserRecord | null>(null);
  const [directPassword, setDirectPassword] = useState("");
  const [showDirectPassword, setShowDirectPassword] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<AdminUserRecord | null>(null);
  const [toggleReason, setToggleReason] = useState("");
  const [isTogglingActive, setIsTogglingActive] = useState(false);

  const [quotaPreviewUser, setQuotaPreviewUser] = useState<AdminUserRecord | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AdminUserRecord | null>(null);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState("");
  const [isDeletingUser, setIsDeletingUser] = useState(false);

  const [roleUpdatingId, setRoleUpdatingId] = useState<string | null>(null);

  const [moderatingSongId, setModeratingSongId] = useState<string | null>(null);
  const [deleteSongTarget, setDeleteSongTarget] = useState<AdminPublicSongItem | null>(null);

  // Thống kê cập nhật trực tiếp theo state `users` / `publicSongs`
  const liveStats = useMemo(() => {
    let activeUsers = 0;
    let disabledUsers = 0;
    let adminUsers = 0;
    let moderatorUsers = 0;
    let memberUsers = 0;
    for (const u of users) {
      if (u.isActive) activeUsers += 1;
      else disabledUsers += 1;
      if (u.role === "admin") adminUsers += 1;
      else if (u.role === "moderator") moderatorUsers += 1;
      else memberUsers += 1;
    }
    return {
      ...initialStats,
      totalUsers: users.length,
      activeUsers,
      disabledUsers,
      adminUsers,
      moderatorUsers,
      memberUsers,
      publicSongs: publicSongs.length,
    };
  }, [users, publicSongs, initialStats]);

  const filteredUsers = useMemo(() => {
    const q = userQuery.trim().toLocaleLowerCase("vi-VN");
    return users.filter((u) => {
      if (userFilter === "member" && u.role !== "member") return false;
      if (userFilter === "moderator" && u.role !== "moderator") return false;
      if (userFilter === "admin" && u.role !== "admin") return false;
      if (userFilter === "active" && !u.isActive) return false;
      if (userFilter === "disabled" && u.isActive) return false;
      if (!q) return true;
      const haystack = [
        u.displayName,
        u.saintName,
        u.email,
        u.phone,
        u.parishName,
        u.dioceseName,
        u.ministryRole,
      ]
        .join(" ")
        .toLocaleLowerCase("vi-VN");
      return haystack.includes(q);
    });
  }, [users, userQuery, userFilter]);

  const filteredSongs = useMemo(() => {
    const q = songQuery.trim().toLocaleLowerCase("vi-VN");
    if (!q) return publicSongs;
    return publicSongs.filter((song) =>
      [song.title, song.author, song.createdByName, ...song.categories]
        .join(" ")
        .toLocaleLowerCase("vi-VN")
        .includes(q),
    );
  }, [publicSongs, songQuery]);

  function openDetailModal(user: AdminUserRecord) {
    setDetailUser(user);
    setNoteDraft(user.adminNote);
  }

  async function handleSaveNote() {
    if (!detailUser || isSavingNote) return;
    setIsSavingNote(true);
    setFeedback(null);
    try {
      const result = await adminUpdateUserNote({
        targetUserId: detailUser.id,
        targetEmail: detailUser.email,
        note: noteDraft,
      });
      if (result.status === "success") {
        const cleanNote = noteDraft.trim();
        setUsers((prev) => prev.map((u) => (u.id === detailUser.id ? { ...u, adminNote: cleanNote } : u)));
        setDetailUser((prev) => (prev ? { ...prev, adminNote: cleanNote } : null));
        setFeedback({ type: "success", message: result.message });
      } else {
        setFeedback({ type: "error", message: result.message });
      }
    } finally {
      setIsSavingNote(false);
    }
  }

  async function handleToggleActiveConfirm() {
    if (!toggleTarget || isTogglingActive) return;
    setIsTogglingActive(true);
    setFeedback(null);
    const nextActive = !toggleTarget.isActive;
    try {
      const result = await adminToggleUserActive({
        targetUserId: toggleTarget.id,
        targetEmail: toggleTarget.email,
        nextActive,
        reason: toggleReason,
      });
      if (result.status === "success") {
        const nextNote = toggleReason.trim() || toggleTarget.adminNote;
        setUsers((prev) =>
          prev.map((u) => (u.id === toggleTarget.id ? { ...u, isActive: nextActive, adminNote: nextNote } : u)),
        );
        if (detailUser?.id === toggleTarget.id) {
          setDetailUser((prev) => (prev ? { ...prev, isActive: nextActive, adminNote: nextNote } : null));
        }
        setToggleTarget(null);
        setToggleReason("");
        setFeedback({ type: "success", message: result.message });
      } else {
        setFeedback({ type: "error", message: result.message });
      }
    } finally {
      setIsTogglingActive(false);
    }
  }

  async function handleSendPasswordReset() {
    if (!resetTarget || isResettingPassword) return;
    setIsResettingPassword(true);
    setFeedback(null);
    try {
      const result = await adminSendPasswordReset({
        targetUserId: resetTarget.id,
        targetEmail: resetTarget.email,
      });
      if (result.status === "success") {
        setResetTarget(null);
        setDirectPassword("");
        setFeedback({ type: "success", message: result.message });
      } else {
        setFeedback({ type: "error", message: result.message });
      }
    } finally {
      setIsResettingPassword(false);
    }
  }

  async function handleDirectPasswordReset() {
    if (!resetTarget || isResettingPassword) return;
    setIsResettingPassword(true);
    setFeedback(null);
    try {
      const result = await adminSetUserPasswordDirect({
        targetUserId: resetTarget.id,
        targetEmail: resetTarget.email,
        newPassword: directPassword,
      });
      if (result.status === "success") {
        setResetTarget(null);
        setDirectPassword("");
        setFeedback({ type: "success", message: result.message });
      } else {
        setFeedback({ type: "error", message: result.message });
      }
    } finally {
      setIsResettingPassword(false);
    }
  }

  async function handleDeleteUserConfirm() {
    if (!deleteTarget || isDeletingUser) return;
    setIsDeletingUser(true);
    setFeedback(null);
    try {
      const result = await adminDeleteUserAccount({
        targetUserId: deleteTarget.id,
        targetEmail: deleteTarget.email,
        confirmEmail: deleteConfirmEmail,
      });
      if (result.status === "success") {
        setUsers((prev) => prev.filter((u) => u.id !== deleteTarget.id));
        if (detailUser?.id === deleteTarget.id) setDetailUser(null);
        setDeleteTarget(null);
        setDeleteConfirmEmail("");
        setFeedback({ type: "success", message: result.message });
      } else {
        setFeedback({ type: "error", message: result.message });
      }
    } finally {
      setIsDeletingUser(false);
    }
  }

  async function handleToggleModeratorRole(user: AdminUserRecord) {
    if (roleUpdatingId || user.id === currentAdminId || user.role === "admin") return;
    const nextRole: "member" | "moderator" = user.role === "moderator" ? "member" : "moderator";
    setRoleUpdatingId(user.id);
    setFeedback(null);
    try {
      const result = await adminSetUserRole({
        targetUserId: user.id,
        targetEmail: user.email,
        nextRole,
      });
      if (result.status === "success") {
        setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, role: nextRole } : u)));
        if (detailUser?.id === user.id) {
          setDetailUser((prev) => (prev ? { ...prev, role: nextRole } : null));
        }
        setFeedback({ type: "success", message: result.message });
      } else {
        setFeedback({ type: "error", message: result.message });
      }
    } finally {
      setRoleUpdatingId(null);
    }
  }

  async function handleHideSong(song: AdminPublicSongItem) {
    if (moderatingSongId) return;
    setModeratingSongId(song.id);
    setFeedback(null);
    try {
      const result = await adminModerateSong({
        songId: song.id,
        songTitle: song.title,
        action: "set_private",
      });
      if (result.status === "success") {
        setPublicSongs((prev) => prev.filter((s) => s.id !== song.id));
        setFeedback({ type: "success", message: result.message });
      } else {
        setFeedback({ type: "error", message: result.message });
      }
    } finally {
      setModeratingSongId(null);
    }
  }

  async function handleDeleteSongConfirm() {
    if (!deleteSongTarget || moderatingSongId) return;
    setModeratingSongId(deleteSongTarget.id);
    setFeedback(null);
    try {
      const result = await adminModerateSong({
        songId: deleteSongTarget.id,
        songTitle: deleteSongTarget.title,
        action: "delete",
      });
      if (result.status === "success") {
        setPublicSongs((prev) => prev.filter((s) => s.id !== deleteSongTarget.id));
        setDeleteSongTarget(null);
        setFeedback({ type: "success", message: result.message });
      } else {
        setFeedback({ type: "error", message: result.message });
      }
    } finally {
      setModeratingSongId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Đầu trang Quản trị */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-violet-700"
          >
            <ArrowLeft className="size-3.5" /> Quay lại trang chủ
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <span
              className={cn(
                "flex size-10 items-center justify-center rounded-xl shadow-sm",
                isSuperAdmin ? "bg-slate-900 text-amber-300" : "bg-violet-600 text-white",
              )}
            >
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
                {isSuperAdmin ? "Trung tâm Quản trị (Admin)" : "Kiểm duyệt nội dung (Quản trị viên)"}
              </h1>
              <p className="text-xs text-slate-500">
                {isSuperAdmin ? "Đăng nhập với quyền Admin tối cao: " : "Đăng nhập với quyền Quản trị viên: "}
                <strong className="text-slate-700">{currentAdminName}</strong>
                {!isSuperAdmin && " · Chỉ có quyền kiểm duyệt bài hát công khai & quản lý kinh"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/prayers"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
          >
            <BookHeart className="size-3.5 text-teal-600" /> Quản lý Thư viện Kinh
          </Link>
          <Link
            href="/songs"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
          >
            <Music2 className="size-3.5 text-amber-600" /> Thư viện bài hát
          </Link>
        </div>
      </div>

      {/* Cảnh báo nếu chưa chạy hàm SQL quản trị */}
      {rpcMissing && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold text-amber-900">Chưa cập nhật đầy đủ hàm quản trị trên cơ sở dữ liệu</p>
            <p className="mt-0.5 text-amber-800">
              Hãy mở Supabase Dashboard → SQL Editor và chạy lại toàn bộ file <code>supabase/schema.sql</code> để kích hoạt
              đầy đủ chức năng thống kê, khóa/xóa tài khoản, kiểm duyệt bài hát và nhật ký quản trị.
            </p>
          </div>
        </div>
      )}

      {/* Thông báo kết quả thao tác */}
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={cn(
            "mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold",
            feedback.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-900",
          )}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "error" ? (
              <AlertCircle className="size-4 shrink-0 text-rose-600" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
            )}
            {feedback.message}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className={cn("font-bold hover:underline", feedback.type === "error" ? "text-rose-700" : "text-emerald-700")}
          >
            Đóng
          </button>
        </div>
      )}

      {/* Khối KPI tổng quan (Admin thấy toàn bộ hệ thống; Quản trị viên chỉ thấy nội dung) */}
      {isSuperAdmin ? (
        <section className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="flex size-9 items-center justify-center rounded-lg bg-violet-600 text-white">
                <Users className="size-4" />
              </span>
              {liveStats.newUsersLast7Days > 0 && (
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                  +{liveStats.newUsersLast7Days} tuần này
                </span>
              )}
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-950">{liveStats.totalUsers}</p>
            <p className="text-xs font-semibold text-slate-500">Tổng số tài khoản</p>
            <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
              <span className="font-semibold text-emerald-700">{liveStats.activeUsers} bình thường</span>
              <span>·</span>
              <span className={liveStats.disabledUsers > 0 ? "font-semibold text-rose-600" : ""}>
                {liveStats.disabledUsers} đang khóa
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="flex size-9 items-center justify-center rounded-lg bg-sky-600 text-white">
                <Presentation className="size-4" />
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                {liveStats.totalPrayers} kinh
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-950">
              {liveStats.totalSlides + liveStats.totalSongs}
            </p>
            <p className="text-xs font-semibold text-slate-500">Slide &amp; Bài hát toàn hệ thống</p>
            <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
              <span>{liveStats.totalSlides} slide</span>
              <span>·</span>
              <span>{liveStats.totalSongs} bài hát</span>
              <span>·</span>
              <span>{liveStats.totalSections} section</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500 text-white">
                <HardDrive className="size-4" />
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                <Lock className="size-2.5" /> Hạn mức: Đang khóa
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-950">
              {storageConfigured ? formatFileSize(liveStats.totalStorageBytes) : "Chưa kết nối"}
            </p>
            <p className="text-xs font-semibold text-slate-500">Dung lượng lưu trữ đã dùng</p>
            <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
              <span>{liveStats.totalStorageFiles} tệp hình ảnh &amp; PDF</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="flex size-9 items-center justify-center rounded-lg bg-slate-900 text-amber-300">
                <Shield className="size-4" />
              </span>
              <span className="rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-bold text-violet-700">
                {liveStats.moderatorUsers} QTV · {liveStats.adminUsers} Admin
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-950">{liveStats.memberUsers}</p>
            <p className="text-xs font-semibold text-slate-500">Tài khoản thành viên thường</p>
            <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
              <span>{liveStats.publicSongs} bài hát đang công khai</span>
            </div>
          </div>
        </section>
      ) : (
        <section className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-lg bg-amber-500 text-white">
                <Globe className="size-5" />
              </span>
              <div>
                <p className="text-2xl font-extrabold text-slate-950">{liveStats.publicSongs}</p>
                <p className="text-xs font-semibold text-slate-500">Bài hát đang công khai cần kiểm duyệt</p>
              </div>
            </div>
          </div>
          <Link
            href="/prayers"
            className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs transition hover:border-teal-300"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-lg bg-teal-600 text-white">
                <BookHeart className="size-5" />
              </span>
              <div>
                <p className="text-2xl font-extrabold text-slate-950">{liveStats.totalPrayers}</p>
                <p className="text-xs font-semibold text-slate-500">Kinh phụng vụ trong thư viện (bấm để quản lý)</p>
              </div>
            </div>
          </Link>
        </section>
      )}

      {/* Thanh chuyển tab chức năng quản trị */}
      {isSuperAdmin && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-2 shadow-2xs">
          <div role="tablist" aria-label="Phân mục quản trị" className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: "users", label: "Quản lý tài khoản", count: liveStats.totalUsers, icon: Users },
                { id: "moderation", label: "Kiểm duyệt bài hát công khai", count: liveStats.publicSongs, icon: Globe },
                { id: "audit", label: "Nhật ký quản trị", count: auditLogs.length, icon: History },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition",
                    active
                      ? "bg-slate-900 text-white shadow-2xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-950",
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] font-extrabold",
                      active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600",
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Thẻ báo trạng thái tính năng Hạn mức bộ nhớ (đang khóa) */}
          <div
            title="Tính năng mở rộng hạn mức dung lượng lưu trữ được khóa tạm thời để sử dụng trong giai đoạn sau"
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-500"
          >
            <Lock className="size-3.5 text-slate-400" />
            <span>Hạn mức dung lượng bộ nhớ: Đang khóa (dùng sau)</span>
          </div>
        </div>
      )}

      {/* TAB 1: QUẢN LÝ TÀI KHOẢN (chỉ dành cho Admin tối cao) */}
      {isSuperAdmin && activeTab === "users" && (
        <section className="space-y-4">
          {/* Bộ lọc & tìm kiếm */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-sm">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
              <input
                value={userQuery}
                onChange={(event) => setUserQuery(event.target.value)}
                placeholder="Tìm tên, email, giáo xứ, số điện thoại..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-xs outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
              />
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-100/80 p-1">
              {(
                [
                  { id: "all", label: `Tất cả (${liveStats.totalUsers})` },
                  { id: "member", label: `Thành viên (${liveStats.memberUsers})` },
                  { id: "moderator", label: `Quản trị viên (${liveStats.moderatorUsers})` },
                  { id: "admin", label: `Admin (${liveStats.adminUsers})` },
                  { id: "active", label: `Bình thường (${liveStats.activeUsers})` },
                  { id: "disabled", label: `Đang khóa (${liveStats.disabledUsers})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setUserFilter(item.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-semibold transition",
                    userFilter === item.id ? "bg-white text-violet-700 shadow-2xs" : "text-slate-600 hover:text-slate-900",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bảng danh sách tài khoản */}
          <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs">
            {filteredUsers.length === 0 ? (
              <div className="px-6 py-14 text-center text-xs text-slate-500">
                Không tìm thấy tài khoản nào khớp với bộ lọc hiện tại.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                      <th className="px-4 py-3">Tài khoản</th>
                      <th className="px-4 py-3">Giáo xứ / Liên hệ</th>
                      <th className="px-4 py-3">Dữ liệu &amp; Dung lượng</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-4 py-3 text-right">Thao tác quản trị</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.map((user) => {
                      const isSelf = user.id === currentAdminId;
                      const isManageable = user.role !== "admin" && !isSelf;
                      const quotaBytes = user.storageQuotaMb * 1024 * 1024;
                      const usagePct = quotaBytes > 0 ? Math.min(100, Math.round((user.usedStorageBytes / quotaBytes) * 100)) : 0;
                      const initial = user.displayName.trim().charAt(0).toUpperCase() || "?";

                      return (
                        <tr
                          key={user.id}
                          className={cn("transition hover:bg-slate-50/70", !user.isActive && "bg-rose-50/30")}
                        >
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex items-start gap-2.5">
                              <span
                                className={cn(
                                  "flex size-9 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold",
                                  user.role === "admin"
                                    ? "bg-slate-900 text-amber-300"
                                    : user.role === "moderator"
                                      ? "bg-indigo-600 text-white"
                                      : !user.isActive
                                        ? "bg-rose-100 text-rose-700"
                                        : "bg-violet-100 text-violet-700",
                                )}
                              >
                                {initial}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="truncate font-bold text-slate-900">
                                    {user.saintName ? `${user.saintName} ${user.displayName}` : user.displayName}
                                  </p>
                                  {isSelf && (
                                    <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">
                                      Bạn
                                    </span>
                                  )}
                                  {user.role === "admin" && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                      <ShieldCheck className="size-2.5" /> Admin
                                    </span>
                                  )}
                                  {user.role === "moderator" && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                                      <Shield className="size-2.5" /> Quản trị viên
                                    </span>
                                  )}
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-slate-500">{user.email}</p>
                                <p className="mt-0.5 text-[10px] text-slate-400">
                                  Tạo: {user.createdAtLabel} · ĐN cuối: {user.lastSignInLabel}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <p className="font-semibold text-slate-700">
                              {user.parishName || <span className="font-normal text-slate-400">Chưa cập nhật giáo xứ</span>}
                            </p>
                            {user.dioceseName && <p className="mt-0.5 text-[11px] text-slate-500">{user.dioceseName}</p>}
                            {user.phone && <p className="mt-0.5 text-[11px] text-slate-500">{user.phone}</p>}
                            {user.adminNote && (
                              <p className="mt-1 inline-block max-w-[200px] truncate rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                Ghi chú: {user.adminNote}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5">{user.slidesCount} slide</span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5">{user.songsCount} bài</span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5">{user.sectionsCount} sec</span>
                            </div>
                            <div className="mt-2 max-w-[180px]">
                              <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span className="font-semibold text-slate-700">
                                  {formatFileSize(user.usedStorageBytes)}
                                </span>
                                <span>/ {user.storageQuotaMb} MB ({user.usedFilesCount} tệp)</span>
                              </div>
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  style={{ width: `${Math.max(user.usedStorageBytes > 0 ? 4 : 0, usagePct)}%` }}
                                  className={cn(
                                    "h-full rounded-full transition-all",
                                    usagePct >= 90 ? "bg-rose-500" : usagePct >= 70 ? "bg-amber-500" : "bg-violet-600",
                                  )}
                                />
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-bold",
                                user.isActive ? "bg-emerald-50 text-emerald-700" : "bg-rose-100 text-rose-700",
                              )}
                            >
                              {user.isActive ? <CheckCircle2 className="size-3 shrink-0" /> : <Ban className="size-3 shrink-0" />}
                              {user.isActive ? "Bình thường" : "Đang khóa"}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 align-top">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {/* Xem chi tiết thông tin cơ bản */}
                              <button
                                type="button"
                                onClick={() => openDetailModal(user)}
                                title="Xem thông tin chi tiết, ghi chú & phân quyền QTV"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
                              >
                                <Eye className="size-3.5" /> Chi tiết
                              </button>

                              {/* Reset mật khẩu */}
                              <button
                                type="button"
                                onClick={() => {
                                  setResetTarget(user);
                                  setDirectPassword("");
                                  setShowDirectPassword(false);
                                }}
                                title="Đặt lại mật khẩu tài khoản này"
                                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 py-1.5 text-[11px] font-bold text-sky-700 transition hover:bg-sky-100"
                              >
                                <KeyRound className="size-3.5" /> Reset MK
                              </button>

                              {/* Mở hạn mức dung lượng (ĐANG KHÓA cho sau này) */}
                              <button
                                type="button"
                                onClick={() => setQuotaPreviewUser(user)}
                                title="Mở hạn mức dung lượng lưu trữ (Đang tạm khóa để dùng sau)"
                                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-500 transition hover:border-slate-400 hover:bg-slate-100"
                              >
                                <Lock className="size-3" /> Hạn mức
                              </button>

                              {/* Tạm khóa / Mở khóa (áp dụng cho Thành viên & Quản trị viên, không tác động Admin) */}
                              {isManageable && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setToggleTarget(user);
                                    setToggleReason(user.adminNote);
                                  }}
                                  title={user.isActive ? "Khóa tài khoản này" : "Mở khóa lại tài khoản này"}
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition",
                                    user.isActive
                                      ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                      : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
                                  )}
                                >
                                  {user.isActive ? <Ban className="size-3.5" /> : <UserCheck className="size-3.5" />}
                                  {user.isActive ? "Khóa" : "Mở khóa"}
                                </button>
                              )}

                              {/* Xóa tài khoản (áp dụng cho Thành viên & Quản trị viên, không xóa Admin) */}
                              {isManageable && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteTarget(user);
                                    setDeleteConfirmEmail("");
                                  }}
                                  title="Xóa vĩnh viễn tài khoản và toàn bộ dữ liệu"
                                  aria-label={`Xóa tài khoản ${user.email}`}
                                  className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 transition hover:bg-rose-50"
                                >
                                  <Trash2 className="size-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 2: KIỂM DUYỆT BÀI HÁT CÔNG KHAI */}
      {activeTab === "moderation" && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Bài hát đang công khai trên toàn hệ thống ({filteredSongs.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Quản trị viên có thể chuyển bài hát chưa chuẩn về chế độ riêng tư hoặc gỡ bỏ bài hát vi phạm.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
              <input
                value={songQuery}
                onChange={(event) => setSongQuery(event.target.value)}
                placeholder="Tìm tên bài hát, tác giả, người đăng..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-xs outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
              />
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs">
            {filteredSongs.length === 0 ? (
              <div className="px-6 py-14 text-center text-xs text-slate-500">
                Không có bài hát công khai nào phù hợp.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredSongs.map((song) => {
                  const busy = moderatingSongId === song.id;
                  return (
                    <div
                      key={song.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-slate-50/70"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/songs?id=${encodeURIComponent(song.id)}`}
                            className="truncate text-sm font-bold text-slate-900 hover:text-violet-700"
                          >
                            {song.title}
                          </Link>
                          {song.hasPdf && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              <FileText className="size-2.5" /> PDF
                            </span>
                          )}
                          {song.categories.slice(0, 2).map((cat) => (
                            <span
                              key={cat}
                              className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700"
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {song.author ? `Nhạc sĩ: ${song.author} · ` : ""}
                          Đăng bởi: <strong className="text-slate-700">{song.createdByName}</strong> · Cập nhật:{" "}
                          {song.updatedAtLabel}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <Link
                          href={`/songs?id=${encodeURIComponent(song.id)}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-violet-300 hover:text-violet-700"
                        >
                          <Eye className="size-3.5" /> Xem
                        </Link>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleHideSong(song)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                        >
                          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Lock className="size-3.5" />}
                          Ẩn riêng tư
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setDeleteSongTarget(song)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="size-3.5" /> Xóa
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: NHẬT KÝ HOẠT ĐỘNG QUẢN TRỊ (chỉ Admin tối cao) */}
      {isSuperAdmin && activeTab === "audit" && (
        <section className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
          <div className="mb-4 border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">Nhật ký thao tác Quản trị viên (60 gần nhất)</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tự động ghi lại các thay đổi trạng thái tài khoản, khôi phục mật khẩu, phân quyền và kiểm duyệt nội dung.
            </p>
          </div>

          {auditLogs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-12 text-center text-xs text-slate-500">
              Chưa có hoạt động quản trị nào được ghi nhận.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {auditLogs.map((log) => {
                const meta = AUDIT_ACTION_META[log.action] ?? {
                  label: log.action,
                  tone: "bg-slate-100 text-slate-700",
                };
                const reason =
                  typeof log.details?.reason === "string" && log.details.reason.trim()
                    ? log.details.reason.trim()
                    : null;

                return (
                  <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn("rounded-md px-2 py-0.5 text-[11px] font-bold", meta.tone)}>
                        {meta.label}
                      </span>
                      <span className="font-bold text-slate-800">{log.targetLabel}</span>
                      <span className="text-slate-400">bởi {log.actorName}</span>
                      {reason && <span className="text-[11px] italic text-slate-500">({reason})</span>}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="size-3" /> {log.createdAtLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* MODAL 1: CHI TIẾT TÀI KHOẢN + GHI CHÚ + QUYỀN + HẠN MỨC (KHÓA) */}
      {detailUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết tài khoản"
          onClick={(event) => {
            if (event.target === event.currentTarget) setDetailUser(null);
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-base font-extrabold text-white">
                  {detailUser.displayName.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-base font-bold text-slate-950">
                      {detailUser.saintName ? `${detailUser.saintName} ${detailUser.displayName}` : detailUser.displayName}
                    </h2>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[10px] font-bold",
                        detailUser.role === "admin"
                          ? "bg-slate-900 text-amber-300"
                          : detailUser.role === "moderator"
                            ? "bg-indigo-100 text-indigo-700"
                            : "bg-slate-100 text-slate-700",
                      )}
                    >
                      {detailUser.role === "admin"
                        ? "Admin"
                        : detailUser.role === "moderator"
                          ? "Quản trị viên"
                          : "Thành viên"}
                    </span>
                    <span
                      className={cn(
                        "whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold",
                        detailUser.isActive ? "bg-emerald-50 text-emerald-700" : "bg-rose-100 text-rose-700",
                      )}
                    >
                      {detailUser.isActive ? "Bình thường" : "Đang khóa"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{detailUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailUser(null)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {/* Thông tin cơ bản */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                <InfoRow icon={Mail} label="Email" value={detailUser.email} />
                <InfoRow icon={Phone} label="Số điện thoại" value={detailUser.phone || "Chưa cập nhật"} />
                <InfoRow icon={CalendarDays} label="Ngày sinh" value={formatDateVi(detailUser.dateOfBirth)} />
                <InfoRow icon={Building2} label="Giáo xứ / Cộng đoàn" value={detailUser.parishName || "Chưa cập nhật"} />
                <InfoRow icon={MapPin} label="Giáo phận" value={detailUser.dioceseName || "Chưa cập nhật"} />
                <InfoRow icon={UserCog} label="Ban ngành / Vai trò" value={detailUser.ministryRole || "Chưa cập nhật"} />
                <InfoRow icon={Clock} label="Ngày tham gia" value={detailUser.createdAtLabel} />
                <InfoRow icon={Clock} label="Đăng nhập gần nhất" value={detailUser.lastSignInLabel} />
              </div>

              {detailUser.bio && (
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                  <p className="text-[11px] font-bold text-slate-500">Giới thiệu ngắn</p>
                  <p className="mt-1 whitespace-pre-line text-slate-700">{detailUser.bio}</p>
                </div>
              )}

              {/* Thống kê dữ liệu tài khoản */}
              <div className="grid grid-cols-4 gap-2">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-center">
                  <Presentation className="mx-auto size-4 text-violet-600" />
                  <p className="mt-1 text-base font-extrabold text-slate-900">{detailUser.slidesCount}</p>
                  <p className="text-[10px] font-semibold text-slate-500">Slide</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-center">
                  <Music2 className="mx-auto size-4 text-amber-600" />
                  <p className="mt-1 text-base font-extrabold text-slate-900">{detailUser.songsCount}</p>
                  <p className="text-[10px] font-semibold text-slate-500">Bài hát</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-center">
                  <Layers className="mx-auto size-4 text-sky-600" />
                  <p className="mt-1 text-base font-extrabold text-slate-900">{detailUser.sectionsCount}</p>
                  <p className="text-[10px] font-semibold text-slate-500">Section</p>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 text-center">
                  <HardDrive className="mx-auto size-4 text-emerald-600" />
                  <p className="mt-1 text-base font-extrabold text-slate-900">
                    {formatFileSize(detailUser.usedStorageBytes)}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-500">{detailUser.usedFilesCount} tệp</p>
                </div>
              </div>

              {/* Hạn mức bộ nhớ (ĐANG TẠM KHÓA) */}
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-slate-700">
                    <Lock className="size-3.5 text-slate-500" /> Hạn mức dung lượng bộ nhớ
                  </span>
                  <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    Tạm khóa — Dùng cho giai đoạn sau
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Mức mặc định hiện tại: <strong>{detailUser.storageQuotaMb} MB</strong> (đang dùng{" "}
                  <strong>{formatFileSize(detailUser.usedStorageBytes)}</strong>). Chức năng mở rộng/giới hạn dung lượng
                  từng tài khoản sẽ được mở khóa ở phiên bản sau.
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 opacity-60">
                  {["500 MB", "1 GB", "2 GB", "5 GB"].map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      disabled
                      className="cursor-not-allowed rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-500"
                    >
                      {tier}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ghi chú nội bộ của Admin */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <label htmlFor="admin-user-note" className="block font-bold text-slate-800">
                  Ghi chú nội bộ của Quản trị viên (chỉ Admin nhìn thấy)
                </label>
                <textarea
                  id="admin-user-note"
                  rows={2}
                  maxLength={400}
                  value={noteDraft}
                  onChange={(event) => setNoteDraft(event.target.value)}
                  placeholder="Ví dụ: Trưởng ban truyền thông giáo xứ, lý do tạm khóa hoặc ghi chú hỗ trợ..."
                  className="mt-1.5 w-full resize-y rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs outline-none focus:border-violet-400 focus:bg-white"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  {detailUser.role === "admin" ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                      <ShieldCheck className="size-3.5 text-amber-600" />
                      Tài khoản Admin được bảo vệ cấp cơ sở dữ liệu
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={roleUpdatingId === detailUser.id}
                      onClick={() => void handleToggleModeratorRole(detailUser)}
                      title="Quản trị viên có quyền kiểm duyệt/xóa bài hát công khai & quản lý kinh, nhưng không có bất kỳ quyền nào trên tài khoản khác"
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-bold transition disabled:opacity-50",
                        detailUser.role === "moderator"
                          ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                          : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
                      )}
                    >
                      {roleUpdatingId === detailUser.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Shield className="size-3.5" />
                      )}
                      {detailUser.role === "moderator" ? "Gỡ quyền Quản trị viên" : "Cấp quyền Quản trị viên (QTV)"}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isSavingNote}
                    onClick={() => void handleSaveNote()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-violet-700 disabled:opacity-60"
                  >
                    {isSavingNote ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                    Lưu ghi chú
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ĐẶT LẠI MẬT KHẨU (GỬI EMAIL + ĐẶT TRỰC TIẾP) */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Đặt lại mật khẩu tài khoản"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isResettingPassword) setResetTarget(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                  <KeyRound className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Đặt lại mật khẩu</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {resetTarget.displayName} ({resetTarget.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isResettingPassword}
                onClick={() => setResetTarget(null)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              {/* Cách 1: Gửi email khôi phục (luôn khả dụng) */}
              <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5">
                <p className="font-bold text-slate-900">Cách 1: Gửi email liên kết đặt lại mật khẩu (Khuyên dùng)</p>
                <p className="mt-1 leading-5 text-slate-600">
                  Hệ thống gửi thư chứa liên kết an toàn tới <strong>{resetTarget.email}</strong> để người dùng tự nhập
                  mật khẩu mới.
                </p>
                <button
                  type="button"
                  disabled={isResettingPassword}
                  onClick={() => void handleSendPasswordReset()}
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-sky-700 disabled:opacity-60"
                >
                  {isResettingPassword ? <Loader2 className="size-3.5 animate-spin" /> : <Mail className="size-3.5" />}
                  Gửi email đặt lại mật khẩu
                </button>
              </div>

              {/* Cách 2: Đặt mật khẩu trực tiếp (cần SUPABASE_SERVICE_ROLE_KEY) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-slate-900">Cách 2: Đặt mật khẩu tạm trực tiếp</p>
                  {!serviceRoleConfigured && (
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                      Cần khóa máy chủ
                    </span>
                  )}
                </div>

                {serviceRoleConfigured ? (
                  <div className="mt-2.5 space-y-2.5">
                    <div className="relative">
                      <input
                        type={showDirectPassword ? "text" : "password"}
                        value={directPassword}
                        onChange={(event) => setDirectPassword(event.target.value)}
                        placeholder="Nhập mật khẩu mới (tối thiểu 8 ký tự)..."
                        minLength={8}
                        maxLength={72}
                        className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-9 pl-3 text-xs outline-none focus:border-violet-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowDirectPassword((v) => !v)}
                        className="absolute top-2 right-2.5 text-slate-400 hover:text-slate-700"
                        aria-label="Hiện hoặc ẩn mật khẩu"
                      >
                        {showDirectPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={isResettingPassword || directPassword.length < 8}
                      onClick={() => void handleDirectPasswordReset()}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
                    >
                      {isResettingPassword ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
                      Cập nhật mật khẩu ngay
                    </button>
                  </div>
                ) : (
                  <p className="mt-1 text-[11px] leading-5 text-slate-500">
                    Để đặt mật khẩu trực tiếp không cần qua email, hãy thêm biến <code>SUPABASE_SERVICE_ROLE_KEY</code> vào
                    môi trường máy chủ (<code>.env.local</code>).
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: TẠM KHÓA / MỞ KHÓA TÀI KHOẢN */}
      {toggleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Thay đổi trạng thái tài khoản"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isTogglingActive) setToggleTarget(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl",
                    toggleTarget.isActive ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700",
                  )}
                >
                  {toggleTarget.isActive ? <Ban className="size-5" /> : <UserCheck className="size-5" />}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {toggleTarget.isActive ? "Tạm khóa tài khoản" : "Mở khóa tài khoản"}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {toggleTarget.displayName} ({toggleTarget.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isTogglingActive}
                onClick={() => setToggleTarget(null)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              <p className="leading-5 text-slate-600">
                {toggleTarget.isActive
                  ? "Khi tạm khóa, tài khoản này sẽ lập tức bị đăng xuất và không thể đăng nhập lại cho tới khi Quản trị viên mở khóa. Dữ liệu và tệp tin của tài khoản vẫn được giữ nguyên."
                  : "Tài khoản này sẽ được phép đăng nhập và sử dụng bình thường trở lại."}
              </p>

              <label className="block font-bold text-slate-700">
                Lý do / Ghi chú (tùy chọn)
                <input
                  value={toggleReason}
                  onChange={(event) => setToggleReason(event.target.value)}
                  maxLength={300}
                  placeholder={toggleTarget.isActive ? "Ví dụ: Tạm ngưng theo yêu cầu giáo xứ..." : "Ví dụ: Đã xác minh mở lại..."}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-normal outline-none focus:border-violet-400 focus:bg-white"
                />
              </label>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isTogglingActive}
                  onClick={() => setToggleTarget(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isTogglingActive}
                  onClick={() => void handleToggleActiveConfirm()}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white disabled:opacity-60",
                    toggleTarget.isActive ? "bg-amber-600 hover:bg-amber-700" : "bg-emerald-600 hover:bg-emerald-700",
                  )}
                >
                  {isTogglingActive && <Loader2 className="size-3.5 animate-spin" />}
                  {toggleTarget.isActive ? "Xác nhận tạm khóa" : "Mở khóa ngay"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: MỞ HẠN MỨC DUNG LƯỢNG BỘ NHỚ (ĐANG KHÓA THEO YÊU CẦU) */}
      {quotaPreviewUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Hạn mức dung lượng lưu trữ"
          onClick={(event) => {
            if (event.target === event.currentTarget) setQuotaPreviewUser(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <Lock className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Mở hạn mức dung lượng bộ nhớ</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {quotaPreviewUser.displayName} ({quotaPreviewUser.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuotaPreviewUser(null)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-bold">Tính năng đang được tạm khóa</p>
                  <p className="mt-0.5 leading-5 text-amber-800">
                    Cơ sở dữ liệu (cột <code>storage_quota_mb</code>) và giao diện quản trị đã được chuẩn bị sẵn sàng
                    nhưng tạm khóa thao tác theo cấu hình hiện tại để kích hoạt cho giai đoạn sau.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Dung lượng đang sử dụng</span>
                  <span className="font-bold text-slate-900">
                    {formatFileSize(quotaPreviewUser.usedStorageBytes)} / {quotaPreviewUser.storageQuotaMb} MB
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Tổng số tệp hiện có: {quotaPreviewUser.usedFilesCount} tệp (hình ảnh slide, section &amp; sheet nhạc PDF).
                </p>
              </div>

              <div className="space-y-2 opacity-55">
                <span className="block font-bold text-slate-600">Các gói hạn mức dự kiến (Đang khóa)</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "500 MB (Mặc định)", desc: "Tài khoản chuẩn" },
                    { label: "1 GB", desc: "Giáo xứ vừa" },
                    { label: "2 GB", desc: "Giáo xứ lớn" },
                    { label: "5 GB", desc: "Mở rộng đặc biệt" },
                  ].map((tier) => (
                    <button
                      key={tier.label}
                      type="button"
                      disabled
                      className="cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left"
                    >
                      <p className="font-bold text-slate-700">{tier.label}</p>
                      <p className="text-[10px] text-slate-400">{tier.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setQuotaPreviewUser(null)}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: XÓA VĨNH VIỄN TÀI KHOẢN */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận xóa tài khoản"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isDeletingUser) setDeleteTarget(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                  <Trash2 className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Xóa vĩnh viễn tài khoản</h3>
                  <p className="mt-0.5 text-xs text-slate-500">{deleteTarget.email}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeletingUser}
                onClick={() => setDeleteTarget(null)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 leading-5 text-rose-900">
                Thao tác này sẽ <strong>xóa vĩnh viễn</strong> tài khoản <strong>{deleteTarget.displayName}</strong> cùng
                toàn bộ {deleteTarget.slidesCount} slide, {deleteTarget.songsCount} bài hát, {deleteTarget.sectionsCount}{" "}
                section và {deleteTarget.usedFilesCount} tệp tin ({formatFileSize(deleteTarget.usedStorageBytes)}).{" "}
                <strong>Không thể hoàn tác.</strong>
              </div>

              <label className="block font-bold text-slate-700">
                Nhập chính xác email <span className="font-mono text-rose-700">{deleteTarget.email}</span> để xác nhận:
                <input
                  value={deleteConfirmEmail}
                  onChange={(event) => setDeleteConfirmEmail(event.target.value)}
                  placeholder={deleteTarget.email}
                  autoComplete="off"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-rose-400 focus:bg-white"
                />
              </label>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isDeletingUser}
                  onClick={() => setDeleteTarget(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={
                    isDeletingUser ||
                    deleteConfirmEmail.trim().toLowerCase() !== deleteTarget.email.trim().toLowerCase()
                  }
                  onClick={() => void handleDeleteUserConfirm()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isDeletingUser ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                  {isDeletingUser ? "Đang xóa..." : "Xóa vĩnh viễn"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: XÁC NHẬN XÓA BÀI HÁT CÔNG KHAI */}
      {deleteSongTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Xóa bài hát công khai"
          onClick={(event) => {
            if (event.target === event.currentTarget && !moderatingSongId) setDeleteSongTarget(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="text-sm font-bold text-slate-900">Xóa bài hát công khai</h3>
              <p className="mt-0.5 text-xs text-slate-500">&ldquo;{deleteSongTarget.title}&rdquo;</p>
            </div>
            <div className="space-y-4 p-5 text-xs">
              <p className="leading-5 text-slate-600">
                Bạn có chắc chắn muốn xóa vĩnh viễn bài hát <strong>{deleteSongTarget.title}</strong> (do{" "}
                <strong>{deleteSongTarget.createdByName}</strong> đăng) cùng tệp sheet nhạc PDF đính kèm (nếu có)?
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={Boolean(moderatingSongId)}
                  onClick={() => setDeleteSongTarget(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={Boolean(moderatingSongId)}
                  onClick={() => void handleDeleteSongConfirm()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {moderatingSongId ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
                  Xóa bài hát
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-[10px] font-bold tracking-wide text-slate-400 uppercase">
        <Icon className="size-3" /> {label}
      </p>
      <p className="mt-1 truncate font-semibold text-slate-800" title={value}>
        {value}
      </p>
    </div>
  );
}
