"use client";

import {
  ArrowLeft,
  BookOpenCheck,
  History,
  LayoutDashboard,
  Presentation,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";

import { ROLE_BADGE_META, type AdminSectionId } from "@/components/admin/admin-types";
import { cn } from "@/lib/utils";

type AdminSidebarProps = {
  viewerRole: "admin" | "moderator";
  currentAdminName: string;
  activeSection: AdminSectionId;
  onSelectSection: (section: AdminSectionId) => void;
  totalUsers: number;
  moderationCount: number;
  auditCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
};

export function AdminSidebar({
  viewerRole,
  currentAdminName,
  activeSection,
  onSelectSection,
  totalUsers,
  moderationCount,
  auditCount,
  mobileOpen,
  onCloseMobile,
}: AdminSidebarProps) {
  const isAdmin = viewerRole === "admin";
  const roleBadge = ROLE_BADGE_META[viewerRole];

  const navGroups: Array<{
    groupLabel: string;
    items: Array<{
      id: AdminSectionId;
      label: string;
      icon: typeof LayoutDashboard;
      badge?: number;
      adminOnly?: boolean;
    }>;
  }> = [
    {
      groupLabel: "Điều hành hệ thống",
      items: [
        { id: "overview", label: "Tổng quan", icon: LayoutDashboard, adminOnly: true },
        { id: "users", label: "Người dùng", icon: Users, badge: totalUsers, adminOnly: true },
        { id: "roles", label: "Vai trò & Phân quyền", icon: ShieldCheck },
      ],
    },
    {
      groupLabel: "Nội dung & Bảo mật",
      items: [
        { id: "moderation", label: "Kiểm duyệt nội dung", icon: BookOpenCheck, badge: moderationCount },
        { id: "audit", label: "Nhật ký quản trị", icon: History, badge: auditCount, adminOnly: true },
      ],
    },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0b101b] text-slate-200">
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800/90 px-4">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-violet-600 text-white shadow-sm shadow-violet-950">
            <Presentation className="size-4" />
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-extrabold tracking-tight text-white">PPTMass</span>
              <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-300">
                Admin
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Control Center</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Đóng thanh điều hướng"
          className="inline-flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav aria-label="Điều hướng quản trị" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((item) => !item.adminOnly || isAdmin);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.groupLabel}>
              <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {group.groupLabel}
              </p>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectSection(item.id);
                        onCloseMobile();
                      }}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs font-semibold transition",
                        active
                          ? "bg-violet-600/20 text-violet-200 ring-1 ring-violet-500/35"
                          : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon className={cn("size-4 shrink-0", active ? "text-violet-300" : "text-slate-500")} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === "number" && item.badge > 0 && (
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                            active ? "bg-violet-500/30 text-violet-100" : "bg-slate-800 text-slate-400",
                          )}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Current Operator & Back to App */}
      <div className="shrink-0 space-y-2.5 border-t border-slate-800/90 p-3">
        <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-bold text-slate-100">{currentAdminName}</p>
            <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold", roleBadge.badgeClass)}>
              <span className={cn("size-1.5 rounded-full", roleBadge.dotClass)} />
              {roleBadge.shortLabel}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">Phiên quản trị được bảo vệ</p>
        </div>

        <Link
          href="/"
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 px-3 text-xs font-semibold text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white"
        >
          <ArrowLeft className="size-3.5" />
          Quay về không gian làm việc
        </Link>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-60 shrink-0 border-r border-slate-800/90 lg:block">{sidebarContent}</aside>

      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu quản trị"
          className="fixed inset-0 z-50 flex bg-slate-950/75 backdrop-blur-xs lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="h-full w-64 max-w-[82vw] border-r border-slate-800 shadow-2xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
