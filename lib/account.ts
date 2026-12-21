import { cookies } from "next/headers";

import type { UserRole } from "@/lib/auth";
import {
  extractR2ObjectPathFromUrl,
  isR2StorageConfigured,
  listR2FilesRecursive,
} from "@/lib/r2-storage";
import { formatDateTimeVi } from "@/lib/format";
import { buildLibraryImageUrl, normalizeAvatarDisplayUrl } from "@/lib/library-images";
import type { MassSection, SlideAspectRatio, SlidePadding } from "@/lib/pptmass-types";
import { collectImageUrlsFromSections } from "@/lib/section-media";
import { DEFAULT_SLIDE_PADDING, normalizeAspectRatio, normalizeSlidePadding } from "@/lib/slide-utils";
import {
  getQuotaUsageLevel,
  getStorageQuotaSnapshot,
  type QuotaWarningLevel,
  type StorageProviderName,
} from "@/lib/storage-quota";
import { isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import {
  FAVORITE_COLOR_COOKIE_NAME,
  normalizeFavoriteColor,
  parseFavoriteColorCookie,
} from "@/lib/theme-colors";

export type UploadedFileCategory = "slide-image" | "section-image" | "song-pdf" | "avatar-image";

export type UploadedFileLink = {
  kind: "slide" | "section" | "song" | "avatar" | "library";
  id: string;
  title: string;
  href: string;
};

export type ManagedUploadedFile = {
  objectPath: string;
  publicUrl: string;
  fileName: string;
  extension: string;
  kind: "image" | "pdf";
  category: UploadedFileCategory;
  storageProvider: StorageProviderName;
  sizeBytes: number;
  originalSizeBytes: number;
  savedBytes: number;
  lastChanged: string;
  lastChangedLabel: string;
  linkedTo: UploadedFileLink[];
  isOrphaned: boolean;
};

export type AccountQuotaSummary = {
  userUsedBytes: number;
  userReservedBytes: number;
  userQuotaBytes: number;
  userCustomQuotaBytes: number | null;
  remainingBytes: number;
  usagePercent: number;
  level: QuotaWarningLevel;
  userOriginalBytes: number;
  userSavedBytes: number;
  warnSoftPct: number;
  warnMediumPct: number;
  warnCriticalPct: number;
  globalUsedBytes: number;
  globalQuotaBytes: number;
};

export type AccountProfileData = {
  id: string;
  email: string;
  name: string;
  saintName: string;
  dateOfBirth: string;
  phone: string;
  parishName: string;
  dioceseName: string;
  ministryRole: string;
  avatarUrl: string;
  bio: string;
  favoriteColor: string;
  defaultAspectRatio: SlideAspectRatio;
  defaultSlidePadding: SlidePadding;
  role: UserRole;
  isAdmin: boolean;
  emailConfirmed: boolean;
  createdAtLabel: string;
  lastSignInLabel: string;
  providerLabel: string;
};

type ProfileRow = {
  id: string;
  email: string;
  display_name: string;
  saint_name: string | null;
  date_of_birth: string | null;
  phone: string | null;
  parish_name: string | null;
  diocese_name: string | null;
  ministry_role: string | null;
  avatar_url: string | null;
  bio: string | null;
  role: UserRole;
  favorite_color?: string | null;
  default_aspect_ratio?: string | null;
  default_slide_padding?: Partial<SlidePadding> | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type AccountStats = {
  slidesCount: number;
  songsCount: number;
  sectionsCount: number;
  totalFilesCount: number;
  imageFilesCount: number;
  pdfFilesCount: number;
  orphanedFilesCount: number;
  totalBytes: number;
  imageBytes: number;
  pdfBytes: number;
  orphanedBytes: number;
  originalBytes: number;
  savedBytes: number;
  largestFileBytes: number;
};

export type AccountOverviewResult = {
  profile: AccountProfileData | null;
  stats: AccountStats;
  quota: AccountQuotaSummary | null;
  files: ManagedUploadedFile[];
  storageConfigured: boolean;
  profileTableMissing: boolean;
};

function readStringMeta(meta: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = meta[key];
    if (typeof val === "string" && val.trim().length > 0) return val.trim();
  }
  return "";
}

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  if (idx === -1 || idx === fileName.length - 1) return "FILE";
  return fileName.slice(idx + 1).toUpperCase().slice(0, 6);
}

