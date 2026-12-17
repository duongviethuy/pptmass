import Link from "next/link";
import { Suspense } from "react";
import { Presentation } from "lucide-react";

import { AppHeaderNav } from "@/components/app-header-nav";
import UserMenu, { UserMenuSkeleton } from "@/components/user-menu";

/** Thanh điều hướng dùng chung cho các khu vực quản lý nội dung. */
export default function AppHeader({ wide = false }: { wide?: boolean }) {
  const maxWidth = wide ? "max-w-[1440px]" : "max-w-7xl";
  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-card/85 backdrop-blur-xl">
      <div className={`mx-auto flex min-h-16 ${maxWidth} items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-0 lg:px-8`}>
        <div className="flex min-w-0 items-center gap-3 lg:gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-violet-700 text-white shadow-md shadow-violet-200/70">
              <Presentation className="size-[18px]" />
            </span>
            <span className="text-lg font-extrabold tracking-[-0.04em] text-violet-950">pptmass</span>
          </Link>
          <AppHeaderNav />
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <Link
            href="/editor"
            className="ui-touch ui-interactive inline-flex h-11 items-center gap-1.5 rounded-xl bg-violet-700 px-3 text-xs font-extrabold text-white shadow-sm shadow-violet-200/70 hover:bg-violet-800 sm:h-9 sm:px-3.5"
          >
            <Presentation className="size-3.5" />
            <span className="hidden sm:inline">Soạn mới slide</span>
          </Link>
          <Suspense fallback={<UserMenuSkeleton variant="card" />}>
            <UserMenu variant="card" />
          </Suspense>
        </div>
      </div>
      {/* Mobile: hàng điều hướng cuộn ngang để tuyến nào cũng chuyển trang được */}
      <div className="border-t border-border/60 md:hidden">
        <div className={`mx-auto ${maxWidth} scrollbar-none px-2 py-1`}>
          <AppHeaderNav className="flex" />
        </div>
      </div>
    </header>
  );
}
