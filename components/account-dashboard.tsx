"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Building2,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Crop,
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
  Maximize2,
  Monitor,
  Music2,
  Palette,
  Phone,
  Presentation,
  RotateCcw,
  Save,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import {
  changeAccountPassword,
  signOutAllDevices,
  signOutOtherDevices,
  updateAccountEmail,
  updateAccountPresentationSettings,
  updateAccountProfile,
} from "@/app/account/actions";
import { AccountFileManager, formatFileSize } from "@/components/account-file-manager";
import { AvatarCropModal } from "@/components/avatar-crop-modal";
import type { AccountProfileData, AccountQuotaSummary, AccountStats, ManagedUploadedFile } from "@/lib/account";
import { rollbackUploadedImages, validateLocalImageFile } from "@/lib/pending-images";
import type { SlideAspectRatio, SlidePadding } from "@/lib/pptmass-types";
import {
  SLIDE_PADDING_PRESETS,
  findSlidePaddingPreset,
  getSlideDimensions,
  normalizeSlidePadding,
} from "@/lib/slide-utils";
import {
  DEFAULT_FAVORITE_COLOR,
  FAVORITE_COLOR_PRESETS,
  applyFavoriteColorToDocument,
  getFavoriteColorLabel,
  getFavoriteColorSwatchHex,
  normalizeFavoriteColor,
} from "@/lib/theme-colors";
import { cn } from "@/lib/utils";

