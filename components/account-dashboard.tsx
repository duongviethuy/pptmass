"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Cross,
  Eye,
  EyeOff,
  FolderOpen,
  HardDrive,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Monitor,
  Music2,
  Phone,
  Presentation,
  Save,
  Shield,
  ShieldCheck,
  User,
} from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import {
  changeAccountPassword,
  signOutAllDevices,
  signOutOtherDevices,
  updateAccountEmail,
  updateAccountProfile,
} from "@/app/account/actions";
import { AccountFileManager, formatFileSize } from "@/components/account-file-manager";
import type { AccountProfileData, AccountStats, ManagedUploadedFile } from "@/lib/account";
import type { SlideAspectRatio } from "@/lib/pptmass-types";
import { cn } from "@/lib/utils";

type AccountTab = "profile" | "security" | "files";

function evaluatePasswordStrength(password: string): { score: number; label: string; barColor: string } {
  if (!password) return { score: 0, label: "", barColor: "bg-slate-200" };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^a-zA-Z0-9]/.test(password)) score += 1;

  if (score <= 1) return { score: 1, label: "Yếu", barColor: "bg-rose-500" };
  if (score === 2) return { score: 2, label: "Trung bình", barColor: "bg-amber-500" };
  if (score === 3) return { score: 3, label: "Khá mạnh", barColor: "bg-sky-500" };
  return { score: 4, label: "Mạnh", barColor: "bg-emerald-500" };
}

