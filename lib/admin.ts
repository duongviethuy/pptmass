import { getCurrentUser, getUserRole, resolveProfileDisplayNames, type UserRole } from "@/lib/auth";
import { isBunnyStorageConfigured, listBunnyFilesRecursive } from "@/lib/bunny-storage";
import { formatDateTimeVi } from "@/lib/format";
import type { Prayer } from "@/lib/pptmass-types";
import { listPrayers } from "@/lib/prayers";
import { isSupabaseAdminKeyConfigured } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeFavoriteColor } from "@/lib/theme-colors";

export type AdminPrayerItem = Prayer & {
  updatedAtLabel: string;
};

export type AdminUserRecord = {
  id: string;
  email: string;
  displayName: string;
  saintName: string;
  dateOfBirth: string;
  phone: string;
  parishName: string;
  dioceseName: string;
  ministryRole: string;
  avatarUrl: string;
  bio: string;
  role: UserRole;
  favoriteColor: string;
  adminNote: string;
  isActive: boolean;
  emailConfirmed: boolean;
  createdAt: string;
  createdAtLabel: string;
  lastSignInAt: string | null;
  lastSignInLabel: string;
  songsCount: number;
  slidesCount: number;
  sectionsCount: number;
  prayersCount: number;
  usedStorageBytes: number;
  usedFilesCount: number;
};

export type AdminPublicSongItem = {
  id: string;
  title: string;
  author: string;
  categories: string[];
  isPublic: boolean;
  hasPdf: boolean;
  createdBy: string;
  createdByName: string;
  updatedAt: string;
  updatedAtLabel: string;
};

export type AdminAuditLogItem = {
  id: string;
  actorId: string | null;
  actorName: string;
  targetUserId: string | null;
  targetLabel: string;
  action: string;
  details: Record<string, unknown>;
  createdAt: string;
  createdAtLabel: string;
};

export type AdminSystemStats = {
  totalUsers: number;
  activeUsers: number;
  disabledUsers: number;
  adminUsers: number;
  moderatorUsers: number;
  memberUsers: number;
  newUsersLast7Days: number;
  totalSongs: number;
  publicSongs: number;
  totalSlides: number;
  totalSections: number;
  totalPrayers: number;
  totalStorageBytes: number;
  totalStorageFiles: number;
};

export type AdminOverviewResult =
  | { status: "unauthenticated" }
  | { status: "forbidden"; currentUserId: string; currentUserEmail: string }
  | {
      status: "ready";
      viewerRole: "admin" | "moderator";
      currentAdminId: string;
      currentAdminName: string;
      users: AdminUserRecord[];
      prayers: AdminPrayerItem[];
      publicSongs: AdminPublicSongItem[];
      auditLogs: AdminAuditLogItem[];
      stats: AdminSystemStats;
      rpcMissing: boolean;
      storageConfigured: boolean;
      serviceRoleConfigured: boolean;
    };

type AdminUserRpcRow = {
  id: string;
  email: string;
  display_name: string;
  saint_name: string | null;
  date_of_birth: string | null;
  phone: string | null;
  parish_name: string | null;
  diocese_name: string | null;
  ministry_role: string | null;
  avatar_url?: string | null;
  bio: string | null;
  role: string;
  favorite_color?: string | null;
  admin_note: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  email_confirmed_at?: string | null;
  last_sign_in_at?: string | null;
  songs_count?: number | string | null;
  slides_count?: number | string | null;
  sections_count?: number | string | null;
  prayers_count?: number | string | null;
};

function extractOwnerIdFromBunnyPath(objectPath: string): string | null {
  const segments = objectPath.split("/").filter(Boolean);
  // avatar/{userId}.jpg
  if (segments[0] === "avatar" && segments[1]) {
    return segments[1].replace(/\.[a-z0-9]+$/i, "");
  }
  // mass-images/{userId}/...
  if (segments[0] === "mass-images" && segments[1]) return segments[1];
  // songs/pdfs/{userId}/...
  if (segments[0] === "songs" && segments[1] === "pdfs" && segments[2]) return segments[2];
  return null;
}

function toNumber(val: number | string | null | undefined): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