type AccountTab = "profile" | "presentation" | "security" | "files";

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
  initialQuota = null,
  initialFiles,
  storageConfigured,
  profileTableMissing = false,
  initialTab = "profile",
}: {
  initialProfile: AccountProfileData;
  initialStats: AccountStats;
  initialQuota?: AccountQuotaSummary | null;
  initialFiles: ManagedUploadedFile[];
  storageConfigured: boolean;
  profileTableMissing?: boolean;
  initialTab?: AccountTab;
}) {
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement>(null);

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
  const [favoriteColor, setFavoriteColor] = useState<string>(
    normalizeFavoriteColor(initialProfile.favoriteColor),
  );
  const [existingAvatarUrl, setExistingAvatarUrl] = useState<string>(initialProfile.avatarUrl);
  const [removeExistingAvatar, setRemoveExistingAvatar] = useState(false);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [pendingAvatarSourceFile, setPendingAvatarSourceFile] = useState<File | null>(null);
  const [cropSourceFile, setCropSourceFile] = useState<File | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [bio, setBio] = useState(initialProfile.bio);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [savingProfileStage, setSavingProfileStage] = useState<"uploading-avatar" | "saving" | null>(null);
  const [profileFeedback, setProfileFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [pendingAvatarPreviewUrl, setPendingAvatarPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!pendingAvatarFile) {
      queueMicrotask(() => {
        if (active) setPendingAvatarPreviewUrl(null);
      });
      return () => {
        active = false;
      };
    }

    const nextUrl = URL.createObjectURL(pendingAvatarFile);
    queueMicrotask(() => {
      if (active) setPendingAvatarPreviewUrl(nextUrl);
    });
    return () => {
      active = false;
      URL.revokeObjectURL(nextUrl);
    };
  }, [pendingAvatarFile]);

  const displayedAvatarUrl =
    pendingAvatarPreviewUrl ?? (!removeExistingAvatar && existingAvatarUrl ? existingAvatarUrl : "");
  const isCustomFavoriteColor = !FAVORITE_COLOR_PRESETS.some((preset) => preset.id === favoriteColor);
  const currentSwatchHex = getFavoriteColorSwatchHex(favoriteColor);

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

  // Cài đặt trình chiếu (Tỉ lệ màn hình & vùng đệm khung chiếu đồng bộ toàn tài khoản)
  const [presentationAspectRatio, setPresentationAspectRatio] = useState<SlideAspectRatio>(
    initialProfile.defaultAspectRatio,
  );
  const [presentationPadding, setPresentationPadding] = useState<SlidePadding>(() =>
    normalizeSlidePadding(initialProfile.defaultSlidePadding),
  );
  const [isSavingPresentation, setIsSavingPresentation] = useState(false);
  const [showPresentationConfirmModal, setShowPresentationConfirmModal] = useState(false);
  const [presentationFeedback, setPresentationFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const activePaddingPreset = findSlidePaddingPreset(presentationPadding) ?? SLIDE_PADDING_PRESETS[1];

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

  function handleSelectAvatarFile(file: File) {
    if (isSavingProfile) return;
    const validationError = validateLocalImageFile(file);
    if (validationError) {
      setAvatarError(validationError);
      return;
    }
    setAvatarError(null);
    setProfileFeedback(null);
    setCropSourceFile(file);
    if (avatarInputRef.current) {
      avatarInputRef.current.value = "";
    }
  }

  function handleConfirmAvatarCrop(croppedFile: File) {
    setPendingAvatarFile(croppedFile);
    if (cropSourceFile) {
      setPendingAvatarSourceFile(cropSourceFile);
    }
    setRemoveExistingAvatar(false);
    setCropSourceFile(null);
    setAvatarError(null);
    setProfileFeedback(null);
  }

  function handleSelectFavoriteColor(nextColor: string) {
    const normalized = normalizeFavoriteColor(nextColor);
    setFavoriteColor(normalized);
    applyFavoriteColorToDocument(normalized, true, profile.id);
    setProfileFeedback(null);
  }

  async function handleProfileSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSavingProfile) return;
    setIsSavingProfile(true);
    setProfileFeedback(null);
    setAvatarError(null);

    let uploadedAvatarUrl: string | undefined;
    let uploadedObjectPath: string | undefined;

    try {
      if (pendingAvatarFile) {
        setSavingProfileStage("uploading-avatar");
        const formData = new FormData();
        formData.append("file", pendingAvatarFile);
        formData.append("scope", "avatar");

        const uploadRes = await fetch("/api/upload-image", {
          method: "POST",
          body: formData,
        });
        const uploadPayload = (await uploadRes.json().catch(() => null)) as {
          url?: string;
          objectPath?: string;
          error?: string;
        } | null;

        if (!uploadRes.ok || !uploadPayload?.url) {
          const msg = uploadPayload?.error || "Không thể tải ảnh đại diện lên. Vui lòng thử lại.";
          setAvatarError(msg);
          setProfileFeedback({ type: "error", message: msg });
          return;
        }

        uploadedAvatarUrl = uploadPayload.url;
        uploadedObjectPath = uploadPayload.objectPath;
      }

      setSavingProfileStage("saving");
      const finalAvatarUrl =
        uploadedAvatarUrl !== undefined
          ? uploadedAvatarUrl
          : removeExistingAvatar
            ? ""
            : existingAvatarUrl;

      const result = await updateAccountProfile({
        displayName,
        saintName,
        dateOfBirth,
        phone,
        parishName,
        dioceseName,
        ministryRole,
        avatarUrl: finalAvatarUrl,
        favoriteColor,
        bio,
      });

      if (result.status === "success") {
        setExistingAvatarUrl(finalAvatarUrl);
        setRemoveExistingAvatar(false);
        setPendingAvatarFile(null);
        setPendingAvatarSourceFile(null);
        setProfile((prev) => ({
          ...prev,
          name: displayName.trim(),
          saintName: saintName.trim(),
          dateOfBirth: dateOfBirth.trim(),
          phone: phone.trim(),
          parishName: parishName.trim(),
          dioceseName: dioceseName.trim(),
          ministryRole: ministryRole.trim(),
          avatarUrl: finalAvatarUrl,
          favoriteColor,
          bio: bio.trim(),
        }));
        applyFavoriteColorToDocument(favoriteColor, true, profile.id);
        setProfileFeedback({ type: "success", message: result.message });
        router.refresh();
      } else {
        if (uploadedObjectPath && !existingAvatarUrl) {
          await rollbackUploadedImages([uploadedObjectPath]);
        }
        setProfileFeedback({ type: "error", message: result.message });
      }
    } catch (error) {
      if (uploadedObjectPath && !existingAvatarUrl) {
        await rollbackUploadedImages([uploadedObjectPath]);
      }
      setProfileFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Không thể lưu hồ sơ cá nhân. Vui lòng thử lại.",
      });
    } finally {
      setIsSavingProfile(false);
      setSavingProfileStage(null);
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

  function handlePresentationSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSavingPresentation) return;
    setPresentationFeedback(null);
    setShowPresentationConfirmModal(true);
  }

  async function handleConfirmSavePresentation() {
    if (isSavingPresentation) return;
    setIsSavingPresentation(true);
    setPresentationFeedback(null);
    try {
      const result = await updateAccountPresentationSettings({
        aspectRatio: presentationAspectRatio,
        slidePadding: presentationPadding,
      });
      if (result.status === "success") {
        setProfile((prev) => ({
          ...prev,
          defaultAspectRatio: presentationAspectRatio,
          defaultSlidePadding: normalizeSlidePadding(presentationPadding),
        }));
        setShowPresentationConfirmModal(false);
        setPresentationFeedback({ type: "success", message: result.message });
        router.refresh();
      } else {
        setShowPresentationConfirmModal(false);
        setPresentationFeedback({ type: "error", message: result.message });
      }
    } finally {
      setIsSavingPresentation(false);
    }
  }

  const navTabs = [
    { id: "profile" as const, label: "Hồ sơ cá nhân", desc: "Tên hiển thị, giáo xứ, email", icon: User },
    {
      id: "presentation" as const,
      label: "Cài đặt trình chiếu",
      desc: `${presentationAspectRatio} · ${activePaddingPreset.label}`,
      icon: Monitor,
    },
    { id: "security" as const, label: "Bảo mật & Thiết bị", desc: "Đổi mật khẩu, đăng xuất từ xa", icon: Shield },
    {
      id: "files" as const,
      label: "Tệp đã tải lên",
      desc: `${files.length} tệp · ${formatFileSize(totalUploadedBytes)}`,
      icon: HardDrive,
      badge: files.length,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Đầu trang */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-violet-700"
          >
            <ArrowLeft className="size-3.5" /> Quay lại trang chủ
          </Link>
          <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-extrabold tracking-tight text-slate-900">
            <span className="flex size-9 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
              <User className="size-5" />
            </span>
            Quản lý tài khoản
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Cập nhật thông tin cá nhân, bảo mật tài khoản và quản lý hình ảnh, bản nhạc PDF đã tải lên.
          </p>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[265px_minmax(0,1fr)]">
        {/* Cột trái: Thẻ tài khoản + menu chuyển mục */}
        <aside className="space-y-4 lg:sticky lg:top-20">
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <div className="flex items-center gap-3">
              <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-violet-600 text-lg font-extrabold text-white shadow-sm shadow-violet-200">
                {displayedAvatarUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={displayedAvatarUrl}
                    alt={profile.name}
                    className="size-full object-cover"
                  />
                ) : (
                  initial
                )}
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
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200/90 bg-white p-2 shadow-2xs sm:grid-cols-4 lg:grid-cols-1"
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
        <section className="min-w-0 space-y-5">
          {activeTab === "profile" && (
            <>
              {profileTableMissing && (
                <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-bold text-amber-900">Chưa thể đồng bộ hồ sơ</p>
                    <p className="mt-0.5 text-amber-800">
                      Chưa thể lưu hồ sơ. Vui lòng thử lại sau.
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
                  <p className="text-xs font-medium text-slate-500">Bài trình chiếu</p>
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
                  <p className="text-xs font-medium text-slate-500">Slide nhỏ đã lưu</p>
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
                    Ảnh đại diện, tên hiển thị và màu yêu thích cá nhân của bạn trên toàn hệ thống.
                  </p>
                </div>

                {/* Khu vực tải & quản lý Ảnh đại diện (lưu trên Cloudflare R2) */}
                <div className="mb-5 flex flex-col gap-4 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 sm:flex-row sm:items-center">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                    disabled={isSavingProfile}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) handleSelectAvatarFile(file);
                    }}
                    className="hidden"
                  />

                  <button
                    type="button"
                    disabled={isSavingProfile}
                    onClick={() => avatarInputRef.current?.click()}
                    title="Bấm để chọn ảnh đại diện mới"
                    className="group relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-white bg-violet-600 text-2xl font-extrabold text-white shadow-md shadow-violet-200/80 transition hover:ring-2 hover:ring-violet-400"
                  >
                    {displayedAvatarUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={displayedAvatarUrl}
                        alt={displayName || profile.name}
                        className="size-full object-cover"
                      />
                    ) : (
                      initial
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-slate-950/45 text-white opacity-0 transition group-hover:opacity-100">
                      <Camera className="size-5" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-bold text-slate-800">Ảnh đại diện tài khoản</p>
                      {pendingAvatarFile ? (
                        <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Ảnh mới chờ lưu
                        </span>
                      ) : removeExistingAvatar ? (
                        <span className="rounded-md bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          Sẽ gỡ khi lưu
                        </span>
                      ) : existingAvatarUrl ? (
                        <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          Đã đồng bộ
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[11px] leading-4 text-slate-500">
                      Ảnh JPG, PNG... tối đa 15MB. Ảnh được lưu khi bạn bấm <strong>Lưu thông tin</strong>.
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSavingProfile}
                        onClick={() => avatarInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:opacity-50"
                      >
                        <Upload className="size-3.5 text-violet-600" />
                        {displayedAvatarUrl ? "Đổi ảnh đại diện" : "Tải ảnh đại diện"}
                      </button>

                      {pendingAvatarFile && pendingAvatarSourceFile && (
                        <button
                          type="button"
                          disabled={isSavingProfile}
                          onClick={() => setCropSourceFile(pendingAvatarSourceFile)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
                        >
                          <Crop className="size-3.5" /> Cắt lại
                        </button>
                      )}

                      {pendingAvatarFile && (
                        <button
                          type="button"
                          disabled={isSavingProfile}
                          onClick={() => {
                            setPendingAvatarFile(null);
                            setPendingAvatarSourceFile(null);
                            setAvatarError(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
                        >
                          <RotateCcw className="size-3.5" /> Hủy ảnh vừa chọn
                        </button>
                      )}

                      {!pendingAvatarFile && existingAvatarUrl && !removeExistingAvatar && (
                        <button
                          type="button"
                          disabled={isSavingProfile}
                          onClick={() => {
                            setRemoveExistingAvatar(true);
                            setAvatarError(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                        >
                          <Trash2 className="size-3.5" /> Gỡ ảnh
                        </button>
                      )}

                      {!pendingAvatarFile && existingAvatarUrl && removeExistingAvatar && (
                        <button
                          type="button"
                          disabled={isSavingProfile}
                          onClick={() => setRemoveExistingAvatar(false)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 transition hover:bg-amber-100"
                        >
                          <RotateCcw className="size-3.5" /> Giữ lại ảnh cũ
                        </button>
                      )}
                    </div>

                    {avatarError && (
                      <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                        <AlertCircle className="size-3.5 shrink-0" /> {avatarError}
                      </p>
                    )}
                  </div>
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
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                        <Palette className="size-3.5 text-violet-600" /> Màu yêu thích
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-violet-700">
                          {getFavoriteColorLabel(favoriteColor)}
                        </span>
                        {favoriteColor !== DEFAULT_FAVORITE_COLOR && (
                          <button
                            type="button"
                            onClick={() => handleSelectFavoriteColor(DEFAULT_FAVORITE_COLOR)}
                            title="Đặt lại màu Tím mặc định"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 transition hover:border-violet-300 hover:text-violet-700"
                          >
                            <RotateCcw className="size-2.5" /> Mặc định
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
                      {FAVORITE_COLOR_PRESETS.map((preset) => {
                        const active = favoriteColor === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleSelectFavoriteColor(preset.id)}
                            title={preset.label}
                            aria-label={`Chọn màu ${preset.label}`}
                            aria-pressed={active}
                            style={{ backgroundColor: preset.swatchHex }}
                            className={cn(
                              "relative flex size-[22px] shrink-0 items-center justify-center rounded-full border border-black/10 transition hover:scale-110",
                              active && "ring-2 ring-slate-900 ring-offset-2",
                            )}
                          >
                            {active && <Check className="size-3 stroke-[3] text-white" />}
                          </button>
                        );
                      })}

                      {/* Nút tự chọn màu bất kỳ (#HEX) */}
                      <label
                        title="Tự chọn màu yêu thích bất kỳ"
                        style={{
                          background: isCustomFavoriteColor
                            ? currentSwatchHex
                            : "conic-gradient(from 90deg, #ef4444, #f59e0b, #10b981, #3b82f6, #8b5cf6, #ec4899, #ef4444)",
                        }}
                        className={cn(
                          "relative flex size-[22px] shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-slate-300 shadow-2xs transition hover:scale-110",
                          isCustomFavoriteColor && "ring-2 ring-slate-900 ring-offset-2",
                        )}
                      >
                        <input
                          type="color"
                          value={currentSwatchHex}
                          onChange={(event) => handleSelectFavoriteColor(event.target.value)}
                          aria-label="Tự chọn mã màu yêu thích"
                          className="absolute inset-0 size-full cursor-pointer opacity-0"
                        />
                        {isCustomFavoriteColor && <Check className="size-3 stroke-[3] text-white" />}
                      </label>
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
                    {savingProfileStage === "uploading-avatar"
                      ? "Đang tải ảnh đại diện..."
                      : isSavingProfile
                        ? "Đang lưu..."
                        : "Lưu thông tin"}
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

          {activeTab === "presentation" && (
            <form
              onSubmit={handlePresentationSubmit}
              className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6"
            >
              <div className="mb-5 border-b border-slate-100 pb-3.5">
                <h2 className="text-base font-bold text-slate-900">Cài đặt trình chiếu</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Chọn tỉ lệ màn hình và lề màn hình mặc định, áp dụng đồng bộ cho mọi bài trình chiếu và slide nhỏ đã lưu.
                </p>
              </div>

              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                <div className="space-y-5">
                  {/* 1. Tỉ lệ màn hình */}
                  <div>
                    <span className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <Monitor className="size-4 text-violet-600" /> Tỉ lệ màn hình chiếu
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      {(
                        [
                          { ratio: "16:9" as const, label: "16:9", sub: "Màn hình rộng (TV, máy chiếu mới)" },
                          { ratio: "4:3" as const, label: "4:3", sub: "Màn hình cổ điển (máy chiếu vuông)" },
                        ]
                      ).map((item) => {
                        const active = presentationAspectRatio === item.ratio;
                        return (
                          <button
                            key={item.ratio}
                            type="button"
                            onClick={() => {
                              setPresentationAspectRatio(item.ratio);
                              setPresentationFeedback(null);
                            }}
                            className={cn(
                              "flex flex-col items-start rounded-xl border p-3.5 text-left transition",
                              active
                                ? "border-violet-600 bg-violet-50/80 text-violet-900 ring-1 ring-violet-500/30"
                                : "border-slate-200 bg-slate-50/50 text-slate-700 hover:border-violet-300 hover:bg-violet-50/40",
                            )}
                          >
                            <span className={cn("text-sm font-extrabold", active ? "text-violet-700" : "text-slate-900")}>
                              {item.label}
                            </span>
                            <span className="mt-0.5 text-[11px] leading-4 text-slate-500">{item.sub}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Lề màn hình */}
                  <div className="border-t border-slate-100 pt-4">
                    <span className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <Maximize2 className="size-4 text-violet-600" /> Lề màn hình
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      {SLIDE_PADDING_PRESETS.map((preset) => {
                        const active = activePaddingPreset.id === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setPresentationPadding({ ...preset.padding });
                              setPresentationFeedback(null);
                            }}
                            className={cn(
                              "flex flex-col items-start rounded-xl border p-3.5 text-left transition",
                              active
                                ? "border-violet-600 bg-violet-50/80 text-violet-900 ring-1 ring-violet-500/30"
                                : "border-slate-200 bg-slate-50/50 text-slate-700 hover:border-violet-300 hover:bg-violet-50/40",
                            )}
                          >
                            <span className={cn("text-xs font-extrabold", active ? "text-violet-700" : "text-slate-900")}>
                              {preset.label}
                            </span>
                            <span className="mt-0.5 text-[11px] leading-4 text-slate-500">{preset.description}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Khung xem trước trực quan tỉ lệ & vùng đệm */}
                <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4">
                  <span className="mb-3 text-[11px] font-bold text-slate-500">
                    Xem trước khung chiếu ({presentationAspectRatio} · {activePaddingPreset.label})
                  </span>
                  {(() => {
                    const dims = getSlideDimensions(presentationAspectRatio);
                    const topPct = (presentationPadding.top / dims.heightPx) * 100;
                    const bottomPct = (presentationPadding.bottom / dims.heightPx) * 100;
                    const leftPct = (presentationPadding.left / dims.widthPx) * 100;
                    const rightPct = (presentationPadding.right / dims.widthPx) * 100;
                    return (
                      <div
                        className={cn(
                          "relative w-full overflow-hidden rounded-xl border border-slate-300 bg-white shadow-md transition-all duration-200",
                          presentationAspectRatio === "4:3" ? "max-w-[230px] aspect-[4/3]" : "max-w-[280px] aspect-video",
                        )}
                      >
                        <div
                          style={{
                            top: `${topPct}%`,
                            bottom: `${bottomPct}%`,
                            left: `${leftPct}%`,
                            right: `${rightPct}%`,
                          }}
                          className="absolute flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-violet-500/80 bg-violet-50/35 px-2 text-center transition-all duration-200"
                        >
                          <span className="text-[10px] font-extrabold tracking-wide text-red-600 uppercase">
                            GIAO ƯỚC
                          </span>
                          <span className="mt-1 text-[11px] font-bold leading-snug text-slate-900">
                            1. Lời Người nung chảy vàng khối, Lời Người phá đổ tội lỗi...
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                  <p className="mt-3 text-center text-[11px] leading-4 text-slate-400">
                    Khung nét đứt thể hiện vùng chữ an toàn sẽ xuất hiện khi soạn và trình chiếu.
                  </p>
                </div>
              </div>

              {presentationFeedback && (
                <p
                  role="status"
                  className={cn(
                    "mt-5 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold",
                    presentationFeedback.type === "error"
                      ? "border-rose-200 bg-rose-50 text-rose-800"
                      : "border-emerald-200 bg-emerald-50 text-emerald-800",
                  )}
                >
                  {presentationFeedback.type === "error" ? (
                    <AlertCircle className="size-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="size-4 shrink-0" />
                  )}
                  {presentationFeedback.message}
                </p>
              )}

              <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={isSavingPresentation}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-violet-700 disabled:opacity-60"
                >
                  {isSavingPresentation ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                  {isSavingPresentation ? "Đang lưu..." : "Lưu cài đặt trình chiếu"}
                </button>
              </div>
            </form>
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

              {/* Quản lý thiết bị đăng nhập */}
              <div className="rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6">
                <div className="mb-4 border-b border-slate-100 pb-3">
                  <h2 className="text-base font-bold text-slate-900">Thiết bị đăng nhập</h2>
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
                        Giữ nguyên đăng nhập trên thiết bị này và đăng xuất khỏi tất cả các máy khác.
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
                        Đăng xuất khỏi mọi thiết bị (kể cả máy đang dùng) và quay về màn hình đăng nhập.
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
              quota={initialQuota}
              storageConfigured={storageConfigured}
              onFilesChange={(nextFiles) => {
                const hadAvatarInFiles = Boolean(
                  existingAvatarUrl && files.some((item) => item.publicUrl === existingAvatarUrl),
                );
                const stillHasAvatar = Boolean(
                  existingAvatarUrl && nextFiles.some((item) => item.publicUrl === existingAvatarUrl),
                );
                setFiles(nextFiles);
                if (hadAvatarInFiles && !stillHasAvatar) {
                  setExistingAvatarUrl("");
                  setProfile((prev) => ({ ...prev, avatarUrl: "" }));
                  router.refresh();
                }
              }}
            />
          )}
        </section>
      </div>
      {/* Modal xác nhận thay đổi cài đặt trình chiếu */}
      {showPresentationConfirmModal && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận thay đổi cài đặt trình chiếu"
          onClick={() => {
            if (!isSavingPresentation) setShowPresentationConfirmModal(false);
          }}
        >
          <div
            className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Xác nhận thay đổi cài đặt trình chiếu</h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Cài đặt mới: <strong className="text-violet-700">{presentationAspectRatio}</strong> ·{" "}
                    <strong className="text-violet-700">{activePaddingPreset.label}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingPresentation}
                onClick={() => setShowPresentationConfirmModal(false)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              <div className="rounded-xl border border-amber-200/90 bg-amber-50/80 p-3.5 leading-5 text-amber-950">
                Thay đổi tỉ lệ hoặc lề màn hình sẽ làm thay đổi khung hiển thị chữ. Các <strong>bài trình chiếu</strong>{" "}
                và <strong>slide nhỏ đã lưu</strong> trước đây sẽ tự động căn chỉnh lại cho vừa khung mới.
              </div>
              <p className="text-slate-600">Bạn có muốn lưu và áp dụng cài đặt trình chiếu này không?</p>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSavingPresentation}
                  onClick={() => setShowPresentationConfirmModal(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isSavingPresentation}
                  onClick={() => void handleConfirmSavePresentation()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-60"
                >
                  {isSavingPresentation ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                  {isSavingPresentation ? "Đang lưu..." : "Xác nhận lưu"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {cropSourceFile && (
        <AvatarCropModal
          file={cropSourceFile}
          onCancel={() => setCropSourceFile(null)}
          onConfirm={handleConfirmAvatarCrop}
        />
      )}
    </div>
  );
}