export default function AccountDashboard({
  initialProfile,
  initialStats,
  initialFiles,
  storageConfigured,
  profileTableMissing = false,
  initialTab = "profile",
}: {
  initialProfile: AccountProfileData;
  initialStats: AccountStats;
  initialFiles: ManagedUploadedFile[];
  storageConfigured: boolean;
  profileTableMissing?: boolean;
  initialTab?: AccountTab;
}) {
  const [activeTab, setActiveTab] = useState<AccountTab>(initialTab);
  const [profile, setProfile] = useState<AccountProfileData>(initialProfile);
  const [files, setFiles] = useState<ManagedUploadedFile[]>(initialFiles);

  // Form hồ sơ cá nhân (lưu trực tiếp trong bảng public.profiles)
  const [saintName, setSaintName] = useState(initialProfile.saintName);
  const [displayName, setDisplayName] = useState(initialProfile.name);
  const [dateOfBirth, setDateOfBirth] = useState(initialProfile.dateOfBirth);
  const [phone, setPhone] = useState(initialProfile.phone);
  const [parishName, setParishName] = useState(initialProfile.parishName);
  const [dioceseName, setDioceseName] = useState(initialProfile.dioceseName);
  const [ministryRole, setMinistryRole] = useState(initialProfile.ministryRole);
  const [defaultAspectRatio, setDefaultAspectRatio] = useState<SlideAspectRatio>(initialProfile.defaultAspectRatio);
  const [bio, setBio] = useState(initialProfile.bio);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Form đổi email
  const [nextEmail, setNextEmail] = useState(initialProfile.email);
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const [emailFeedback, setEmailFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Form đổi mật khẩu
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Phiên đăng nhập
  const [isSigningOutOthers, setIsSigningOutOthers] = useState(false);
  const [sessionFeedback, setSessionFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const initial = profile.name.trim().charAt(0).toUpperCase() || "?";
  const passwordStrength = evaluatePasswordStrength(newPassword);
  const totalUploadedBytes = files.reduce((sum, item) => sum + item.sizeBytes, 0);

  function selectTab(tab: AccountTab) {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const nextUrl = tab === "profile" ? "/account" : `/account?tab=${tab}`;
      window.history.replaceState(null, "", nextUrl);
    }
  }

  async function handleProfileSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSavingProfile) return;
    setIsSavingProfile(true);
    setProfileFeedback(null);
    try {
      const result = await updateAccountProfile({
        displayName,
        saintName,
        dateOfBirth,
        phone,
        parishName,
        dioceseName,
        ministryRole,
        defaultAspectRatio,
        bio,
      });
      if (result.status === "success") {
        setProfile((prev) => ({
          ...prev,
          name: displayName.trim(),
          saintName: saintName.trim(),
          dateOfBirth: dateOfBirth.trim(),
          phone: phone.trim(),
          parishName: parishName.trim(),
          dioceseName: dioceseName.trim(),
          ministryRole: ministryRole.trim(),
          defaultAspectRatio,
          bio: bio.trim(),
        }));
        setProfileFeedback({ type: "success", message: result.message });
      } else {
        setProfileFeedback({ type: "error", message: result.message });
      }
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handleEmailSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSavingEmail) return;
    setIsSavingEmail(true);
    setEmailFeedback(null);
    try {
      const result = await updateAccountEmail({ email: nextEmail });
      setEmailFeedback({ type: result.status, message: result.message });
    } finally {
      setIsSavingEmail(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent) {
    event.preventDefault();
    if (isChangingPassword) return;
    setIsChangingPassword(true);
    setPasswordFeedback(null);
    try {
      const result = await changeAccountPassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (result.status === "success") {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setPasswordFeedback({ type: "success", message: result.message });
      } else {
        setPasswordFeedback({ type: "error", message: result.message });
      }
    } finally {
      setIsChangingPassword(false);
    }
  }

  async function handleSignOutOthers() {
    if (isSigningOutOthers) return;
    setIsSigningOutOthers(true);
    setSessionFeedback(null);
    try {
      const result = await signOutOtherDevices();
      setSessionFeedback({ type: result.status, message: result.message });
    } finally {
      setIsSigningOutOthers(false);
    }
  }

  const navTabs = [
    { id: "profile" as const, label: "Hồ sơ cá nhân", desc: "Tên hiển thị, giáo xứ, email", icon: User },
    { id: "security" as const, label: "Bảo mật & Phiên", desc: "Đổi mật khẩu, thiết bị đăng nhập", icon: Shield },
    {
      id: "files" as const,
      label: "Tệp đã tải lên",
      desc: `${files.length} tệp · ${formatFileSize(totalUploadedBytes)}`,
      icon: HardDrive,
      badge: files.length,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Đầu trang */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-violet-700"
          >
            <ArrowLeft className="size-3.5" /> Quay lại trang chủ
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950">Quản lý tài khoản</h1>
          <p className="mt-1 text-sm text-slate-500">
            Cập nhật thông tin cá nhân, bảo mật mật khẩu và quản lý toàn bộ hình ảnh, sheet nhạc PDF đã tải lên.
          </p>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Cột trái: Thẻ tài khoản + menu chuyển mục */}
        <aside className="space-y-3.5 lg:sticky lg:top-22">
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-lg font-extrabold text-white shadow-sm shadow-violet-200">
                {initial}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-950">
                  {profile.saintName ? `${profile.saintName} ${profile.name}` : profile.name}
                </p>
                <p className="truncate text-xs text-slate-500">{profile.email}</p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold",
                  profile.role === "admin"
                    ? "bg-slate-900 text-amber-300"
                    : profile.role === "moderator"
                      ? "bg-violet-100 text-violet-700"
                      : "bg-slate-100 text-slate-700",
                )}
              >
                <ShieldCheck className="size-3" />
                {profile.role === "admin" ? "Admin" : profile.role === "moderator" ? "Quản trị viên" : "Thành viên"}
              </span>
              {profile.emailConfirmed && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <BadgeCheck className="size-3" /> Đã xác thực
                </span>
              )}
            </div>
          </div>

          <nav
            aria-label="Mục quản lý tài khoản"
            className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200/90 bg-white p-2 shadow-2xs lg:grid-cols-1"
          >
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => selectTab(tab.id)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left transition",
                    active
                      ? "bg-violet-600 text-white shadow-xs"
                      : "text-slate-700 hover:bg-slate-100/80 hover:text-slate-950",
                  )}
                >
                  <Icon className={cn("size-4 shrink-0", active ? "text-white" : "text-slate-400")} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="truncate text-xs font-bold sm:text-sm">{tab.label}</p>
                      {typeof tab.badge === "number" && (
                        <span
                          className={cn(
                            "hidden rounded px-1.5 py-0.5 text-[10px] font-extrabold lg:inline-flex",
                            active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600",
                          )}
                        >
                          {tab.badge}
                        </span>
                      )}
                    </div>
                    <p
                      className={cn(
                        "hidden truncate text-[11px] lg:block",
                        active ? "text-violet-100" : "text-slate-400",
                      )}
                    >
                      {tab.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Cột phải: Nội dung từng tab */}
        <section className="min-w-0 space-y-4">
          {activeTab === "profile" && (
            <>
              {profileTableMissing && (
                <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-bold text-amber-900">Bảng `public.profiles` chưa được tạo trên Supabase</p>
                    <p className="mt-0.5 text-amber-800">
                      Hãy chạy mục 2 trong file <code>supabase/schema.sql</code> trong Supabase SQL Editor để tạo bảng hồ sơ người dùng và tự động chuyển đổi quyền từ bảng `admin_users` cũ.
                    </p>
                  </div>
                </div>
              )}

              {/* 4 ô vuông thống kê nhanh */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Link
                  href="/slides"
                  className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs transition hover:border-violet-300"
                >
                  <span className="flex size-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                    <Presentation className="size-4" />
                  </span>
                  <p className="mt-3 text-xl font-extrabold text-slate-950">{initialStats.slidesCount}</p>
                  <p className="text-xs font-medium text-slate-500">Slide đã lưu</p>
                </Link>

                <Link
                  href="/songs"
                  className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs transition hover:border-amber-300"
                >
                  <span className="flex size-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                    <Music2 className="size-4" />
                  </span>
                  <p className="mt-3 text-xl font-extrabold text-slate-950">{initialStats.songsCount}</p>
                  <p className="text-xs font-medium text-slate-500">Bài hát của bạn</p>
                </Link>

                <Link
                  href="/sections"
                  className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs transition hover:border-sky-300"
                >
                  <span className="flex size-8 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
                    <Layers className="size-4" />
                  </span>
                  <p className="mt-3 text-xl font-extrabold text-slate-950">{initialStats.sectionsCount}</p>
                  <p className="text-xs font-medium text-slate-500">Section cá nhân</p>
                </Link>

                <button
                  type="button"
                  onClick={() => selectTab("files")}
                  className="rounded-xl border border-slate-200/90 bg-white p-4 text-left shadow-2xs transition hover:border-emerald-300"
                >
                  <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                    <FolderOpen className="size-4" />
                  </span>
                  <p className="mt-3 text-xl font-extrabold text-slate-950">{files.length}</p>
                  <p className="text-xs font-medium text-slate-500">Tệp · {formatFileSize(totalUploadedBytes)}</p>
                </button>
              </div>

              {/* Form cập nhật thông tin hiển thị */}
              <form
                onSubmit={(event) => void handleProfileSubmit(event)}
                className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6"
              >
                <div className="mb-4 border-b border-slate-100 pb-3">
                  <h2 className="text-base font-bold text-slate-900">Thông tin hồ sơ</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Tên hiển thị sẽ xuất hiện trên lời chào và các bài hát/kinh bạn đóng góp.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="saintName" className="block text-xs font-bold text-slate-700">
                      Tên Thánh (tùy chọn)
                    </label>
                    <div className="relative mt-1.5">
                      <Cross className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                      <input
                        id="saintName"
                        value={saintName}
                        onChange={(event) => setSaintName(event.target.value)}
                        maxLength={60}
                        placeholder="Ví dụ: Giuse, Maria, Phêrô..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="displayName" className="block text-xs font-bold text-slate-700">
                      Họ và tên (Tên hiển thị) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative mt-1.5">
                      <User className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                      <input
                        id="displayName"
                        value={displayName}
                        onChange={(event) => setDisplayName(event.target.value)}
                        maxLength={80}
                        required
                        placeholder="Ví dụ: Nguyễn Văn An"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-sm font-medium outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="dateOfBirth" className="block text-xs font-bold text-slate-700">
                      Ngày sinh
                    </label>
                    <div className="relative mt-1.5">
                      <CalendarDays className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                      <input
                        id="dateOfBirth"
                        type="date"
                        value={dateOfBirth}
                        onChange={(event) => setDateOfBirth(event.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="phone" className="block text-xs font-bold text-slate-700">
                      Số điện thoại liên hệ
                    </label>
                    <div className="relative mt-1.5">
                      <Phone className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                      <input
                        id="phone"
                        type="tel"
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        maxLength={24}
                        placeholder="Ví dụ: 0912 345 678"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="parishName" className="block text-xs font-bold text-slate-700">
                      Giáo xứ / Cộng đoàn
                    </label>
                    <div className="relative mt-1.5">
                      <Building2 className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                      <input
                        id="parishName"
                        value={parishName}
                        onChange={(event) => setParishName(event.target.value)}
                        maxLength={120}
                        placeholder="Ví dụ: Giáo xứ Long Thọ"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="dioceseName" className="block text-xs font-bold text-slate-700">
                      Giáo phận
                    </label>
                    <div className="relative mt-1.5">
                      <MapPin className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                      <input
                        id="dioceseName"
                        value={dioceseName}
                        onChange={(event) => setDioceseName(event.target.value)}
                        maxLength={120}
                        placeholder="Ví dụ: Giáo phận Xuân Lộc"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="ministryRole" className="block text-xs font-bold text-slate-700">
                      Ban ngành / Vai trò phục vụ
                    </label>
                    <input
                      id="ministryRole"
                      value={ministryRole}
                      onChange={(event) => setMinistryRole(event.target.value)}
                      maxLength={80}
                      placeholder="Ví dụ: Ban Truyền thông / Ca đoàn / Kỹ thuật chiếu"
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                    />
                  </div>

                  <div>
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <Monitor className="size-3.5 text-slate-400" /> Tỉ lệ màn chiếu mặc định
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100/80 p-1">
                      {(
                        [
                          { value: "16:9", label: "16:9 (Màn hình rộng)" },
                          { value: "4:3", label: "4:3 (Máy chiếu cổ điển)" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setDefaultAspectRatio(opt.value)}
                          className={cn(
                            "rounded-md py-1.5 text-xs font-bold transition",
                            defaultAspectRatio === opt.value
                              ? "bg-white text-violet-700 shadow-2xs"
                              : "text-slate-600 hover:text-slate-900",
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="bio" className="block text-xs font-bold text-slate-700">
                      Giới thiệu ngắn / Ghi chú (tùy chọn)
                    </label>
                    <textarea
                      id="bio"
                      rows={3}
                      value={bio}
                      onChange={(event) => setBio(event.target.value)}
                      maxLength={400}
                      placeholder="Ghi chú về lịch phục vụ, ca đoàn hoặc thông tin bổ sung..."
                      className="mt-1.5 w-full resize-y rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                    />
                  </div>
                </div>

                {profileFeedback && (
                  <p
                    role="status"
                    className={cn(
                      "mt-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold",
                      profileFeedback.type === "error"
                        ? "border-rose-200 bg-rose-50 text-rose-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800",
                    )}
                  >
                    {profileFeedback.type === "error" ? (
                      <AlertCircle className="size-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="size-4 shrink-0" />
                    )}
                    {profileFeedback.message}
                  </p>
                )}

                <div className="mt-5 flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingProfile}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-violet-700 disabled:opacity-60"
                  >
                    {isSavingProfile ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                    {isSavingProfile ? "Đang lưu..." : "Lưu thông tin"}
                  </button>
                </div>
              </form>

              {/* Form đổi địa chỉ email */}
              <form
                onSubmit={(event) => void handleEmailSubmit(event)}
                className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6"
              >
                <div className="mb-4 border-b border-slate-100 pb-3">
                  <h2 className="text-base font-bold text-slate-900">Địa chỉ email đăng nhập</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Email dùng để đăng nhập và nhận thông báo khôi phục mật khẩu.
                  </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label htmlFor="accountEmail" className="block text-xs font-bold text-slate-700">
                      Email tài khoản
                    </label>
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                      <input
                        id="accountEmail"
                        type="email"
                        required
                        value={nextEmail}
                        onChange={(event) => setNextEmail(event.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-9 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingEmail || nextEmail.trim().toLowerCase() === profile.email.toLowerCase()}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSavingEmail ? <Loader2 className="size-3.5 animate-spin" /> : <Mail className="size-3.5" />}
                    {isSavingEmail ? "Đang gửi..." : "Cập nhật email"}
                  </button>
                </div>

                {emailFeedback && (
                  <p
                    role="status"
                    className={cn(
                      "mt-3.5 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold",
                      emailFeedback.type === "error"
                        ? "border-rose-200 bg-rose-50 text-rose-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800",
                    )}
                  >
                    {emailFeedback.type === "error" ? (
                      <AlertCircle className="size-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="size-4 shrink-0" />
                    )}
                    {emailFeedback.message}
                  </p>
                )}
              </form>

              {/* Thông tin hệ thống tài khoản */}
              <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
                <h2 className="mb-3 text-sm font-bold text-slate-900">Chi tiết tài khoản</h2>
                <dl className="grid gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                    <dt className="flex items-center gap-1.5 text-slate-400">
                      <CalendarDays className="size-3.5" /> Ngày tạo tài khoản
                    </dt>
                    <dd className="mt-1 font-bold text-slate-800">{profile.createdAtLabel}</dd>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                    <dt className="flex items-center gap-1.5 text-slate-400">
                      <Clock className="size-3.5" /> Đăng nhập gần nhất
                    </dt>
                    <dd className="mt-1 font-bold text-slate-800">{profile.lastSignInLabel}</dd>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
                    <dt className="flex items-center gap-1.5 text-slate-400">
                      <KeyRound className="size-3.5" /> Phương thức đăng nhập
                    </dt>
                    <dd className="mt-1 font-bold text-slate-800">{profile.providerLabel}</dd>
                  </div>
                </dl>
              </div>
            </>
          )}

          {activeTab === "security" && (
            <>
              {/* Đổi mật khẩu */}
              <form
                onSubmit={(event) => void handlePasswordSubmit(event)}
                className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6"
              >
                <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Đổi mật khẩu</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Nên dùng mật khẩu từ 8 ký tự trở lên, kết hợp chữ hoa, chữ thường và số.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPasswords((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100"
                  >
                    {showPasswords ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    {showPasswords ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  </button>
                </div>

                <div className="space-y-4">
                  <div>
                    <label htmlFor="currentPassword" className="block text-xs font-bold text-slate-700">
                      Mật khẩu hiện tại
                    </label>
                    <input
                      id="currentPassword"
                      type={showPasswords ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="newPassword" className="block text-xs font-bold text-slate-700">
                        Mật khẩu mới
                      </label>
                      <input
                        id="newPassword"
                        type={showPasswords ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        maxLength={72}
                        value={newPassword}
                        onChange={(event) => setNewPassword(event.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                      />
                      {newPassword && (
                        <div className="mt-2">
                          <div className="grid grid-cols-4 gap-1">
                            {[1, 2, 3, 4].map((step) => (
                              <span
                                key={step}
                                className={cn(
                                  "h-1.5 rounded-full transition-colors",
                                  passwordStrength.score >= step ? passwordStrength.barColor : "bg-slate-200",
                                )}
                              />
                            ))}
                          </div>
                          <p className="mt-1 text-[11px] font-semibold text-slate-500">
                            Độ mạnh: <span className="text-slate-800">{passwordStrength.label}</span>
                          </p>
                        </div>
                      )}
                    </div>

                    <div>
                      <label htmlFor="confirmPassword" className="block text-xs font-bold text-slate-700">
                        Xác nhận mật khẩu mới
                      </label>
                      <input
                        id="confirmPassword"
                        type={showPasswords ? "text" : "password"}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        maxLength={72}
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
                      />
                    </div>
                  </div>
                </div>

                {passwordFeedback && (
                  <p
                    role="status"
                    className={cn(
                      "mt-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold",
                      passwordFeedback.type === "error"
                        ? "border-rose-200 bg-rose-50 text-rose-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800",
                    )}
                  >
                    {passwordFeedback.type === "error" ? (
                      <AlertCircle className="size-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="size-4 shrink-0" />
                    )}
                    {passwordFeedback.message}
                  </p>
                )}

                <div className="mt-5 flex justify-end">
                  <button
                    type="submit"
                    disabled={isChangingPassword}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-violet-700 disabled:opacity-60"
                  >
                    {isChangingPassword ? <Loader2 className="size-3.5 animate-spin" /> : <KeyRound className="size-3.5" />}
                    {isChangingPassword ? "Đang cập nhật..." : "Đổi mật khẩu"}
                  </button>
                </div>
              </form>

              {/* Quản lý phiên đăng nhập */}
              <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6">
                <div className="mb-4 border-b border-slate-100 pb-3">
                  <h2 className="text-base font-bold text-slate-900">Phiên đăng nhập & Thiết bị</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Nếu bạn vừa dùng máy tính chung ở nhà thờ hoặc nghi ngờ bị lộ mật khẩu, hãy đăng xuất từ xa ngay.
                  </p>
                </div>

                {sessionFeedback && (
                  <p
                    role="status"
                    className={cn(
                      "mb-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold",
                      sessionFeedback.type === "error"
                        ? "border-rose-200 bg-rose-50 text-rose-800"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800",
                    )}
                  >
                    {sessionFeedback.type === "error" ? (
                      <AlertCircle className="size-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="size-4 shrink-0" />
                    )}
                    {sessionFeedback.message}
                  </p>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <div>
                      <p className="text-sm font-bold text-slate-900">Đăng xuất thiết bị khác</p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        Giữ nguyên phiên làm việc trên trình duyệt này và đăng xuất mọi thiết bị khác.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isSigningOutOthers}
                      onClick={() => void handleSignOutOthers()}
                      className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:opacity-50"
                    >
                      {isSigningOutOthers ? <Loader2 className="size-3.5 animate-spin" /> : <LogOut className="size-3.5" />}
                      Đăng xuất các thiết bị khác
                    </button>
                  </div>

                  <div className="flex flex-col justify-between gap-3 rounded-xl border border-rose-200/80 bg-rose-50/40 p-4">
                    <div>
                      <p className="text-sm font-bold text-rose-900">Đăng xuất tất cả thiết bị</p>
                      <p className="mt-1 text-xs leading-5 text-rose-800/80">
                        Kết thúc ngay mọi phiên đăng nhập kể cả thiết bị hiện tại và quay về màn hình đăng nhập.
                      </p>
                    </div>
                    <form action={signOutAllDevices}>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
                      >
                        <LogOut className="size-3.5" /> Đăng xuất toàn bộ
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === "files" && (
            <AccountFileManager
              files={files}
              storageConfigured={storageConfigured}
              onFilesChange={setFiles}
            />
          )}
        </section>
      </div>
    </div>
  );
}
