"use client";

/* eslint-disable @next/next/no-img-element -- avatar served through authenticated/signed proxy route. */
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { ROLE_BADGE_META } from "@/components/admin/admin-types";
import type { AdminUserRecord } from "@/lib/admin";
import type { UserRole } from "@/lib/auth";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 15;

export function UsersTable({
  initialUsers,
  initialTotalCount,
  currentAdminId,
  selectedUserId,
  onSelectUser,
  onUsersPageLoaded,
}: {
  initialUsers: AdminUserRecord[];
  initialTotalCount: number;
  currentAdminId: string;
  selectedUserId: string | null;
  onSelectUser: (user: AdminUserRecord) => void;
  onUsersPageLoaded: (users: AdminUserRecord[]) => void;
}) {
  const [users, setUsers] = useState<AdminUserRecord[]>(() => initialUsers.slice(0, PAGE_SIZE));
  const [totalCount, setTotalCount] = useState<number>(initialTotalCount);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "disabled">("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "name_asc">("newest");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasInteractedRef = useRef(false);

  // Đồng bộ khi parent cập nhật một user sau thao tác sửa/khóa/xóa
  useEffect(() => {
    if (!hasInteractedRef.current) {
      setUsers(initialUsers.slice(0, PAGE_SIZE));
      setTotalCount(initialTotalCount);
    }
  }, [initialUsers, initialTotalCount]);

  // Debounce search 320ms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 320);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchServerPage = useCallback(
    async (params: {
      search: string;
      role: "all" | UserRole;
      status: "all" | "active" | "disabled";
      sort: "newest" | "oldest" | "name_asc";
      targetPage: number;
    }) => {
      setIsLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({
          search: params.search,
          role: params.role,
          status: params.status,
          sort: params.sort,
          page: String(params.targetPage),
          pageSize: String(PAGE_SIZE),
        });
        const response = await fetch(`/api/admin/users?${qs.toString()}`, { cache: "no-store" });
        const payload = (await response.json().catch(() => null)) as {
          users?: AdminUserRecord[];
          totalCount?: number;
          error?: string;
        } | null;

        if (!response.ok || !payload?.users) {
          throw new Error(payload?.error ?? "Không thể tải danh sách người dùng.");
        }

        setUsers(payload.users);
        setTotalCount(typeof payload.totalCount === "number" ? payload.totalCount : payload.users.length);
        onUsersPageLoaded(payload.users);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Lỗi kết nối khi truy vấn danh sách người dùng.");
      } finally {
        setIsLoading(false);
      }
    },
    [onUsersPageLoaded],
  );

  useEffect(() => {
    if (!hasInteractedRef.current) return;
    void fetchServerPage({
      search: debouncedSearch,
      role: roleFilter,
      status: statusFilter,
      sort: sortBy,
      targetPage: page,
    });
  }, [debouncedSearch, roleFilter, statusFilter, sortBy, page, fetchServerPage]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  // Cho phép parent patch một bản ghi ngay trên trang hiện tại mà không giật UI
  const applyLocalPatch = useCallback(
    (userId: string, patch: Partial<AdminUserRecord> | null) => {
      setUsers((prev) => {
        if (patch === null) {
          return prev.filter((u) => u.id !== userId);
        }
        return prev.map((u) => (u.id === userId ? { ...u, ...patch } : u));
      });
      if (patch === null) {
        setTotalCount((c) => Math.max(0, c - 1));
      }
    },
    [],
  );

  // Đồng bộ các thay đổi từ initialUsers (do parent cập nhật state) vào trang hiện tại
  useEffect(() => {
    if (!hasInteractedRef.current) return;
    const byId = new Map(initialUsers.map((u) => [u.id, u]));
    setUsers((prev) =>
      prev
        .filter((u) => byId.has(u.id))
        .map((u) => {
          const fresh = byId.get(u.id);
          return fresh ? { ...u, ...fresh } : u;
        }),
    );
  }, [initialUsers, applyLocalPatch]);

  return (
    <div className="flex min-w-0 flex-1 flex-col space-y-3.5">
      {/* Search & Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800/90 bg-[#0f1624] p-3.5">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500" />
          <input
            value={searchInput}
            onChange={(e) => {
              hasInteractedRef.current = true;
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo tên hiển thị, email, giáo xứ..."
            aria-label="Tìm kiếm người dùng"
            className="h-9 w-full rounded-lg border border-slate-800 bg-slate-900/90 pr-8 pl-9 text-xs text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-violet-500"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                hasInteractedRef.current = true;
                setSearchInput("");
                setPage(1);
              }}
              aria-label="Xóa từ khóa"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-500 hover:text-slate-200"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <select
          value={roleFilter}
          aria-label="Lọc theo vai trò"
          onChange={(e) => {
            hasInteractedRef.current = true;
            setRoleFilter(e.target.value as "all" | UserRole);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-xs font-semibold text-slate-200 outline-none focus:border-violet-500"
        >
          <option value="all">Mọi vai trò</option>
          <option value="admin">Admin</option>
          <option value="moderator">Moderator</option>
          <option value="member">Member</option>
        </select>

        <select
          value={statusFilter}
          aria-label="Lọc theo trạng thái"
          onChange={(e) => {
            hasInteractedRef.current = true;
            setStatusFilter(e.target.value as "all" | "active" | "disabled");
            setPage(1);
          }}
          className="h-9 rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-xs font-semibold text-slate-200 outline-none focus:border-violet-500"
        >
          <option value="all">Mọi trạng thái</option>
          <option value="active">Đang hoạt động</option>
          <option value="disabled">Bị tạm khóa</option>
        </select>

        <select
          value={sortBy}
          aria-label="Sắp xếp người dùng"
          onChange={(e) => {
            hasInteractedRef.current = true;
            setSortBy(e.target.value as "newest" | "oldest" | "name_asc");
            setPage(1);
          }}
          className="h-9 rounded-lg border border-slate-800 bg-slate-900 px-2.5 text-xs font-semibold text-slate-200 outline-none focus:border-violet-500"
        >
          <option value="newest">Mới nhất trước</option>
          <option value="oldest">Cũ nhất trước</option>
          <option value="name_asc">Tên A → Z</option>
        </select>

        <button
          type="button"
          disabled={isLoading}
          onClick={() => {
            hasInteractedRef.current = true;
            void fetchServerPage({
              search: debouncedSearch,
              role: roleFilter,
              status: statusFilter,
              sort: sortBy,
              targetPage: page,
            });
          }}
          title="Tải lại danh sách từ máy chủ"
          className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
        >
          <RefreshCw className={cn("size-3.5", isLoading && "animate-spin")} />
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-200">
          {error}
        </div>
      )}

      {/* Table Card */}
      <div className="relative overflow-hidden rounded-xl border border-slate-800/90 bg-[#0f1624]">
        {isLoading && (
          <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-center gap-2 bg-violet-600/20 py-1 text-[11px] font-semibold text-violet-200 backdrop-blur-2xs">
            <Loader2 className="size-3 animate-spin" /> Đang truy vấn máy chủ...
          </div>
        )}

        {users.length === 0 && !isLoading ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Users className="size-9 text-slate-600" />
            <p className="mt-2.5 text-sm font-bold text-slate-300">Không tìm thấy người dùng phù hợp</p>
            <p className="mt-1 text-xs text-slate-500">Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc vai trò / trạng thái.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800/90 bg-slate-900/60 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">Người dùng</th>
                  <th className="px-3 py-3">Vai trò</th>
                  <th className="px-3 py-3">Trạng thái</th>
                  <th className="px-3 py-3">Ngày tham gia</th>
                  <th className="px-3 py-3">Hoạt động cuối</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {users.map((u) => {
                  const isSelected = selectedUserId === u.id;
                  const isSelf = u.id === currentAdminId;
                  const roleMeta = ROLE_BADGE_META[u.role];
                  const initial = u.displayName.trim().charAt(0).toUpperCase() || "?";

                  return (
                    <tr
                      key={u.id}
                      onClick={() => onSelectUser(u)}
                      className={cn(
                        "cursor-pointer transition",
                        isSelected ? "bg-violet-500/12" : "hover:bg-slate-900/50",
                      )}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-700 bg-violet-600/20 text-xs font-bold text-violet-200">
                            {u.avatarUrl ? (
                              <img src={u.avatarUrl} alt={u.displayName} className="size-full object-cover" />
                            ) : (
                              initial
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate font-bold text-white">{u.displayName}</p>
                              {isSelf && (
                                <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-bold text-violet-200">
                                  Bạn
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] text-slate-400">{u.email}</p>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold", roleMeta.badgeClass)}>
                          <span className={cn("size-1.5 rounded-full", roleMeta.dotClass)} />
                          {roleMeta.shortLabel}
                        </span>
                      </td>

                      <td className="px-3 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                            u.isActive
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                              : "border-amber-500/30 bg-amber-500/10 text-amber-300",
                          )}
                        >
                          <span className={cn("size-1.5 rounded-full", u.isActive ? "bg-emerald-400" : "bg-amber-400")} />
                          {u.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-400">
                        {u.createdAtLabel}
                      </td>

                      <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-400">
                        {u.lastSignInLabel}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectUser(u);
                          }}
                          className={cn(
                            "rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
                            isSelected
                              ? "border-violet-500/50 bg-violet-600 text-white"
                              : "border-slate-700 bg-slate-800/80 text-slate-200 hover:border-slate-600 hover:bg-slate-800",
                          )}
                        >
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 bg-slate-900/50 px-4 py-2.5 text-xs text-slate-400">
          <span>
            Tổng <strong className="font-bold text-white">{totalCount}</strong> tài khoản · Trang{" "}
            <strong className="font-bold text-white">{page}</strong> / {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => {
                hasInteractedRef.current = true;
                setPage((p) => Math.max(1, p - 1));
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 font-semibold text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" /> Trước
            </button>
            <button
              type="button"
              disabled={page >= totalPages || isLoading}
              onClick={() => {
                hasInteractedRef.current = true;
                setPage((p) => Math.min(totalPages, p + 1));
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 font-semibold text-slate-200 transition hover:bg-slate-800 disabled:opacity-40"
            >
              Sau <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
