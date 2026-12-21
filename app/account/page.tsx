import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import AccountDashboard from "@/components/account-dashboard";
import AppHeader from "@/components/app-header";
import { getAccountOverview } from "@/lib/account";

export const metadata: Metadata = {
  title: "Quản lý tài khoản & Tệp đã tải lên | PPTMass",
};

export default function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground">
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
      initialQuota={overview.quota}
      initialFiles={overview.files}
      storageConfigured={overview.storageConfigured}
      profileTableMissing={overview.profileTableMissing}
      initialTab={initialTab}
    />
  );
}

function AccountSkeleton() {
  return (
    <div className="ui-page-shell">
      <div className="skeleton mb-6 h-16 w-72 rounded-2xl" />
      <div className="grid gap-6 lg:grid-cols-[265px_minmax(0,1fr)]">
        <div className="skeleton h-64 rounded-2xl" />
        <div className="skeleton h-96 rounded-2xl" />
      </div>
    </div>
  );
}