function detectFileKind(fileName: string, contentType: string, objectPath: string): "image" | "pdf" {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf") || contentType.includes("pdf") || /\/songs\//.test(objectPath)) {
    return "pdf";
  }
  return "image";
}

function detectFileCategory(objectPath: string, userId: string): UploadedFileCategory {
  if (objectPath.startsWith(`users/${userId}/songs/`)) return "song-pdf";
  if (objectPath === `users/${userId}/avatar.jpg` || objectPath.startsWith(`users/${userId}/avatar.`)) {
    return "avatar-image";
  }
  if (objectPath.startsWith(`users/${userId}/sections/`)) return "section-image";
  return "slide-image";
}

/** Kiểm tra một objectPath có thuộc quyền sở hữu hợp lệ của `userId` (`users/{userId}/...`) hay không. */
export function isObjectPathOwnedByUser(objectPath: string, userId: string): boolean {
  const trimmed = objectPath.trim();
  if (!trimmed || trimmed.includes("..") || trimmed.startsWith("/")) return false;
  return trimmed.startsWith(`users/${userId}/`);
}

function collectSectionR2Paths(sections: MassSection[]): Set<string> {
  const paths = new Set<string>();
  for (const url of collectImageUrlsFromSections(sections)) {
    const objectPath = extractR2ObjectPathFromUrl(url);
    if (objectPath) paths.add(objectPath);
  }
  return paths;
}

/**
 * Tải toàn bộ thông tin tài khoản, thống kê dữ liệu và danh sách tất cả tệp tin
 * (hình ảnh slide, hình ảnh section, tờ nhạc PDF) mà người dùng đã tải lên,
 * đồng thời đối chiếu liên kết thực tế với các bản ghi trên Supabase để nhận diện tệp thừa.
 */