/** Tải dữ liệu cho trang `/admin`: Admin thấy toàn bộ hệ thống & tài khoản; Quản trị viên (moderator) chỉ thấy phần kiểm duyệt nội dung. */
export async function getAdminOverview(): Promise<AdminOverviewResult> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return { status: "unauthenticated" };
  }

  const viewerRole = await getUserRole(currentUser.id);
  if (viewerRole !== "admin" && viewerRole !== "moderator") {
    return {
      status: "forbidden",
      currentUserId: currentUser.id,
      currentUserEmail: currentUser.email,
    };
  }

  const supabase = await createClient();

  // Nhánh Quản trị viên nội dung (moderator): TUYỆT ĐỐI không truy vấn danh sách tài khoản, nhật ký tài khoản hay bộ nhớ người khác
  if (viewerRole === "moderator") {
    const [allSongsRes, prayersRes] = await Promise.all([
      supabase
        .from("songs")
        .select("id, title, author, categories, is_public, pdf_url, created_by, updated_at")
        .order("updated_at", { ascending: false })
        .limit(250),
      listPrayers(200),
    ]);

    const prayers: AdminPrayerItem[] = prayersRes.prayers.map((prayer) => ({
      ...prayer,
      updatedAtLabel: formatDateTimeVi(prayer.updatedAt),
    }));

    const rawSongRows = (allSongsRes.data ?? []) as Array<{
      id: string;
      title: string;
      author: string | null;
      categories: string[] | null;
      is_public: boolean | null;
      pdf_url: string | null;
      created_by: string;
      updated_at: string;
    }>;

    const resolvedNames = await resolveProfileDisplayNames(
      [currentUser.id, ...rawSongRows.map((s) => s.created_by)],
      [currentUser],
    );

    const publicSongs: AdminPublicSongItem[] = rawSongRows.map((row) => ({
      id: row.id,
      title: row.title,
      author: row.author ?? "",
      categories: Array.isArray(row.categories) ? row.categories : [],
      isPublic: row.is_public !== false,
      hasPdf: Boolean(row.pdf_url),
      createdBy: row.created_by,
      createdByName: resolvedNames.get(row.created_by) ?? "Thành viên",
      updatedAt: row.updated_at,
      updatedAtLabel: formatDateTimeVi(row.updated_at),
    }));

    return {
      status: "ready",
      viewerRole: "moderator",
      currentAdminId: currentUser.id,
      currentAdminName: resolvedNames.get(currentUser.id) ?? currentUser.name,
      users: [],
      prayers,
      publicSongs,
      auditLogs: [],
      stats: {
        totalUsers: 0,
        activeUsers: 0,
        disabledUsers: 0,
        adminUsers: 0,
        moderatorUsers: 0,
        memberUsers: 0,
        newUsersLast7Days: 0,
        totalSongs: publicSongs.length,
        publicSongs: publicSongs.filter((s) => s.isPublic).length,
        totalSlides: 0,
        totalSections: 0,
        totalPrayers: prayers.length,
        totalStorageBytes: 0,
        totalStorageFiles: 0,
      },
      rpcMissing: false,
      storageConfigured: false,
      serviceRoleConfigured: false,
    };
  }

  const storageConfigured = isBunnyStorageConfigured();
  const serviceRoleConfigured = isSupabaseAdminKeyConfigured();

  // Tải song song: RPC danh sách tài khoản, toàn bộ bài hát (công khai & riêng tư), nhật ký quản trị, danh sách kinh và thống kê dung lượng Bunny
  const [usersRpcRes, publicSongsRes, auditLogsRes, prayersRes, allAvatars, allMassImages, allSongPdfs] =
    await Promise.all([
      supabase.rpc("admin_list_users"),
      supabase
        .from("songs")
        .select("id, title, author, categories, is_public, pdf_url, created_by, updated_at")
        .order("updated_at", { ascending: false })
        .limit(250),
      supabase
        .from("admin_audit_logs")
        .select("id, actor_id, target_user_id, target_label, action, details, created_at")
        .order("created_at", { ascending: false })
        .limit(60),
      listPrayers(200),
      storageConfigured ? listBunnyFilesRecursive("avatar", 1) : Promise.resolve([]),
      storageConfigured ? listBunnyFilesRecursive("mass-images", 5) : Promise.resolve([]),
      storageConfigured ? listBunnyFilesRecursive("songs/pdfs", 3) : Promise.resolve([]),
    ]);

  const prayers: AdminPrayerItem[] = prayersRes.prayers.map((prayer) => ({
    ...prayer,
    updatedAtLabel: formatDateTimeVi(prayer.updatedAt),
  }));

  let rpcMissing = false;
  let rawUserRows: AdminUserRpcRow[] = [];

  if (!usersRpcRes.error && Array.isArray(usersRpcRes.data)) {
    rawUserRows = usersRpcRes.data as AdminUserRpcRow[];
  } else {
    rpcMissing = true;
    const { data: fallbackProfiles } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });
    rawUserRows = (fallbackProfiles ?? []) as AdminUserRpcRow[];
  }

  // Tổng hợp dung lượng lưu trữ thực tế theo từng userId từ Bunny Storage
  const storageByUser = new Map<string, { bytes: number; count: number }>();
  let totalStorageBytes = 0;
  let totalStorageFiles = 0;

  for (const file of [...allAvatars, ...allMassImages, ...allSongPdfs]) {
    totalStorageBytes += file.sizeBytes;
    totalStorageFiles += 1;
    const ownerId = extractOwnerIdFromBunnyPath(file.objectPath);
    if (ownerId) {
      const prev = storageByUser.get(ownerId) ?? { bytes: 0, count: 0 };
      prev.bytes += file.sizeBytes;
      prev.count += 1;
      storageByUser.set(ownerId, prev);
    }
  }

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const users: AdminUserRecord[] = rawUserRows.map((row) => {
    const storageUsage = storageByUser.get(row.id) ?? { bytes: 0, count: 0 };
    const role: UserRole =
      row.role === "admin" ? "admin" : row.role === "moderator" ? "moderator" : "member";
    return {
      id: row.id,
      email: row.email || "",
      displayName: row.display_name || "Thành viên",
      saintName: row.saint_name ?? "",
      dateOfBirth: row.date_of_birth ?? "",
      phone: row.phone ?? "",
      parishName: row.parish_name ?? "",
      dioceseName: row.diocese_name ?? "",
      ministryRole: row.ministry_role ?? "",
      avatarUrl: row.avatar_url ?? "",
      bio: row.bio ?? "",
      role,
      favoriteColor: normalizeFavoriteColor(row.favorite_color),
      adminNote: row.admin_note ?? "",
      isActive: row.is_active !== false,
      emailConfirmed: Boolean(row.email_confirmed_at),
      createdAt: row.created_at,
      createdAtLabel: formatDateTimeVi(row.created_at),
      lastSignInAt: row.last_sign_in_at ?? null,
      lastSignInLabel: row.last_sign_in_at ? formatDateTimeVi(row.last_sign_in_at) : "Chưa ghi nhận",
      songsCount: toNumber(row.songs_count),
      slidesCount: toNumber(row.slides_count),
      sectionsCount: toNumber(row.sections_count),
      prayersCount: toNumber(row.prayers_count),
      usedStorageBytes: storageUsage.bytes,
      usedFilesCount: storageUsage.count,
    };
  });

  const userNameMap = new Map<string, string>();
  for (const u of users) {
    userNameMap.set(u.id, u.displayName);
  }

  const rawSongRows = (publicSongsRes.data ?? []) as Array<{
    id: string;
    title: string;
    author: string | null;
    categories: string[] | null;
    is_public: boolean | null;
    pdf_url: string | null;
    created_by: string;
    updated_at: string;
  }>;

  const missingSongCreators = rawSongRows
    .map((s) => s.created_by)
    .filter((id) => !userNameMap.has(id));
  if (missingSongCreators.length > 0) {
    const resolved = await resolveProfileDisplayNames(missingSongCreators);
    for (const [id, name] of resolved.entries()) {
      userNameMap.set(id, name);
    }
  }

  const publicSongs: AdminPublicSongItem[] = rawSongRows.map((row) => ({
    id: row.id,
    title: row.title,
    author: row.author ?? "",
    categories: Array.isArray(row.categories) ? row.categories : [],
    isPublic: row.is_public !== false,
    hasPdf: Boolean(row.pdf_url),
    createdBy: row.created_by,
    createdByName: userNameMap.get(row.created_by) ?? "Thành viên",
    updatedAt: row.updated_at,
    updatedAtLabel: formatDateTimeVi(row.updated_at),
  }));

  const rawAuditRows = (!auditLogsRes.error && Array.isArray(auditLogsRes.data)
    ? auditLogsRes.data
    : []) as Array<{
    id: string;
    actor_id: string | null;
    target_user_id: string | null;
    target_label: string;
    action: string;
    details: Record<string, unknown> | null;
    created_at: string;
  }>;

  const auditLogs: AdminAuditLogItem[] = rawAuditRows.map((row) => ({
    id: row.id,
    actorId: row.actor_id,
    actorName: (row.actor_id && userNameMap.get(row.actor_id)) || "Quản trị viên",
    targetUserId: row.target_user_id,
    targetLabel: row.target_label,
    action: row.action,
    details: row.details ?? {},
    createdAt: row.created_at,
    createdAtLabel: formatDateTimeVi(row.created_at),
  }));

  let activeUsers = 0;
  let disabledUsers = 0;
  let adminUsers = 0;
  let moderatorUsers = 0;
  let memberUsers = 0;
  let newUsersLast7Days = 0;
  let totalSongs = 0;
  let totalSlides = 0;
  let totalSections = 0;

  for (const u of users) {
    if (u.isActive) activeUsers += 1;
    else disabledUsers += 1;
    if (u.role === "admin") adminUsers += 1;
    else if (u.role === "moderator") moderatorUsers += 1;
    else memberUsers += 1;
    if (Date.parse(u.createdAt) >= sevenDaysAgo) newUsersLast7Days += 1;
    totalSongs += u.songsCount;
    totalSlides += u.slidesCount;
    totalSections += u.sectionsCount;
  }

  return {
    status: "ready",
    viewerRole: "admin",
    currentAdminId: currentUser.id,
    currentAdminName: userNameMap.get(currentUser.id) ?? currentUser.name,
    users,
    prayers,
    publicSongs,
    auditLogs,
    stats: {
      totalUsers: users.length,
      activeUsers,
      disabledUsers,
      adminUsers,
      moderatorUsers,
      memberUsers,
      newUsersLast7Days,
      totalSongs,
      publicSongs: publicSongs.filter((s) => s.isPublic).length,
      totalSlides,
      totalSections,
      totalPrayers: prayers.length,
      totalStorageBytes,
      totalStorageFiles,
    },
    rpcMissing,
    storageConfigured,
    serviceRoleConfigured,
  };
}
