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
  title: "Slide nhỏ đã lưu | Pptmass",
  description: "Xem trước và chỉnh sửa từng slide nhỏ đã lưu để dùng trong các bài trình chiếu.",
};

export default function SectionsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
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
    <div className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="skeleton h-16 w-80 rounded-xl" />
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="skeleton h-24 rounded-2xl border border-slate-200" />
        ))}
      </div>
    </div>
  );
}