export async function getAccountOverview(): Promise<AccountOverviewResult> {
  const emptyStats: AccountStats = {
    slidesCount: 0,
    songsCount: 0,
    sectionsCount: 0,
    totalFilesCount: 0,
    imageFilesCount: 0,
    pdfFilesCount: 0,
    orphanedFilesCount: 0,
    totalBytes: 0,
    imageBytes: 0,
    pdfBytes: 0,
    orphanedBytes: 0,
    originalBytes: 0,
    savedBytes: 0,
    largestFileBytes: 0,
  };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      profile: null,
      stats: emptyStats,
      quota: null,
      files: [],
      storageConfigured: isR2StorageConfigured(),
      profileTableMissing: false,
    };
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const email = user.email ?? "";
  const fallbackName = readStringMeta(meta, ["display_name", "full_name", "name"]) || email.split("@")[0] || "Thành viên";
  const providerRaw =
    typeof user.app_metadata?.provider === "string" ? user.app_metadata.provider : "email";
  const providerLabel = providerRaw === "email" ? "Email & Mật khẩu" : providerRaw.toUpperCase();

  const storageConfigured = isR2StorageConfigured();

  // Tải song song: hồ sơ, bài trình chiếu/section/bài hát/kho ảnh, sổ cái `storage_objects`, snapshot quota và tệp R2
  const [profileRes, slidesRes, sectionsRes, songsRes, libraryImagesRes, ledgerRes, quotaSnapshot, allRawFiles, cookieStore] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("slides").select("id, title, sections").eq("created_by", user.id),
    supabase.from("saved_sections").select("id, title, section_data").eq("created_by", user.id),
    supabase.from("songs").select("id, title, pdf_url").eq("created_by", user.id),
    supabase.from("library_images").select("id, object_path, display_name, storage_provider").eq("owner_id", user.id),
    supabase
      .from("storage_objects")
      .select("storage_provider, object_path, file_category, mime_type, actual_size_bytes, original_size_bytes, updated_at, lifecycle_status")
      .eq("owner_id", user.id)
      .in("lifecycle_status", ["active", "pending_cleanup"]),
    getStorageQuotaSnapshot(supabase),
    storageConfigured ? listR2FilesRecursive(`users/${user.id}`, 4) : Promise.resolve([]),
    cookies(),
  ]);
  const cookieColor = parseFavoriteColorCookie(
    cookieStore.get(FAVORITE_COLOR_COOKIE_NAME)?.value,
    user.id,
  );

  const profileTableMissing = isMissingTableError(profileRes.error);
  const profileRow = (!profileRes.error && profileRes.data ? (profileRes.data as ProfileRow) : null);
  const role: UserRole =
    profileRow?.is_active === false
      ? "member"
      : profileRow?.role === "admin"
        ? "admin"
        : profileRow?.role === "moderator"
          ? "moderator"
          : "member";

  const slideRows = (slidesRes.data ?? []) as Array<{ id: string; title: string; sections: MassSection[] | null }>;
  const sectionRows = (sectionsRes.data ?? []) as Array<{ id: string; title: string; section_data: MassSection | null }>;
  const songRows = (songsRes.data ?? []) as Array<{ id: string; title: string; pdf_url: string | null }>;
  const libraryRows = (!libraryImagesRes.error && Array.isArray(libraryImagesRes.data)
    ? (libraryImagesRes.data as Array<{ id: string; object_path: string; display_name: string }>)
    : []);
  const libraryByPath = new Map(libraryRows.map((row) => [row.object_path, row]));

  // Xây bảng đối chiếu: objectPath -> danh sách slide / section / bài hát đang sử dụng tệp đó
  const usageMap = new Map<string, UploadedFileLink[]>();
  const registerUsage = (objectPath: string, link: UploadedFileLink) => {
    const existing = usageMap.get(objectPath) ?? [];
    if (!existing.some((item) => item.kind === link.kind && item.id === link.id)) {
      existing.push(link);
      usageMap.set(objectPath, existing);
    }
  };

  for (const row of slideRows) {
    const sections = Array.isArray(row.sections) ? row.sections : [];
    for (const objectPath of collectSectionR2Paths(sections)) {
      registerUsage(objectPath, {
        kind: "slide",
        id: row.id,
        title: row.title || "Bài trình chiếu",
        href: `/editor?id=${encodeURIComponent(row.id)}`,
      });
    }
  }

  for (const row of sectionRows) {
    if (!row.section_data) continue;
    for (const objectPath of collectSectionR2Paths([row.section_data])) {
      registerUsage(objectPath, {
        kind: "section",
        id: row.id,
        title: row.title || "Slide nhỏ đã lưu",
        href: "/sections",
      });
    }
  }

  for (const row of songRows) {
    if (!row.pdf_url) continue;
    const objectPath = extractR2ObjectPathFromUrl(row.pdf_url);
    if (objectPath) {
      registerUsage(objectPath, {
        kind: "song",
        id: row.id,
        title: row.title || "Bài hát",
        href: `/songs?id=${encodeURIComponent(row.id)}`,
      });
    }
  }

  const resolvedAvatarUrl =
    profileRow && "avatar_url" in profileRow
      ? (profileRow.avatar_url ?? "")
      : readStringMeta(meta, ["avatar_url"]);
  if (resolvedAvatarUrl) {
    const avatarObjectPath = extractR2ObjectPathFromUrl(resolvedAvatarUrl);
    if (avatarObjectPath) {
      registerUsage(avatarObjectPath, {
        kind: "avatar",
        id: user.id,
        title: "Ảnh đại diện tài khoản",
        href: "/account",
      });
    }
  }

  for (const row of libraryRows) {
    if (!row.object_path) continue;
    registerUsage(row.object_path, {
      kind: "library",
      id: row.id,
      title: "Kho ảnh",
      href: "/images",
    });
  }

  const ledgerRows = (!ledgerRes.error && Array.isArray(ledgerRes.data)
    ? (ledgerRes.data as Array<{
        storage_provider: string;
        object_path: string;
        file_category: string;
        mime_type: string;
        actual_size_bytes: number;
        original_size_bytes: number;
        updated_at: string;
      }>)
    : []);
  const ledgerByPath = new Map(ledgerRows.map((row) => [row.object_path, row]));

  const seenPaths = new Set<string>();
  const files: ManagedUploadedFile[] = [];

  for (const raw of allRawFiles) {
    if (seenPaths.has(raw.objectPath)) continue;
    seenPaths.add(raw.objectPath);

    const ledgerRow = ledgerByPath.get(raw.objectPath);
    const kind = detectFileKind(raw.fileName, raw.contentType, raw.objectPath);
    const category = detectFileCategory(raw.objectPath, user.id);
    const linkedTo = usageMap.get(raw.objectPath) ?? [];
    const libMeta = libraryByPath.get(raw.objectPath);
    const displayFileName = libMeta?.display_name?.trim() || raw.fileName;
    const displayUrl = libMeta
      ? buildLibraryImageUrl(libMeta.id)
      : category === "avatar-image"
        ? normalizeAvatarDisplayUrl(raw.publicUrl)
        : raw.publicUrl;
    const sizeBytes = raw.sizeBytes;
    const originalSizeBytes = Math.max(sizeBytes, Number(ledgerRow?.original_size_bytes ?? sizeBytes));

    files.push({
      objectPath: raw.objectPath,
      publicUrl: displayUrl,
      fileName: displayFileName,
      extension: getFileExtension(displayFileName),
      kind,
      category,
      storageProvider: "r2",
      sizeBytes,
      originalSizeBytes,
      savedBytes: Math.max(0, originalSizeBytes - sizeBytes),
      lastChanged: raw.lastChanged,
      lastChangedLabel: raw.lastChanged ? formatDateTimeVi(raw.lastChanged) : "Không rõ",
      linkedTo,
      isOrphaned: linkedTo.length === 0,
    });
  }

  // Bổ sung các tệp chỉ có trong sổ cái (VD: tệp nằm trên Supabase Storage dự phòng) để không giấu dung lượng khỏi trang tài khoản
  for (const ledgerRow of ledgerRows) {
    if (seenPaths.has(ledgerRow.object_path)) continue;
    seenPaths.add(ledgerRow.object_path);

    const fileName = ledgerRow.object_path.split("/").pop() ?? ledgerRow.object_path;
    const kind = detectFileKind(fileName, ledgerRow.mime_type, ledgerRow.object_path);
    const category = detectFileCategory(ledgerRow.object_path, user.id);
    const linkedTo = usageMap.get(ledgerRow.object_path) ?? [];
    const libMeta = libraryByPath.get(ledgerRow.object_path);
    const displayFileName = libMeta?.display_name?.trim() || fileName;
    const displayUrl = libMeta ? buildLibraryImageUrl(libMeta.id) : "";
    const sizeBytes = Math.max(0, Number(ledgerRow.actual_size_bytes ?? 0));
    const originalSizeBytes = Math.max(sizeBytes, Number(ledgerRow.original_size_bytes ?? sizeBytes));

    files.push({
      objectPath: ledgerRow.object_path,
      publicUrl: displayUrl,
      fileName: displayFileName,
      extension: getFileExtension(displayFileName),
      kind,
      category,
      storageProvider: ledgerRow.storage_provider === "supabase" ? "supabase" : "r2",
      sizeBytes,
      originalSizeBytes,
      savedBytes: Math.max(0, originalSizeBytes - sizeBytes),
      lastChanged: ledgerRow.updated_at,
      lastChangedLabel: ledgerRow.updated_at ? formatDateTimeVi(ledgerRow.updated_at) : "Không rõ",
      linkedTo,
      isOrphaned: linkedTo.length === 0,
    });
  }

  // Sắp xếp mới nhất lên đầu
  files.sort((a, b) => b.lastChanged.localeCompare(a.lastChanged));

  const stats: AccountStats = {
    slidesCount: slideRows.length,
    songsCount: songRows.length,
    sectionsCount: sectionRows.length,
    totalFilesCount: files.length,
    imageFilesCount: 0,
    pdfFilesCount: 0,
    orphanedFilesCount: 0,
    totalBytes: 0,
    imageBytes: 0,
    pdfBytes: 0,
    orphanedBytes: 0,
    originalBytes: 0,
    savedBytes: 0,
    largestFileBytes: 0,
  };

  for (const file of files) {
    stats.totalBytes += file.sizeBytes;
    stats.originalBytes += file.originalSizeBytes;
    stats.savedBytes += file.savedBytes;
    if (file.sizeBytes > stats.largestFileBytes) {
      stats.largestFileBytes = file.sizeBytes;
    }
    if (file.kind === "pdf") {
      stats.pdfFilesCount += 1;
      stats.pdfBytes += file.sizeBytes;
    } else {
      stats.imageFilesCount += 1;
      stats.imageBytes += file.sizeBytes;
    }
    if (file.isOrphaned) {
      stats.orphanedFilesCount += 1;
      stats.orphanedBytes += file.sizeBytes;
    }
  }

  const quota: AccountQuotaSummary | null = quotaSnapshot
    ? (() => {
        const effectiveUsed = Math.max(quotaSnapshot.userUsedBytes, stats.totalBytes);
        const { percent, level } = getQuotaUsageLevel(
          effectiveUsed + quotaSnapshot.userReservedBytes,
          quotaSnapshot.userQuotaBytes,
          {
            soft: quotaSnapshot.warnSoftPct,
            medium: quotaSnapshot.warnMediumPct,
            critical: quotaSnapshot.warnCriticalPct,
          },
        );
        return {
          userUsedBytes: effectiveUsed,
          userReservedBytes: quotaSnapshot.userReservedBytes,
          userQuotaBytes: quotaSnapshot.userQuotaBytes,
          userCustomQuotaBytes: quotaSnapshot.userCustomQuotaBytes,
          remainingBytes: Math.max(
            0,
            quotaSnapshot.userQuotaBytes - effectiveUsed - quotaSnapshot.userReservedBytes,
          ),
          usagePercent: percent,
          level,
          userOriginalBytes: Math.max(quotaSnapshot.userOriginalBytes, stats.originalBytes),
          userSavedBytes: Math.max(quotaSnapshot.userSavedBytes, stats.savedBytes),
          warnSoftPct: quotaSnapshot.warnSoftPct,
          warnMediumPct: quotaSnapshot.warnMediumPct,
          warnCriticalPct: quotaSnapshot.warnCriticalPct,
          globalUsedBytes: quotaSnapshot.globalUsedBytes,
          globalQuotaBytes: quotaSnapshot.globalQuotaBytes,
        };
      })()
    : null;

  return {
    profile: {
      id: user.id,
      email: profileRow?.email || email,
      name: profileRow?.display_name || fallbackName,
      saintName: profileRow?.saint_name ?? "",
      dateOfBirth: profileRow?.date_of_birth ?? "",
      phone: profileRow?.phone ?? "",
      parishName: profileRow?.parish_name ?? readStringMeta(meta, ["parish_name"]),
      dioceseName: profileRow?.diocese_name ?? "",
      ministryRole: profileRow?.ministry_role ?? readStringMeta(meta, ["role_title"]),
      avatarUrl: normalizeAvatarDisplayUrl(resolvedAvatarUrl),
      bio: profileRow?.bio ?? "",
      favoriteColor: normalizeFavoriteColor(
        cookieColor ?? profileRow?.favorite_color ?? readStringMeta(meta, ["favorite_color"]),
      ),
      defaultAspectRatio: normalizeAspectRatio(
        profileRow?.default_aspect_ratio ?? readStringMeta(meta, ["default_aspect_ratio"]),
      ),
      defaultSlidePadding: normalizeSlidePadding(
        profileRow?.default_slide_padding ??
          (meta.default_slide_padding && typeof meta.default_slide_padding === "object"
            ? (meta.default_slide_padding as Partial<SlidePadding>)
            : DEFAULT_SLIDE_PADDING),
      ),
      role,
      isAdmin: role === "admin",
      emailConfirmed: Boolean(user.email_confirmed_at),
      createdAtLabel: (profileRow?.created_at || user.created_at)
        ? formatDateTimeVi(profileRow?.created_at || user.created_at)
        : "Không rõ",
      lastSignInLabel: user.last_sign_in_at ? formatDateTimeVi(user.last_sign_in_at) : "Vừa đăng nhập",
      providerLabel,
    },
    stats,
    quota,
    files,
    storageConfigured,
    profileTableMissing,
  };
}
