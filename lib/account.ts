import { cookies } from "next/headers";

import type { UserRole } from "@/lib/auth";
import {
  extractBunnyObjectPathFromUrl,
  isBunnyStorageConfigured,
  listBunnyFilesRecursive,
} from "@/lib/bunny-storage";
import { formatDateTimeVi } from "@/lib/format";
import type { MassSection, SlideAspectRatio, SlidePadding } from "@/lib/pptmass-types";
import { collectImageUrlsFromSections } from "@/lib/section-media";
import { DEFAULT_SLIDE_PADDING, normalizeAspectRatio, normalizeSlidePadding } from "@/lib/slide-utils";
import { isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import {
  FAVORITE_COLOR_COOKIE_NAME,
  normalizeFavoriteColor,
  parseFavoriteColorCookie,
} from "@/lib/theme-colors";

export type UploadedFileCategory = "slide-image" | "section-image" | "song-pdf" | "avatar-image";

export type UploadedFileLink = {
  kind: "slide" | "section" | "song" | "avatar";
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
  sizeBytes: number;
  lastChanged: string;
  lastChangedLabel: string;
  linkedTo: UploadedFileLink[];
  isOrphaned: boolean;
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
};

export type AccountOverviewResult = {
  profile: AccountProfileData | null;
  stats: AccountStats;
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
  if (lower.endsWith(".pdf") || contentType.includes("pdf") || objectPath.startsWith("songs/pdfs/")) {
    return "pdf";
  }
  return "image";
}

function detectFileCategory(objectPath: string, userId: string): UploadedFileCategory {
  if (objectPath.startsWith(`songs/pdfs/${userId}/`)) return "song-pdf";
  if (
    objectPath === `avatar/${userId}.jpg` ||
    objectPath.startsWith(`avatar/${userId}.`) ||
    objectPath.startsWith(`mass-images/${userId}/avatar/`)
  ) {
    return "avatar-image";
  }
  if (objectPath.startsWith(`mass-images/${userId}/sections/`)) return "section-image";
  return "slide-image";
}

/** Kiểm tra một objectPath có thuộc quyền sở hữu hợp lệ của `userId` hay không. */
export function isObjectPathOwnedByUser(objectPath: string, userId: string): boolean {
  const trimmed = objectPath.trim();
  if (!trimmed || trimmed.includes("..") || trimmed.startsWith("/")) return false;
  return (
    trimmed === `avatar/${userId}.jpg` ||
    trimmed.startsWith(`avatar/${userId}.`) ||
    trimmed.startsWith(`mass-images/${userId}/`) ||
    trimmed.startsWith(`songs/pdfs/${userId}/`) ||
    trimmed.startsWith(`${userId}/`)
  );
}

function collectSectionBunnyPaths(sections: MassSection[]): Set<string> {
  const paths = new Set<string>();
  for (const url of collectImageUrlsFromSections(sections)) {
    const objectPath = extractBunnyObjectPathFromUrl(url);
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
  };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      profile: null,
      stats: emptyStats,
      files: [],
      storageConfigured: isBunnyStorageConfigured(),
      profileTableMissing: false,
    };
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const email = user.email ?? "";
  const fallbackName = readStringMeta(meta, ["display_name", "full_name", "name"]) || email.split("@")[0] || "Thành viên";
  const providerRaw =
    typeof user.app_metadata?.provider === "string" ? user.app_metadata.provider : "email";
  const providerLabel = providerRaw === "email" ? "Email & Mật khẩu" : providerRaw.toUpperCase();

  const storageConfigured = isBunnyStorageConfigured();

  // Tải song song: hồ sơ từ bảng `public.profiles`, danh sách slide/section/bài hát của user, và tệp trên kho lưu trữ
  const [profileRes, slidesRes, sectionsRes, songsRes, massImages, songPdfs, avatarDirFiles, cookieStore] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("slides").select("id, title, sections").eq("created_by", user.id),
      supabase.from("saved_sections").select("id, title, section_data").eq("created_by", user.id),
      supabase.from("songs").select("id, title, pdf_url").eq("created_by", user.id),
      storageConfigured ? listBunnyFilesRecursive(`mass-images/${user.id}`) : Promise.resolve([]),
      storageConfigured ? listBunnyFilesRecursive(`songs/pdfs/${user.id}`) : Promise.resolve([]),
      storageConfigured ? listBunnyFilesRecursive("avatar", 1) : Promise.resolve([]),
      cookies(),
    ]);

  const userAvatarFiles = avatarDirFiles.filter(
    (item) => item.objectPath === `avatar/${user.id}.jpg` || item.objectPath.startsWith(`avatar/${user.id}.`),
  );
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
    for (const objectPath of collectSectionBunnyPaths(sections)) {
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
    for (const objectPath of collectSectionBunnyPaths([row.section_data])) {
      registerUsage(objectPath, {
        kind: "section",
        id: row.id,
        title: row.title || "Mẫu đã lưu",
        href: "/sections",
      });
    }
  }

  for (const row of songRows) {
    if (!row.pdf_url) continue;
    const objectPath = extractBunnyObjectPathFromUrl(row.pdf_url);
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
    const avatarObjectPath = extractBunnyObjectPathFromUrl(resolvedAvatarUrl);
    if (avatarObjectPath) {
      registerUsage(avatarObjectPath, {
        kind: "avatar",
        id: user.id,
        title: "Ảnh đại diện tài khoản",
        href: "/account",
      });
    }
  }

  const allRawFiles = [...userAvatarFiles, ...massImages, ...songPdfs];
  const seenPaths = new Set<string>();
  const files: ManagedUploadedFile[] = [];

  for (const raw of allRawFiles) {
    if (seenPaths.has(raw.objectPath)) continue;
    seenPaths.add(raw.objectPath);

    const kind = detectFileKind(raw.fileName, raw.contentType, raw.objectPath);
    const category = detectFileCategory(raw.objectPath, user.id);
    const linkedTo = usageMap.get(raw.objectPath) ?? [];

    files.push({
      objectPath: raw.objectPath,
      publicUrl: raw.publicUrl,
      fileName: raw.fileName,
      extension: getFileExtension(raw.fileName),
      kind,
      category,
      sizeBytes: raw.sizeBytes,
      lastChanged: raw.lastChanged,
      lastChangedLabel: raw.lastChanged ? formatDateTimeVi(raw.lastChanged) : "Không rõ",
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
  };

  for (const file of files) {
    stats.totalBytes += file.sizeBytes;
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
      avatarUrl: resolvedAvatarUrl,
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
    files,
    storageConfigured,
    profileTableMissing,
  };
}
