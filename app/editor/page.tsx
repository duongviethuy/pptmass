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
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      {/* Header cố định 64px */}
      <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4">
        <div className="flex items-center gap-3">
          <div className="skeleton h-8 w-28 rounded-lg" />
          <div className="skeleton h-8 w-44 rounded-lg" />
        </div>
        <div className="flex items-center gap-2">
          <div className="skeleton hidden h-8 w-24 rounded-lg sm:block" />
          <div className="skeleton h-9 w-24 rounded-lg" />
          <div className="skeleton h-9 w-16 rounded-lg" />
          <div className="skeleton hidden h-9 w-24 rounded-lg sm:block" />
          <div className="skeleton h-10 w-36 rounded-full" />
        </div>
      </div>

      {/* Fixed 3-column Workspace: Trình tự | Canvas + Filmstrip ngang | Inspector */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[224px_minmax(0,1fr)_336px] xl:grid-cols-[240px_minmax(0,1fr)_360px]">
        {/* Cột trái: Trình tự */}
        <div className="hidden min-h-0 flex-col border-r border-slate-200 bg-slate-50/75 p-3 lg:flex">
          <div className="flex items-center justify-between">
            <div className="skeleton h-7 w-24 rounded-lg" />
            <div className="skeleton size-8 rounded-lg" />
          </div>
          <div className="mt-3 space-y-2">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="skeleton h-12 rounded-xl" />
            ))}
            <div className="skeleton h-10 rounded-xl" />
          </div>
        </div>

        {/* Vùng giữa: Header bar + Canvas auto-fit + Dải slide ngang ở đáy */}
        <div className="flex min-h-0 flex-col bg-slate-100/75">
          <div className="flex h-11 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4">
            <div className="skeleton h-5 w-40 rounded-lg" />
            <div className="skeleton h-7 w-36 rounded-lg" />
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-6">
            <div className="skeleton aspect-video w-full max-w-[720px] rounded-2xl shadow-sm" />
          </div>
          <div className="flex h-[192px] shrink-0 flex-col border-t border-slate-200/90 bg-white px-3 py-2.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="skeleton h-5 w-32 rounded-md" />
              <div className="skeleton h-7 w-24 rounded-lg" />
            </div>
            <div className="flex items-center gap-2.5 overflow-hidden">
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="skeleton aspect-video w-[136px] shrink-0 rounded-xl" />
              ))}
            </div>
          </div>
        </div>

        {/* Cột phải: Inspector với thanh 3 tab ở đầu */}
        <div className="hidden min-h-0 flex-col border-l border-slate-200 bg-white lg:flex">
          <div className="border-b border-slate-200/80 bg-slate-50/80 p-2">
            <div className="grid grid-cols-3 gap-1">
              <div className="skeleton h-8 rounded-lg" />
              <div className="skeleton h-8 rounded-lg" />
              <div className="skeleton h-8 rounded-lg" />
            </div>
          </div>
          <div className="space-y-4 p-4">
            <div className="skeleton h-10 rounded-xl" />
            <div className="skeleton h-10 rounded-xl" />
            <div className="grid grid-cols-2 gap-2">
              <div className="skeleton h-10 rounded-xl" />
              <div className="skeleton h-10 rounded-xl" />
            </div>
            <div className="skeleton h-10 rounded-xl" />
            <div className="skeleton h-10 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
