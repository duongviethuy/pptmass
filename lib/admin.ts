import { getCurrentUser, getUserRole, resolveProfileDisplayNames, type UserRole } from "@/lib/auth";
import { isR2StorageConfigured } from "@/lib/r2-storage";
import { getStorageQuotaSnapshot } from "@/lib/storage-quota";
import { formatDateTimeVi } from "@/lib/format";
import { normalizeAvatarDisplayUrl } from "@/lib/library-images";
import { isSupabaseAdminKeyConfigured } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeFavoriteColor } from "@/lib/theme-colors";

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
  usedStorageBytes: number;
  usedFilesCount: number;
  storageQuotaBytes: number | null;
  effectiveQuotaBytes: number;
};

export type AdminModeratedSongItem = {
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

export type AdminSignupTrendPoint = {
  date: string;
  label: string;
  count: number;
};

export type AdminSystemStats = {
  totalUsers: number;
  activeUsers: number;
  disabledUsers: number;
  adminUsers: number;
  moderatorUsers: number;
  memberUsers: number;
  newUsersLast7Days: number;
  newUsersLast30Days: number;
  totalSongs: number;
  publicSongs: number;
  totalSlides: number;
  totalSections: number;
  totalStorageBytes: number;
  totalStorageFiles: number;
  globalQuotaBytes: number;
  globalReservedBytes: number;
  memberQuotaBytes: number;
  moderatorQuotaBytes: number;
  adminQuotaBytes: number;
  warnSoftPct: number;
  warnMediumPct: number;
  warnCriticalPct: number;
  signupTrend: AdminSignupTrendPoint[];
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
      publicSongs: AdminModeratedSongItem[];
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
  storage_quota_bytes?: number | string | null;
  effective_quota_bytes?: number | string | null;
  used_storage_bytes?: number | string | null;
  used_files_count?: number | string | null;
};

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
    const allSongsRes = await supabase
      .from("songs")
      .select("id, title, author, categories, is_public, pdf_url, created_by, updated_at")
      .order("updated_at", { ascending: false })
      .limit(250);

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

    const publicSongs: AdminModeratedSongItem[] = rawSongRows.map((row) => ({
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
        newUsersLast30Days: 0,
        totalSongs: publicSongs.length,
        publicSongs: publicSongs.filter((s) => s.isPublic).length,
        totalSlides: 0,
        totalSections: 0,
        totalStorageBytes: 0,
        totalStorageFiles: 0,
        globalQuotaBytes: 0,
        globalReservedBytes: 0,
        memberQuotaBytes: 0,
        moderatorQuotaBytes: 0,
        adminQuotaBytes: 0,
        warnSoftPct: 70,
        warnMediumPct: 85,
        warnCriticalPct: 95,
        signupTrend: [],
      },
      rpcMissing: false,
      storageConfigured: false,
      serviceRoleConfigured: false,
    };
  }

  const storageConfigured = isR2StorageConfigured();
  const serviceRoleConfigured = isSupabaseAdminKeyConfigured();

  // Tải song song: RPC danh sách tài khoản (đã gộp usage từ sổ cái `storage_objects`), bài hát, nhật ký và cấu hình quota toàn hệ thống
  const [usersRpcRes, publicSongsRes, auditLogsRes, quotaSnap] =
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
      getStorageQuotaSnapshot(supabase),
    ]);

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

  const defaultMemberQuota = quotaSnap?.memberQuotaBytes ?? 52428800;
  const defaultModQuota = quotaSnap?.moderatorQuotaBytes ?? 209715200;
  const defaultAdminQuota = quotaSnap?.adminQuotaBytes ?? 524288000;

  let totalStorageBytes = 0;
  let totalStorageFiles = 0;

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  const users: AdminUserRecord[] = rawUserRows.map((row) => {
    const usedBytes = toNumber(row.used_storage_bytes);
    const usedFiles = toNumber(row.used_files_count);
    totalStorageBytes += usedBytes;
    totalStorageFiles += usedFiles;

    const role: UserRole =
      row.role === "admin" ? "admin" : row.role === "moderator" ? "moderator" : "member";
    const customQuota =
      row.storage_quota_bytes === null || row.storage_quota_bytes === undefined
        ? null
        : toNumber(row.storage_quota_bytes);
    const fallbackRoleQuota =
      role === "admin" ? defaultAdminQuota : role === "moderator" ? defaultModQuota : defaultMemberQuota;
    const effectiveQuota =
      row.effective_quota_bytes !== null && row.effective_quota_bytes !== undefined
        ? toNumber(row.effective_quota_bytes)
        : (customQuota ?? fallbackRoleQuota);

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
      avatarUrl: normalizeAvatarDisplayUrl(row.avatar_url),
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
      usedStorageBytes: usedBytes,
      usedFilesCount: usedFiles,
      storageQuotaBytes: customQuota,
      effectiveQuotaBytes: effectiveQuota,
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

  const publicSongs: AdminModeratedSongItem[] = rawSongRows.map((row) => ({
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
  let newUsersLast30Days = 0;
  let totalSongs = 0;
  let totalSlides = 0;
  let totalSections = 0;
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;

  // Chuỗi tăng trưởng đăng ký thực tế 14 ngày gần nhất theo múi giờ Việt Nam
  const dayBuckets = new Map<string, number>();
  const signupTrend: AdminSignupTrendPoint[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const d = new Date(Date.now() - offset * 24 * 60 * 60 * 1000);
    const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(d);
    const shortLabel = new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
    }).format(d);
    dayBuckets.set(isoDay, 0);
    signupTrend.push({ date: isoDay, label: shortLabel, count: 0 });
  }

  for (const u of users) {
    if (u.isActive) activeUsers += 1;
    else disabledUsers += 1;
    if (u.role === "admin") adminUsers += 1;
    else if (u.role === "moderator") moderatorUsers += 1;
    else memberUsers += 1;
    const createdMs = Date.parse(u.createdAt);
    if (createdMs >= sevenDaysAgo) newUsersLast7Days += 1;
    if (createdMs >= thirtyDaysAgo) newUsersLast30Days += 1;
    if (Number.isFinite(createdMs)) {
      const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(createdMs));
      if (dayBuckets.has(isoDay)) {
        dayBuckets.set(isoDay, (dayBuckets.get(isoDay) ?? 0) + 1);
      }
    }
    totalSongs += u.songsCount;
    totalSlides += u.slidesCount;
    totalSections += u.sectionsCount;
  }

  for (const point of signupTrend) {
    point.count = dayBuckets.get(point.date) ?? 0;
  }

  return {
    status: "ready",
    viewerRole: "admin",
    currentAdminId: currentUser.id,
    currentAdminName: userNameMap.get(currentUser.id) ?? currentUser.name,
    users,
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
      newUsersLast30Days,
      totalSongs,
      publicSongs: publicSongs.filter((s) => s.isPublic).length,
      totalSlides,
      totalSections,
      totalStorageBytes: Math.max(totalStorageBytes, quotaSnap?.globalUsedBytes ?? 0),
      totalStorageFiles,
      globalQuotaBytes: quotaSnap?.globalQuotaBytes ?? 5368709120,
      globalReservedBytes: quotaSnap?.globalReservedBytes ?? 0,
      memberQuotaBytes: defaultMemberQuota,
      moderatorQuotaBytes: defaultModQuota,
      adminQuotaBytes: defaultAdminQuota,
      warnSoftPct: quotaSnap?.warnSoftPct ?? 70,
      warnMediumPct: quotaSnap?.warnMediumPct ?? 85,
      warnCriticalPct: quotaSnap?.warnCriticalPct ?? 95,
      signupTrend,
    },
    rpcMissing,
    storageConfigured,
    serviceRoleConfigured,
  };
}

