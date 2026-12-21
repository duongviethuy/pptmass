import type { Metadata } from "next";
import { Suspense } from "react";

import AppHeader from "@/components/app-header";
import SongForm from "@/components/song-form";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Tạo bài hát mới | PPTMass",
  description: "Thêm bài hát mới vào thư viện Pptmass.",
};

export default function NewSongPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <main>
        <Suspense fallback={<SongFormSkeleton />}>
          <NewSongSection />
        </Suspense>
      </main>
    </div>
  );
}

async function NewSongSection() {
  const user = await getCurrentUser();
  return <SongForm currentUserName={user?.name} />;
}

function SongFormSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="h-16 w-64 animate-pulse rounded-2xl bg-white" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_390px]">
        <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}
