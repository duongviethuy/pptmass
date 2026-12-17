import type { Metadata } from "next";
import { Suspense } from "react";

import AppHeader from "@/components/app-header";
import SongLibrary, { type SongWithLabels } from "@/components/song-library";
import { getCurrentUser, isModeratorOrAdmin } from "@/lib/auth";
import { formatDateTimeVi } from "@/lib/format";
import { listSongs } from "@/lib/songs";

export const metadata: Metadata = {
  title: "Thư viện bài hát | Pptmass",
  description: "Quản lý và tra cứu các bài hát của bạn và bài hát công khai.",
};

export default function SongsPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <main>
        <Suspense fallback={<SongLibrarySkeleton />}>
          <SongLibrarySection searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function SongLibrarySection({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const [params, user, { songs, tableMissing }] = await Promise.all([
    searchParams,
    getCurrentUser(),
    listSongs(200),
  ]);
  const canModerate = await isModeratorOrAdmin(user?.id);
  const initialSelectedSongId = typeof params.id === "string" ? params.id.trim() : undefined;

  const songsWithLabels: SongWithLabels[] = songs.map((song) => ({
    ...song,
    createdAtLabel: formatDateTimeVi(song.createdAt),
    updatedAtLabel: formatDateTimeVi(song.updatedAt),
  }));

  return (
    <SongLibrary
      songs={songsWithLabels}
      currentUserId={user?.id}
      canModerate={canModerate}
      tableMissing={tableMissing}
      initialSelectedSongId={initialSelectedSongId}
    />
  );
}

function SongLibrarySkeleton() {
  return (
    <div className="ui-page-shell">
      <div className="skeleton h-16 w-64 rounded-2xl" />
      <div className="skeleton mt-6 h-24 rounded-2xl border border-slate-200" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="skeleton h-32 rounded-2xl border border-slate-200" />
          ))}
        </div>
        <div className="skeleton h-96 rounded-2xl border border-slate-200" />
      </div>
    </div>
  );
}
