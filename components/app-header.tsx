import Link from "next/link";
import { Suspense } from "react";
import { Presentation } from "lucide-react";

import { AppHeaderNav } from "@/components/app-header-nav";
import UserMenu, { UserMenuSkeleton } from "@/components/user-menu";

/** Thanh điều hướng dùng chung cho các khu vực quản lý nội dung. */
export default function AppHeader({ wide = false }: { wide?: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#eae5ed]/90 bg-[#fbfbf9]/95 backdrop-blur-xl">
      <div
        className={`mx-auto flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 ${
          wide ? "max-w-[1440px]" : "max-w-7xl"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3 lg:gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-lg bg-violet-700 text-white shadow-md shadow-violet-200/70">
              <Presentation className="size-[18px]" />
            </span>
            <span className="text-lg font-extrabold tracking-[-0.04em] text-violet-950">pptmass</span>
          </Link>
          <AppHeaderNav />
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            href="/editor"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-700 px-3.5 text-xs font-extrabold text-white shadow-sm shadow-violet-200/70 transition hover:bg-violet-800"
          >
            <Presentation className="size-3.5" />
            <span className="hidden sm:inline">Soạn mới</span>
          </Link>
          <Suspense fallback={<UserMenuSkeleton variant="card" />}>
            <UserMenu variant="card" />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
