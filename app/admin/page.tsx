import { ArrowLeft, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import AdminDashboard, { type LegacyOrModernAdminTab } from "@/components/admin-dashboard";
import { getAdminOverview } from "@/lib/admin";

export const metadata: Metadata = {
  title: "Trung tâm Quản trị (Admin) | Pptmass",
};

export default function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <main className="min-h-dvh bg-slate-50 text-slate-900">
      <Suspense fallback={<AdminSkeleton />}>
        <AdminLoader searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AdminLoader({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await connection();
  const [params, overview] = await Promise.all([searchParams, getAdminOverview()]);

  if (overview.status === "unauthenticated") {
    redirect("/login");
  }

  if (overview.status === "forbidden") {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-5 py-16">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-lg">
          <span className="mx-auto flex size-12 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600">
            <ShieldAlert className="size-6" />
          </span>
          <h1 className="mt-4 text-lg font-extrabold text-slate-900">Không có quyền truy cập trang Quản trị</h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Trung tâm quản trị chỉ dành riêng cho tài khoản <strong className="text-slate-900">Admin</strong> hoặc{" "}
            <strong className="text-slate-900">Quản trị viên</strong>. Tài khoản{" "}
            <strong className="font-mono text-slate-900">{overview.currentUserEmail}</strong> hiện đang ở vai trò Thành viên.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-700 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-violet-800"
            >
              <ArrowLeft className="size-3.5" /> Quay lại trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const rawTab = typeof params.tab === "string" ? params.tab.trim() : "";
  const allowedTabs: LegacyOrModernAdminTab[] =
    overview.viewerRole === "admin"
      ? ["overview", "users", "roles", "moderation", "audit"]
      : ["roles", "moderation"];

  const initialTab = allowedTabs.includes(rawTab as LegacyOrModernAdminTab)
    ? (rawTab as LegacyOrModernAdminTab)
    : undefined;

  return (
    <AdminDashboard
      viewerRole={overview.viewerRole}
      initialTab={initialTab}
      currentAdminId={overview.currentAdminId}
      currentAdminName={overview.currentAdminName}
      initialUsers={overview.users}
      initialPublicSongs={overview.publicSongs}
      initialAuditLogs={overview.auditLogs}
      initialStats={overview.stats}
      rpcMissing={overview.rpcMissing}
      storageConfigured={overview.storageConfigured}
      serviceRoleConfigured={overview.serviceRoleConfigured}
    />
  );
}

function AdminSkeleton() {
  return (
    <div className="flex min-h-dvh bg-slate-50">
      <div className="hidden w-60 shrink-0 border-r border-slate-200 bg-white p-4 lg:block">
        <div className="h-10 w-40 animate-pulse rounded-xl bg-slate-200/80" />
        <div className="mt-6 space-y-2.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-9 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      </div>
      <div className="flex-1 p-6">
        <div className="mb-6 h-10 w-64 animate-pulse rounded-xl bg-slate-200/80" />
        <div className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}
