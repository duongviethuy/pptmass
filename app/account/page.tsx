import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import AccountDashboard from "@/components/account-dashboard";
import AppHeader from "@/components/app-header";
import { getAccountOverview } from "@/lib/account";

export const metadata: Metadata = {
  title: "Quản lý tài khoản & Tệp đã tải lên | Pptmass",
};

export default function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <div className="min-h-screen bg-[#f7f7f4] text-[#292331]">
      <AppHeader />
      <main>
        <Suspense fallback={<AccountSkeleton />}>
          <AccountLoader searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function AccountLoader({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await connection();
  const [params, overview] = await Promise.all([searchParams, getAccountOverview()]);

  if (!overview.profile) {
    redirect("/login");
  }

  const rawTab = typeof params.tab === "string" ? params.tab.trim() : "";
  const initialTab =
    rawTab === "presentation" || rawTab === "security" || rawTab === "files" ? rawTab : "profile";

  return (
    <AccountDashboard
      initialProfile={overview.profile}
      initialStats={overview.stats}
      initialFiles={overview.files}
      storageConfigured={overview.storageConfigured}
      profileTableMissing={overview.profileTableMissing}
      initialTab={initialTab}
    />
  );
}

function AccountSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mb-6 h-16 w-72 animate-pulse rounded-2xl bg-white" />
      <div className="grid gap-6 lg:grid-cols-[265px_minmax(0,1fr)]">
        <div className="h-64 animate-pulse rounded-2xl bg-white" />
        <div className="h-96 animate-pulse rounded-2xl bg-white" />
      </div>
    </div>
  );
}
