"use client";

import { AlertCircle, CheckCircle2, Menu, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { AdminOverview } from "@/components/admin/admin-overview";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { type AdminSectionId, type AdminToastMessage } from "@/components/admin/admin-types";
import { AuditLogTable } from "@/components/admin/audit-log-table";
import { ContentModerationPanel } from "@/components/admin/content-moderation-panel";
import { RolePermissionMatrix } from "@/components/admin/role-permission-matrix";
import { UserDetailPanel, type UserDetailActionType } from "@/components/admin/user-detail-panel";
import {
  DeleteUserDialog,
  PasswordManageDialog,
  RoleChangeDialog,
  StatusConfirmDialog,
  StorageQuotaDialog,
  UserEditDialog,
} from "@/components/admin/user-dialogs";
import { UsersTable } from "@/components/admin/users-table";
import type {
  AdminAuditLogItem,
  AdminModeratedSongItem,
  AdminSystemStats,
  AdminUserRecord,
} from "@/lib/admin";
import type { UserRole } from "@/lib/auth";
import { cn } from "@/lib/utils";

export type LegacyOrModernAdminTab = "overview" | "users" | "roles" | "moderation" | "audit";

const SECTION_HEADER_META: Record<AdminSectionId, { title: string; subtitle: string }> = {
  overview: {
    title: "Tổng quan hệ thống",
    subtitle: "Theo dõi số liệu người dùng, tăng trưởng đăng ký, dung lượng lưu trữ và hoạt động quản trị.",
  },
  users: {
    title: "Quản lý người dùng",
    subtitle: "Tìm kiếm tài khoản, xem hồ sơ chi tiết, điều chỉnh vai trò, tạm khóa hoặc xóa tài khoản.",
  },
  roles: {
    title: "Vai trò & Quyền hạn",
    subtitle: "Bảng tổng hợp quyền truy cập của từng nhóm tài khoản trong hệ thống.",
  },
  moderation: {
    title: "Kiểm duyệt nội dung",
    subtitle: "Kiểm duyệt thư viện bài hát trong toàn hệ thống.",
  },
  audit: {
    title: "Nhật ký quản trị",
    subtitle: "Lịch sử ghi nhận các thao tác phân quyền, khóa tài khoản và kiểm duyệt.",
  },
};

export default function AdminDashboard({
  viewerRole,
  initialTab,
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
  initialTab?: LegacyOrModernAdminTab;
  currentAdminId: string;
  currentAdminName: string;
  initialUsers: AdminUserRecord[];
  initialPublicSongs: AdminModeratedSongItem[];
  initialAuditLogs: AdminAuditLogItem[];
  initialStats: AdminSystemStats;
  rpcMissing: boolean;
  storageConfigured: boolean;
  serviceRoleConfigured: boolean;
}) {
  const isSuperAdmin = viewerRole === "admin";

  const resolvedInitialSection: AdminSectionId = useMemo(() => {
    if (initialTab === "moderation" || initialTab === "roles") return initialTab;
    if (isSuperAdmin && (initialTab === "overview" || initialTab === "users" || initialTab === "audit")) {
      return initialTab;
    }
    return isSuperAdmin ? "overview" : "moderation";
  }, [initialTab, isSuperAdmin]);

  const [activeSection, setActiveSection] = useState<AdminSectionId>(resolvedInitialSection);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // State dữ liệu thực tế
  const [usersRegistry, setUsersRegistry] = useState<AdminUserRecord[]>(initialUsers);
  const [stats, setStats] = useState<AdminSystemStats>(initialStats);
  const [publicSongs, setPublicSongs] = useState<AdminModeratedSongItem[]>(initialPublicSongs);
  const [auditLogs] = useState<AdminAuditLogItem[]>(initialAuditLogs);

  // User detail modal & action dialogs
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [activeUserDialog, setActiveUserDialog] = useState<UserDetailActionType | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<AdminToastMessage | null>(null);

  const notify = useCallback((type: "success" | "error", message: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToast({ id, type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }, []);

  const selectedUser = useMemo(
    () => (selectedUserId ? usersRegistry.find((u) => u.id === selectedUserId) ?? null : null),
    [usersRegistry, selectedUserId],
  );

  // Đóng modal Chi tiết tài khoản bằng phím Escape khi không có dialog con đang mở
  useEffect(() => {
    if (!selectedUser || activeUserDialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setSelectedUserId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedUser, activeUserDialog]);

  const handleUsersPageLoaded = useCallback((pageUsers: AdminUserRecord[]) => {
    setUsersRegistry((prev) => {
      const map = new Map(prev.map((u) => [u.id, u]));
      for (const item of pageUsers) {
        map.set(item.id, item);
      }
      return Array.from(map.values());
    });
  }, []);

  const patchUserRecord = useCallback((userId: string, patch: Partial<AdminUserRecord>) => {
    setUsersRegistry((prev) => prev.map((u) => (u.id === userId ? { ...u, ...patch } : u)));
  }, []);

  const handleRoleChanged = useCallback(
    (user: AdminUserRecord, nextRole: UserRole) => {
      const prevRole = user.role;
      patchUserRecord(user.id, { role: nextRole });
      setStats((prev) => {
        const next = { ...prev };
        if (prevRole === "admin") next.adminUsers = Math.max(0, next.adminUsers - 1);
        if (prevRole === "moderator") next.moderatorUsers = Math.max(0, next.moderatorUsers - 1);
        if (prevRole === "member") next.memberUsers = Math.max(0, next.memberUsers - 1);
        if (nextRole === "admin") next.adminUsers += 1;
        if (nextRole === "moderator") next.moderatorUsers += 1;
        if (nextRole === "member") next.memberUsers += 1;
        return next;
      });
    },
    [patchUserRecord],
  );

  const handleStatusChanged = useCallback(
    (user: AdminUserRecord, nextActive: boolean) => {
      if (user.isActive === nextActive) return;
      patchUserRecord(user.id, { isActive: nextActive });
      setStats((prev) => ({
        ...prev,
        activeUsers: Math.max(0, prev.activeUsers + (nextActive ? 1 : -1)),
        disabledUsers: Math.max(0, prev.disabledUsers + (nextActive ? -1 : 1)),
      }));
    },
    [patchUserRecord],
  );

  const handleUserDeleted = useCallback((deletedId: string) => {
    setUsersRegistry((prev) => {
      const target = prev.find((u) => u.id === deletedId);
      if (target) {
        setStats((s) => ({
          ...s,
          totalUsers: Math.max(0, s.totalUsers - 1),
          activeUsers: target.isActive ? Math.max(0, s.activeUsers - 1) : s.activeUsers,
          disabledUsers: !target.isActive ? Math.max(0, s.disabledUsers - 1) : s.disabledUsers,
          moderatorUsers: target.role === "moderator" ? Math.max(0, s.moderatorUsers - 1) : s.moderatorUsers,
          memberUsers: target.role === "member" ? Math.max(0, s.memberUsers - 1) : s.memberUsers,
        }));
      }
      return prev.filter((u) => u.id !== deletedId);
    });
    setSelectedUserId((cur) => (cur === deletedId ? null : cur));
  }, []);

  const sectionHeader = SECTION_HEADER_META[activeSection];

  return (
    <div className="flex min-h-dvh bg-slate-50 text-slate-900">
      {/* Left Navigation Sidebar */}
      <AdminSidebar
        viewerRole={viewerRole}
        currentAdminName={currentAdminName}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        totalUsers={stats.totalUsers}
        moderationCount={publicSongs.length}
        auditCount={auditLogs.length}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Mở menu quản trị"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 lg:hidden"
            >
              <Menu className="size-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                {sectionHeader.title}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block">{sectionHeader.subtitle}</p>
            </div>
          </div>

          {toast && (
            <div
              role="status"
              className={cn(
                "flex max-w-md items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold shadow-sm",
                toast.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800",
              )}
            >
              {toast.type === "success" ? (
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="size-4 shrink-0 text-rose-600" />
              )}
              <span className="line-clamp-2">{toast.message}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Đóng thông báo"
                className="ml-1 opacity-70 hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </div>
          )}
        </header>

        {/* Active Section Body */}
        <div className="flex-1 p-4 sm:p-6">
          {activeSection === "overview" && isSuperAdmin && (
            <AdminOverview
              stats={stats}
              recentAuditLogs={auditLogs}
              storageConfigured={storageConfigured}
              serviceRoleConfigured={serviceRoleConfigured}
              rpcMissing={rpcMissing}
              onNavigate={(sec) => setActiveSection(sec)}
            />
          )}

          {activeSection === "users" && isSuperAdmin && (
            <UsersTable
              initialUsers={usersRegistry}
              initialTotalCount={stats.totalUsers}
              currentAdminId={currentAdminId}
              selectedUserId={selectedUser?.id ?? null}
              onSelectUser={(user) => setSelectedUserId(user.id)}
              onUsersPageLoaded={handleUsersPageLoaded}
            />
          )}

          {activeSection === "roles" && (
            <RolePermissionMatrix
              adminCount={stats.adminUsers}
              moderatorCount={stats.moderatorUsers}
              memberCount={stats.memberUsers}
            />
          )}

          {activeSection === "moderation" && (
            <ContentModerationPanel
              songs={publicSongs}
              onSongsChange={(next) => {
                setPublicSongs(next);
                setStats((s) => ({
                  ...s,
                  totalSongs: next.length,
                  publicSongs: next.filter((item) => item.isPublic).length,
                }));
              }}
              onNotify={notify}
            />
          )}

          {activeSection === "audit" && isSuperAdmin && <AuditLogTable logs={auditLogs} />}
        </div>
      </div>

      {/* User Detail Modal */}
      {selectedUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chi tiết tài khoản"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedUserId(null);
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <UserDetailPanel
              user={selectedUser}
              currentAdminId={currentAdminId}
              onClose={() => setSelectedUserId(null)}
              onAction={(act) => setActiveUserDialog(act)}
            />
          </div>
        </div>
      )}

      {/* User Management Action Modals */}
      {selectedUser && activeUserDialog === "edit" && (
        <UserEditDialog
          user={selectedUser}
          onClose={() => setActiveUserDialog(null)}
          onSuccess={(patch) => patchUserRecord(selectedUser.id, patch)}
          onNotify={notify}
        />
      )}

      {selectedUser && activeUserDialog === "role" && (
        <RoleChangeDialog
          user={selectedUser}
          onClose={() => setActiveUserDialog(null)}
          onSuccess={(nextRole) => handleRoleChanged(selectedUser, nextRole)}
          onNotify={notify}
        />
      )}

      {selectedUser && activeUserDialog === "quota" && (
        <StorageQuotaDialog
          user={selectedUser}
          onClose={() => setActiveUserDialog(null)}
          onSuccess={(patch) => patchUserRecord(selectedUser.id, patch)}
          onNotify={notify}
        />
      )}

      {selectedUser && activeUserDialog === "status" && (
        <StatusConfirmDialog
          user={selectedUser}
          onClose={() => setActiveUserDialog(null)}
          onSuccess={(nextActive) => handleStatusChanged(selectedUser, nextActive)}
          onNotify={notify}
        />
      )}

      {selectedUser && activeUserDialog === "password" && (
        <PasswordManageDialog
          user={selectedUser}
          serviceRoleConfigured={serviceRoleConfigured}
          onClose={() => setActiveUserDialog(null)}
          onNotify={notify}
        />
      )}

      {selectedUser && activeUserDialog === "delete" && (
        <DeleteUserDialog
          user={selectedUser}
          onClose={() => setActiveUserDialog(null)}
          onDeleted={handleUserDeleted}
          onNotify={notify}
        />
      )}
    </div>
  );
}
