import type { Metadata } from "next";
import { Suspense } from "react";

import AppHeader from "@/components/app-header";
import SlideManager, { type SavedSlideWithLabels } from "@/components/slide-manager";
import { getCurrentUser } from "@/lib/auth";
import { formatDateTimeVi } from "@/lib/format";
import { listMySlides } from "@/lib/slides";

export const metadata: Metadata = {
  title: "Bài trình chiếu | PPTMass",
};

export default function SlidesPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <Suspense fallback={<SlidesSkeleton />}>
        <SlidesLoader />
      </Suspense>
    </div>
  );
}

async function SlidesLoader() {
  const [user, { slides, tableMissing }] = await Promise.all([getCurrentUser(), listMySlides(200)]);

  const slidesWithLabels: SavedSlideWithLabels[] = slides.map((slide) => ({
    ...slide,
    createdAtLabel: formatDateTimeVi(slide.createdAt),
    updatedAtLabel: formatDateTimeVi(slide.updatedAt),
  }));

  return (
    <SlideManager
      initialSlides={slidesWithLabels}
      isLoggedIn={Boolean(user)}
      tableMissing={tableMissing}
    />
  );
}

function SlidesSkeleton() {
  return (
    <div className="ui-page-shell">
      <div className="skeleton mb-6 h-16 w-72 rounded-2xl" />
      <div className="skeleton mb-6 h-16 rounded-2xl" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="skeleton h-64 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
