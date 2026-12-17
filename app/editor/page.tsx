import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import MassEditor from "@/components/mass-editor";
import UserMenu, { UserMenuSkeleton } from "@/components/user-menu";
import { getCurrentUser } from "@/lib/auth";
import { listPrayers } from "@/lib/prayers";
import { listSavedSections } from "@/lib/saved-sections";
import { getMySlideById } from "@/lib/slides";
import { listSongs } from "@/lib/songs";

export const metadata: Metadata = { title: "Soạn bài trình chiếu | Pptmass" };

export default function EditorPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <EditorLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function EditorLoader({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const requestedSlideId = typeof params.id === "string" ? params.id.trim() : "";

  const [user, { songs }, { prayers }, { sections: savedSections }, loadedSlide] =
    await Promise.all([
      getCurrentUser(),
      listSongs(200),
      listPrayers(200),
      listSavedSections(200),
      requestedSlideId ? getMySlideById(requestedSlideId) : Promise.resolve({ slide: null, tableMissing: false }),
    ]);

  const todayVi = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

  return (
    <MassEditor
      key={loadedSlide.slide?.id ?? "new-draft"}
      initialMass={loadedSlide.slide}
      initialSongs={songs}
      initialPrayers={prayers}
      initialSavedSections={savedSections}
      currentUser={user}
      defaultDate={todayVi}
      userMenu={
        <Suspense fallback={<UserMenuSkeleton variant="card" />}>
          <UserMenu variant="card" />
        </Suspense>
      }
    />
  );
}

function EditorSkeleton() {
  return (
    <div className="min-h-screen bg-background">
      <div className="skeleton h-16 border-b border-slate-200" />
      <div className="grid min-h-[calc(100vh-64px)] grid-cols-1 lg:grid-cols-[220px_208px_minmax(0,1fr)_56px]">
        <div className="hidden border-r border-violet-100 bg-slate-50 p-3 lg:block">
          <div className="skeleton h-8 rounded-xl" />
          <div className="mt-3 space-y-2">{Array.from({ length: 8 }, (_, index) => <div key={index} className="skeleton h-12 rounded-xl" />)}</div>
        </div>
        <div className="hidden border-r border-violet-100 bg-white p-3 lg:block">
          <div className="skeleton h-8 rounded-xl" />
          <div className="mt-3 space-y-2">{Array.from({ length: 6 }, (_, index) => <div key={index} className="skeleton h-14 rounded-xl" />)}</div>
        </div>
        <div className="p-4 sm:p-6">
          <div className="skeleton mx-auto aspect-video max-h-[78vh] max-w-[900px] rounded-2xl" />
        </div>
        <div className="hidden border-l border-slate-200 bg-slate-50 p-2 lg:block">
          <div className="skeleton mx-auto size-10 rounded-xl" />
          <div className="skeleton mx-auto mt-2 size-10 rounded-xl" />
          <div className="skeleton mx-auto mt-2 size-10 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
