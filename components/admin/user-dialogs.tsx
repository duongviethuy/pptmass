"use client";

import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Save,
  ShieldCheck,
  Trash2,
  UserCog,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import {
  adminDeleteUserAccount,
  adminSendPasswordReset,
  adminSetUserPasswordDirect,
  adminSetUserRole,
  adminSetUserStorageQuota,
  adminToggleUserActive,
  adminUpdateUserProfile,
} from "@/app/admin/actions";
import { ROLE_BADGE_META } from "@/components/admin/admin-types";
import type { AdminUserRecord } from "@/lib/admin";
import type { UserRole } from "@/lib/auth";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

function useEscapeClose(onClose: () => void, disabled = false) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !disabled) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose, disabled]);
}

export function UserEditDialog({
  user,
  onClose,
  onSuccess,
  onNotify,
}: {
  user: AdminUserRecord;
  onClose: () => void;
  onSuccess: (updated: Partial<AdminUserRecord>) => void;
  onNotify: (type: "success" | "error", message: string) => void;
}) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [saintName, setSaintName] = useState(user.saintName);
  const [phone, setPhone] = useState(user.phone);
  const [parishName, setParishName] = useState(user.parishName);
  const [dioceseName, setDioceseName] = useState(user.dioceseName);
  const [ministryRole, setMinistryRole] = useState(user.ministryRole);
  const [adminNote, setAdminNote] = useState(user.adminNote);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEscapeClose(onClose, isSubmitting);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await adminUpdateUserProfile({
        targetUserId: user.id,
        targetEmail: user.email,
        displayName,
        saintName,
        phone,
        parishName,
        dioceseName,
        ministryRole,
        adminNote,
      });
      if (res.status === "error") {
        setError(res.message);
        return;
      }
      onSuccess({
        displayName: displayName.trim(),
        saintName: saintName.trim(),
        phone: phone.trim(),
        parishName: parishName.trim(),
        dioceseName: dioceseName.trim(),
        ministryRole: ministryRole.trim(),
        adminNote: adminNote.trim(),
      });
      onNotify("success", res.message);
      onClose();
    } catch {
      setError("Không thể kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-user-dialog-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
              <UserCog className="size-4" />
            </span>
            <div>
              <h3 id="edit-user-dialog-title" className="text-sm font-bold text-slate-900">
                Chỉnh sửa hồ sơ người dùng
              </h3>
              <p className="text-[11px] text-slate-500">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="max-h-[72vh] space-y-3.5 overflow-y-auto p-5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Tên hiển thị *</label>
              <input
                required
                minLength={2}
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Tên Thánh</label>
              <input
                maxLength={60}
                value={saintName}
                onChange={(e) => setSaintName(e.target.value)}
                placeholder="VD: Phêrô"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Số điện thoại</label>
              <input
                maxLength={24}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Vai trò mục vụ</label>
              <input
                maxLength={80}
                value={ministryRole}
                onChange={(e) => setMinistryRole(e.target.value)}
                placeholder="VD: Ca trưởng"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Giáo xứ / Cộng đoàn</label>
              <input
                maxLength={120}
                value={parishName}
                onChange={(e) => setParishName(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Giáo phận</label>
              <input
                maxLength={120}
                value={dioceseName}
                onChange={(e) => setDioceseName(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">Ghi chú quản trị nội bộ</label>
            <textarea
              rows={3}
              maxLength={400}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Chỉ Admin hệ thống nhìn thấy ghi chú này..."
              className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-60"
          >
            {isSubmitting ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            Lưu thay đổi
          </button>
        </div>
      </form>
    </div>
  );
}

export function RoleChangeDialog({
  user,
  onClose,
  onSuccess,
  onNotify,
}: {
  user: AdminUserRecord;
  onClose: () => void;
  onSuccess: (nextRole: UserRole) => void;
  onNotify: (type: "success" | "error", message: string) => void;
}) {
  const [nextRole, setNextRole] = useState<UserRole>(user.role);
  const [adminPassword, setAdminPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEscapeClose(onClose, isSubmitting);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting || nextRole === user.role) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await adminSetUserRole({
        targetUserId: user.id,
        targetEmail: user.email,
        nextRole,
        adminPassword,
      });
      if (res.status === "error") {
        setError(res.message);
        return;
      }
      onSuccess(nextRole);
      onNotify("success", res.message);
      onClose();
    } catch {
      setError("Không thể kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-dialog-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
              <ShieldCheck className="size-4" />
            </span>
            <div>
              <h3 id="role-dialog-title" className="text-sm font-bold text-slate-900">
                Thay đổi vai trò phân quyền
              </h3>
              <p className="text-[11px] text-slate-500">
                {user.displayName} · {user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div className="space-y-2">
            <p className="font-semibold text-slate-700">Chọn vai trò mới</p>
            {(["member", "moderator", "admin"] as const).map((roleOption) => {
              const meta = ROLE_BADGE_META[roleOption];
              const selected = nextRole === roleOption;
              return (
                <button
                  key={roleOption}
                  type="button"
                  onClick={() => setNextRole(roleOption)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl border p-3 text-left transition",
                    selected
                      ? "border-violet-500 bg-violet-50/70 ring-1 ring-violet-500/20"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70",
                  )}
                >
                  <div>
                    <p className="font-bold text-slate-900">{meta.label}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {roleOption === "admin"
                        ? "Toàn quyền quản lý hệ thống, người dùng và nhật ký kiểm toán."
                        : roleOption === "moderator"
                          ? "Quản lý ảnh công khai dùng chung và kiểm duyệt bài hát."
                          : "Sử dụng đầy đủ tính năng soạn trình chiếu và lưu trữ cá nhân."}
                    </p>
                  </div>
                  <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-bold", meta.badgeClass)}>
                    {meta.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>

          <div>
            <label htmlFor="admin-reauth-pw" className="mb-1 flex items-center gap-1.5 font-semibold text-slate-700">
              <Lock className="size-3.5 text-violet-600" />
              Mật khẩu xác nhận của bạn (Admin hiện tại) *
            </label>
            <div className="relative">
              <input
                id="admin-reauth-pw"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Nhập mật khẩu phiên Admin hiện tại..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-9 pl-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitting || nextRole === user.role || !adminPassword.trim()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-50"
          >
            {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
            Xác nhận phân quyền
          </button>
        </div>
      </form>
    </div>
  );
}

export function StatusConfirmDialog({
  user,
  onClose,
  onSuccess,
  onNotify,
}: {
  user: AdminUserRecord;
  onClose: () => void;
  onSuccess: (nextActive: boolean, reason?: string) => void;
  onNotify: (type: "success" | "error", message: string) => void;
}) {
  const nextActive = !user.isActive;
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEscapeClose(onClose, isSubmitting);

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await adminToggleUserActive({
        targetUserId: user.id,
        targetEmail: user.email,
        nextActive,
        reason: reason.trim() || undefined,
      });
      if (res.status === "error") {
        setError(res.message);
        return;
      }
      onSuccess(nextActive, reason.trim() || undefined);
      onNotify("success", res.message);
      onClose();
    } catch {
      setError("Không thể kết nối máy chủ. Vui lòng thử lại.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-dialog-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleConfirm(e)}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
      >
        <div className="p-5">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-xl",
                nextActive ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600",
              )}
            >
              <AlertTriangle className="size-5" />
            </span>
            <div>
              <h3 id="status-dialog-title" className="text-sm font-bold text-slate-900">
                {nextActive ? "Mở khóa tài khoản người dùng?" : "Tạm khóa tài khoản người dùng?"}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {nextActive
                  ? `Khôi phục quyền đăng nhập và làm việc cho ${user.displayName} (${user.email}).`
                  : `Tài khoản ${user.displayName} (${user.email}) sẽ bị thu hồi phiên và không thể đăng nhập cho đến khi được mở lại.`}
              </p>
            </div>
          </div>

          <div className="mt-4">
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Lý do / Ghi chú nhật ký (tùy chọn)
            </label>
            <input
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ghi nhận lý do vào nhật ký quản trị..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </div>

          {error && (
            <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-60",
              nextActive ? "bg-emerald-600 hover:bg-emerald-700" : "bg-amber-600 hover:bg-amber-700",
            )}
          >
            {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
            {nextActive ? "Xác nhận mở khóa" : "Xác nhận tạm khóa"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function PasswordManageDialog({
  user,
  serviceRoleConfigured,
  onClose,
  onNotify,
}: {
  user: AdminUserRecord;
  serviceRoleConfigured: boolean;
  onClose: () => void;
  onNotify: (type: "success" | "error", message: string) => void;
}) {
  const [mode, setMode] = useState<"email" | "direct">("email");
  const [newPassword, setNewPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEscapeClose(onClose, isSubmitting);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res =
        mode === "email"
          ? await adminSendPasswordReset({ targetUserId: user.id, targetEmail: user.email })
          : await adminSetUserPasswordDirect({
              targetUserId: user.id,
              targetEmail: user.email,
              newPassword,
            });
      if (res.status === "error") {
        setError(res.message);
        return;
      }
      onNotify("success", res.message);
      onClose();
    } catch {
      setError("Không thể kết nối máy chủ.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pw-dialog-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
              <KeyRound className="size-4" />
            </span>
            <div>
              <h3 id="pw-dialog-title" className="text-sm font-bold text-slate-900">
                Cấp lại mật khẩu
              </h3>
              <p className="text-[11px] text-slate-500">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("email")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-xl border py-2 font-semibold transition",
                mode === "email"
                  ? "border-violet-300 bg-violet-50 text-violet-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              <Mail className="size-3.5" /> Gửi email đặt lại
            </button>
            <button
              type="button"
              disabled={!serviceRoleConfigured || user.role === "admin"}
              onClick={() => setMode("direct")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-xl border py-2 font-semibold transition disabled:opacity-40",
                mode === "direct"
                  ? "border-violet-300 bg-violet-50 text-violet-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              <KeyRound className="size-3.5" /> Đặt trực tiếp
            </button>
          </div>

          {mode === "email" ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 leading-relaxed text-slate-600">
              Hệ thống sẽ gửi một liên kết khôi phục mật khẩu một lần tới{" "}
              <strong className="text-slate-900">{user.email}</strong>.
            </p>
          ) : (
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Mật khẩu tạm mới (8–72 ký tự) *</label>
              <input
                type="text"
                required
                minLength={8}
                maxLength={72}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nhập mật khẩu tạm..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitting || (mode === "direct" && newPassword.trim().length < 8)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-50"
          >
            {isSubmitting && <Loader2 className="size-3.5 animate-spin" />}
            {mode === "email" ? "Gửi liên kết" : "Đặt mật khẩu"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function DeleteUserDialog({
  user,
  onClose,
  onDeleted,
  onNotify,
}: {
  user: AdminUserRecord;
  onClose: () => void;
  onDeleted: (deletedId: string) => void;
  onNotify: (type: "success" | "error", message: string) => void;
}) {
  const [confirmEmail, setConfirmEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEscapeClose(onClose, isSubmitting);

  const emailMatches = confirmEmail.trim().toLowerCase() === user.email.trim().toLowerCase();

  async function handleDelete(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting || !emailMatches) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await adminDeleteUserAccount({
        targetUserId: user.id,
        confirmEmail: confirmEmail.trim(),
      });
      if (res.status === "error") {
        setError(res.message);
        return;
      }
      onDeleted(user.id);
      onNotify("success", res.message);
      onClose();
    } catch {
      setError("Không thể kết nối máy chủ.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-user-dialog-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleDelete(e)}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-rose-200 bg-white text-slate-900 shadow-2xl"
      >
        <div className="p-5 text-xs">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <Trash2 className="size-5" />
            </span>
            <div>
              <h3 id="delete-user-dialog-title" className="text-sm font-bold text-slate-900">
                Xóa vĩnh viễn tài khoản người dùng
              </h3>
              <p className="mt-1 leading-relaxed text-slate-600">
                Hành động này sẽ xóa hoàn toàn <strong className="text-slate-900">{user.displayName}</strong> cùng{" "}
                <strong className="text-slate-900">{user.slidesCount}</strong> bài trình chiếu,{" "}
                <strong className="text-slate-900">{user.songsCount}</strong> bài hát,{" "}
                <strong className="text-slate-900">{user.sectionsCount}</strong> slide nhỏ và{" "}
                <strong className="text-slate-900">{user.usedFilesCount}</strong> tệp lưu trữ (
                {formatFileSize(user.usedStorageBytes)}).{" "}
                <strong className="text-rose-700">Không thể hoàn tác.</strong>
              </p>
            </div>
          </div>

          <div className="mt-4">
            <label className="mb-1 block font-semibold text-slate-700">
              Nhập chính xác email <code className="font-mono text-rose-700">{user.email}</code> để xác nhận:
            </label>
            <input
              required
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder={user.email}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-slate-900 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
            />
          </div>

          {error && (
            <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !emailMatches}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-45"
          >
            {isSubmitting ? <Loader2 className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
            Xóa vĩnh viễn
          </button>
        </div>
      </form>
    </div>
  );
}

/** Hộp thoại chỉ dành cho Admin: điều chỉnh hạn mức lưu trữ riêng (MB) hoặc đặt lại về mặc định theo vai trò. */
export function StorageQuotaDialog({
  user,
  onClose,
  onSuccess,
  onNotify,
}: {
  user: AdminUserRecord;
  onClose: () => void;
  onSuccess: (updated: Partial<AdminUserRecord>) => void;
  onNotify: (type: "success" | "error", message: string) => void;
}) {
  const [useDefault, setUseDefault] = useState(user.storageQuotaBytes === null);
  const [quotaMbText, setQuotaMbText] = useState(
    String(Math.max(0, Math.round((user.storageQuotaBytes ?? user.effectiveQuotaBytes) / (1024 * 1024)))),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEscapeClose(onClose, isSubmitting);

  const presets = [25, 50, 100, 250, 500, 1024];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    let quotaMb: number | null = null;
    if (!useDefault) {
      const parsed = Number(quotaMbText.trim());
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_048_576) {
        setError("Hạn mức hợp lệ từ 0 MB đến 1.048.576 MB (1 TB).");
        return;
      }
      quotaMb = Math.round(parsed);
    }

    setIsSubmitting(true);
    try {
      const res = await adminSetUserStorageQuota({
        targetUserId: user.id,
        targetEmail: user.email,
        quotaMb,
      });
      if (res.status === "error") {
        setError(res.message);
        return;
      }
      onSuccess({
        storageQuotaBytes: quotaMb === null ? null : quotaMb * 1024 * 1024,
        effectiveQuotaBytes: quotaMb === null ? user.effectiveQuotaBytes : quotaMb * 1024 * 1024,
      });
      onNotify("success", res.message);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quota-dialog-title"
      className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between rounded-t-2xl border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 id="quota-dialog-title" className="text-sm font-bold text-slate-900">
              Điều chỉnh hạn mức lưu trữ
            </h3>
            <p className="text-xs text-slate-500">
              {user.displayName} ({user.email})
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng"
            className="inline-flex size-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-slate-600">
            Đang dùng: <strong className="text-slate-900">{formatFileSize(user.usedStorageBytes)}</strong> (
            {user.usedFilesCount} tệp) · Hạn mức hiện tại:{" "}
            <strong className="text-slate-900">{formatFileSize(user.effectiveQuotaBytes)}</strong>
          </div>

          <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={useDefault}
              onChange={(e) => setUseDefault(e.target.checked)}
              className="size-4 rounded border-slate-300 text-violet-700 focus:ring-violet-200"
            />
            Dùng hạn mức mặc định theo vai trò ({ROLE_BADGE_META[user.role].shortLabel})
          </label>

          {!useDefault && (
            <div className="space-y-2.5">
              <div>
                <label htmlFor="user-quota-mb-input" className="mb-1 block font-semibold text-slate-700">
                  Hạn mức riêng (MB)
                </label>
                <input
                  id="user-quota-mb-input"
                  type="number"
                  min={0}
                  max={1048576}
                  step={1}
                  value={quotaMbText}
                  onChange={(e) => setQuotaMbText(e.target.value)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 text-slate-900 outline-none focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {presets.map((mb) => (
                  <button
                    key={mb}
                    type="button"
                    onClick={() => setQuotaMbText(String(mb))}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
                      Number(quotaMbText) === mb
                        ? "border-violet-300 bg-violet-50 text-violet-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-medium text-rose-700">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 rounded-b-2xl border-t border-slate-200 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-45"
          >
            {isSubmitting ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            Lưu hạn mức
          </button>
        </div>
      </form>
    </div>
  );
}
