import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";

import { AppHeaderNav } from "@/components/app-header-nav";
import { NavbarBrand } from "@/components/navigation/navbar-brand";
import UserMenu, { UserMenuSkeleton } from "@/components/user-menu";

const HEADER_MAX_WIDTH = "max-w-[1320px]";

/** Thanh điều hướng dùng chung cho các khu vực quản lý nội dung (Dashboard). */
export default function AppHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-xl">
      <div
        className={`mx-auto flex h-[58px] ${HEADER_MAX_WIDTH} items-center gap-2 px-3 sm:px-6 lg:gap-3 lg:px-8`}
      >
        <NavbarBrand />
        <span className="hidden h-7 w-px shrink-0 bg-slate-200 xl:block" aria-hidden />
        <div className="min-w-0 flex-1">
          <AppHeaderNav omitHref={["/editor"]} />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/editor"
            title="Soạn bài trình chiếu mới"
            className="ui-touch ui-interactive inline-flex h-11 items-center gap-1.5 rounded-xl bg-violet-700 px-3 text-xs font-bold text-white shadow-sm shadow-violet-200/70 hover:bg-violet-800 active:bg-violet-900 sm:h-10 sm:px-3 xl:px-3.5"
          >
            <Plus className="size-4 shrink-0" />
            <span className="sm:hidden">Soạn bài</span>
            <span className="hidden sm:inline xl:hidden">Soạn bài mới</span>
            <span className="hidden xl:inline">Soạn bài trình chiếu mới</span>
          </Link>
          <Suspense fallback={<UserMenuSkeleton variant="card" />}>
            <UserMenu variant="card" />
          </Suspense>
        </div>
      </div>

      {/* Tablet/Mobile: hàng điều hướng cuộn ngang, không gây overflow toàn trang */}
      <div className="border-t border-slate-200/70 lg:hidden">
        <div className={`mx-auto ${HEADER_MAX_WIDTH} scrollbar-none overflow-hidden px-2 py-1`}>
          <AppHeaderNav className="flex" omitHref={["/editor"]} />
        </div>
      </div>
    </header>
  );
}
