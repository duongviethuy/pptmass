import { ArrowLeft, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import AdminDashboard from "@/components/admin-dashboard";
import AppHeader from "@/components/app-header";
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
    <div className="min-h-screen bg-[#f7f7f4] text-[#292331]">
      <AppHeader />
      <main>
        <Suspense fallback={<AdminSkeleton />}>
          <AdminLoader searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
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
      <div className="mx-auto max-w-xl px-5 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-2xs">
          <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
            <ShieldAlert className="size-6" />
          </span>
          <h1 className="mt-4 text-lg font-extrabold text-slate-950">Không có quyền truy cập trang Quản trị</h1>
          <p className="mt-1.5 text-xs leading-5 text-slate-500">
            Trang này chỉ dành riêng cho tài khoản <strong>Admin</strong> hoặc <strong>Quản trị viên</strong>. Tài khoản{" "}
            <strong className="text-slate-700">{overview.currentUserEmail}</strong> hiện đang ở quyền Thành viên thường.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-violet-700"
            >
              <ArrowLeft className="size-3.5" /> Quay lại trang chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const rawTab = typeof params.tab === "string" ? params.tab.trim() : "";
  const initialTab =
    rawTab === "prayers" || rawTab === "moderation" || (overview.viewerRole === "admin" && (rawTab === "users" || rawTab === "audit"))
      ? rawTab
      : undefined;

  return (
    <AdminDashboard
      viewerRole={overview.viewerRole}
      initialTab={initialTab}
      currentAdminId={overview.currentAdminId}
      currentAdminName={overview.currentAdminName}
      initialUsers={overview.users}
      initialPrayers={overview.prayers}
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
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mb-6 h-14 w-64 animate-pulse rounded-xl bg-white" />
      <div className="mb-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 animate-pulse rounded-xl bg-white" />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-xl bg-white" />
    </div>
  );
}