export type AdminUsersPageQuery = {
  search?: string;
  role?: "all" | UserRole;
  status?: "all" | "active" | "disabled";
  sort?: "newest" | "oldest" | "name_asc";
  page?: number;
  pageSize?: number;
};

/**
 * Truy vấn danh sách người dùng có tìm kiếm, lọc và phân trang ở phía server (Postgres RPC `admin_query_users`),
 * kèm fallback an toàn về `admin_list_users` nếu DB chưa chạy migration mới.
 */
export async function queryAdminUsersPage(query: AdminUsersPageQuery): Promise<{
  users: AdminUserRecord[];
  totalCount: number;
  page: number;
  pageSize: number;
}> {
  const search = (query.search ?? "").trim();
  const role = query.role && ["all", "admin", "moderator", "member"].includes(query.role) ? query.role : "all";
  const status = query.status && ["all", "active", "disabled"].includes(query.status) ? query.status : "all";
  const sort = query.sort && ["newest", "oldest", "name_asc"].includes(query.sort) ? query.sort : "newest";
  const pageSize = Math.max(5, Math.min(100, Math.round(query.pageSize ?? 15)));
  const page = Math.max(1, Math.round(query.page ?? 1));

  const supabase = await createClient();

  const [rpcRes, quotaSnap] = await Promise.all([
    supabase.rpc("admin_query_users", {
      p_search: search,
      p_role: role,
      p_status: status,
      p_sort: sort,
      p_page: page,
      p_page_size: pageSize,
    }),
    getStorageQuotaSnapshot(supabase),
  ]);

  const defaultMemberQuota = quotaSnap?.memberQuotaBytes ?? 52428800;
  const defaultModQuota = quotaSnap?.moderatorQuotaBytes ?? 209715200;
  const defaultAdminQuota = quotaSnap?.adminQuotaBytes ?? 524288000;

  const mapRow = (row: AdminUserRpcRow): AdminUserRecord => {
    const normalizedRole: UserRole =
      row.role === "admin" ? "admin" : row.role === "moderator" ? "moderator" : "member";
    const customQuota =
      row.storage_quota_bytes === null || row.storage_quota_bytes === undefined
        ? null
        : toNumber(row.storage_quota_bytes);
    const fallbackRoleQuota =
      normalizedRole === "admin"
        ? defaultAdminQuota
        : normalizedRole === "moderator"
          ? defaultModQuota
          : defaultMemberQuota;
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
      avatarUrl: normalizeAvatarDisplayUrl(row.avatar_url),
      bio: row.bio ?? "",
      role: normalizedRole,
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
      usedStorageBytes: toNumber(row.used_storage_bytes),
      usedFilesCount: toNumber(row.used_files_count),
      storageQuotaBytes: customQuota,
      effectiveQuotaBytes:
        row.effective_quota_bytes !== null && row.effective_quota_bytes !== undefined
          ? toNumber(row.effective_quota_bytes)
          : (customQuota ?? fallbackRoleQuota),
    };
  };

  if (!rpcRes.error && Array.isArray(rpcRes.data)) {
    const typedRows = rpcRes.data as Array<AdminUserRpcRow & { total_count?: number | string | null }>;
    const totalCount = typedRows.length > 0 ? toNumber(typedRows[0].total_count) : 0;
    return {
      users: typedRows.map(mapRow),
      totalCount,
      page,
      pageSize,
    };
  }

  // Fallback server-side trên `admin_list_users` nếu DB chưa chạy migration `admin_query_users`
  const fallbackRes = await supabase.rpc("admin_list_users");
  const allRows: AdminUserRpcRow[] = Array.isArray(fallbackRes.data)
    ? (fallbackRes.data as AdminUserRpcRow[])
    : [];

  const needle = search.toLocaleLowerCase("vi");
  const filtered = allRows
    .map(mapRow)
    .filter((u) => {
      if (role !== "all" && u.role !== role) return false;
      if (status === "active" && !u.isActive) return false;
      if (status === "disabled" && u.isActive) return false;
      if (!needle) return true;
      return (
        u.displayName.toLocaleLowerCase("vi").includes(needle) ||
        u.email.toLocaleLowerCase("vi").includes(needle) ||
        u.parishName.toLocaleLowerCase("vi").includes(needle)
      );
    })
    .sort((a, b) => {
      if (sort === "oldest") return a.createdAt.localeCompare(b.createdAt);
      if (sort === "name_asc") return a.displayName.localeCompare(b.displayName, "vi");
      return b.createdAt.localeCompare(a.createdAt);
    });

  const start = (page - 1) * pageSize;
  return {
    users: filtered.slice(start, start + pageSize),
    totalCount: filtered.length,
    page,
    pageSize,
  };
}
