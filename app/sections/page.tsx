import type { Metadata } from "next";
import { Suspense } from "react";

import AppHeader from "@/components/app-header";
import SavedSectionStudio, { type SavedSectionWithLabel } from "@/components/saved-section-studio";
import { getCurrentUser } from "@/lib/auth";
import { formatDateTimeVi } from "@/lib/format";
import { listPrayers } from "@/lib/prayers";
import { listSavedSections } from "@/lib/saved-sections";
import { listSongs } from "@/lib/songs";

export const metadata: Metadata = {
  title: "Mẫu đã lưu | Pptmass",
  description: "Soạn sẵn và quản lý các mẫu slide dùng nhiều lần cho các Thánh lễ.",
};

export default function SectionsPage() {
  return (
    <div className="min-h-screen bg-[#f7f7f4] text-[#292331]">
      <AppHeader wide />
      <main>
        <Suspense fallback={<SectionsSkeleton />}>
          <SectionsLoader />
        </Suspense>
      </main>
    </div>
  );
}

async function SectionsLoader() {
  const [user, { sections, tableMissing }, { songs }, { prayers }] = await Promise.all([
    getCurrentUser(),
    listSavedSections(200),
    listSongs(200),
    listPrayers(200),
  ]);

  const items: SavedSectionWithLabel[] = sections.map((item) => ({
    ...item,
    updatedAtLabel: formatDateTimeVi(item.updatedAt),
  }));

  return (
    <SavedSectionStudio
      initialSections={items}
      songs={songs}
      prayers={prayers}
      currentUserId={user?.id}
      isLoggedIn={Boolean(user)}
      tableMissing={tableMissing}
      defaultAspectRatio={user?.defaultAspectRatio}
      defaultSlidePadding={user?.defaultSlidePadding}
    />
  );
}

function SectionsSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="h-16 w-80 animate-pulse rounded-xl bg-white" />
      <div className="mt-6 grid gap-5 lg:grid-cols-[265px_minmax(0,1fr)]">
        <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="h-[540px] animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}
