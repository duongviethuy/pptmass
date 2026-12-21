"use client";

import { History, Search, X } from "lucide-react";
import { useMemo, useState } from "react";

import { AUDIT_ACTION_META } from "@/components/admin/admin-types";
import type { AdminAuditLogItem } from "@/lib/admin";
import { cn } from "@/lib/utils";

type CategoryFilter = "all" | "user" | "role" | "security" | "content";

export function AuditLogTable({ logs }: { logs: AdminAuditLogItem[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi");
    return logs.filter((log) => {
      const meta = AUDIT_ACTION_META[log.action];
      if (category !== "all" && meta?.category !== category) return false;
      if (!needle) return true;
      return [log.actorName, log.targetLabel, meta?.label ?? log.action, JSON.stringify(log.details ?? {})]
        .join(" ")
        .toLocaleLowerCase("vi")
        .includes(needle);
    });
  }, [logs, query, category]);

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo người thực hiện, đối tượng, hành động..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-8 pl-9 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Xóa tìm kiếm"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: "Tất cả" },
              { id: "role", label: "Phân quyền" },
              { id: "security", label: "Bảo mật & Khóa" },
              { id: "user", label: "Tài khoản" },
              { id: "content", label: "Nội dung" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={cn(
                "h-8 rounded-lg border px-2.5 text-xs font-semibold transition",
                category === tab.id
                  ? "border-violet-300 bg-violet-50 text-violet-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Audit Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <History className="size-9 text-slate-300" />
            <p className="mt-2.5 text-sm font-bold text-slate-700">
              {logs.length === 0 ? "Chưa có nhật ký quản trị nào" : "Không tìm thấy nhật ký phù hợp"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Mọi thao tác đổi vai trò, khóa/mở khóa, xóa tài khoản và kiểm duyệt đều được lưu tự động tại đây.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3">Người thực hiện</th>
                  <th className="px-4 py-3">Hành động</th>
                  <th className="px-4 py-3">Đối tượng bị tác động</th>
                  <th className="px-4 py-3">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((log) => {
                  const meta = AUDIT_ACTION_META[log.action] ?? {
                    label: log.action,
                    badgeClass: "border-slate-200 bg-slate-100 text-slate-700",
                  };
                  const detailEntries = Object.entries(log.details ?? {}).filter(
                    ([, v]) => v !== undefined && v !== null && v !== "",
                  );

                  return (
                    <tr key={log.id} className="transition hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-500">
                        {log.createdAtLabel}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{log.actorName}</td>
                      <td className="px-4 py-3">
                        <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold", meta.badgeClass)}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">{log.targetLabel}</td>
                      <td className="px-4 py-3 text-slate-500">
                        {detailEntries.length === 0 ? (
                          <span className="text-slate-400">Thành công</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {detailEntries.map(([k, v]) => {
                              const labelMap: Record<string, string> = {
                                newRole: "Vai trò mới",
                                previousRole: "Vai trò cũ",
                                role: "Vai trò",
                                reason: "Lý do",
                                r2Cleaned: "Đã dọn tệp lưu trữ",
                                isActive: "Trạng thái hoạt động",
                                songTitle: "Bài hát",
                              };
                              const displayKey = labelMap[k] ?? k;
                              const displayVal =
                                v === true ? "Có" : v === false ? "Không" : String(v);
                              return (
                                <span
                                  key={k}
                                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-600"
                                >
                                  {displayKey}: <strong className="text-slate-900">{displayVal}</strong>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
