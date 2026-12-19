import type { Metadata } from "next";
import { Suspense } from "react";

import AppHeader from "@/components/app-header";
import SongLibrary, { type SongWithLabels } from "@/components/song-library";
import { getCurrentUser, isModeratorOrAdmin } from "@/lib/auth";
import { formatDateTimeVi } from "@/lib/format";
import { listSongs } from "@/lib/songs";

export const metadata: Metadata = {
  title: "Thư viện bài hát | Pptmass",
  description: "Quản lý bài hát của bạn và các bài hát công khai.",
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
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="skeleton h-16 w-72 rounded-2xl" />
      <div className="mt-6 flex items-start gap-5">
        <div className="skeleton hidden h-80 w-56 shrink-0 rounded-2xl border border-slate-200 lg:block" />
        <div className="skeleton h-[520px] min-w-0 flex-1 rounded-2xl border border-slate-200" />
      </div>
    </div>
  );
}
