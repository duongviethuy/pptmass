/* eslint-disable @next/next/no-img-element -- user avatar URL is hosted on external Bunny CDN storage. */
import { LogOut } from "lucide-react";
import Link from "next/link";

import { signOut } from "@/app/auth/actions";
import { getCurrentUser } from "@/lib/auth";

/** Server Component: đọc người dùng hiện tại (phụ thuộc request) — cần đặt trong <Suspense>. */
export default async function UserMenu({ variant = "inline" }: { variant?: "inline" | "card" }) {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="flex items-center gap-1.5">
        <Link
          href="/login"
          className="ui-touch ui-interactive inline-flex h-11 items-center rounded-xl px-3 text-xs font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:h-10 sm:text-[13px]"
        >
          Đăng nhập
        </Link>
        <Link
          href="/sign-up"
          className="ui-touch ui-interactive inline-flex h-11 items-center rounded-xl bg-violet-700 px-3.5 text-xs font-bold text-white shadow-sm shadow-violet-200/70 hover:bg-violet-800 sm:h-10 sm:text-[13px]"
        >
          Đăng ký
        </Link>
      </div>
    );
  }

  const initial = user.name.trim().charAt(0).toUpperCase() || "?";
  const profileContainerClass =
    variant === "card"
      ? "flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white p-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      : "flex items-center gap-1";

  return (
    <div className={profileContainerClass}>
      <Link
        href="/account"
        title="Quản lý tài khoản & tệp đã tải lên"
        className="ui-interactive flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-slate-100/80"
      >
        <span
          className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-100 text-sm font-bold text-violet-700 ring-1 ring-violet-100"
          aria-hidden
        >
          {user.avatarUrl ? (
            <img src={user.avatarUrl} alt={user.name} className="size-full object-cover" />
          ) : (
            initial
          )}
        </span>
        <span className="hidden min-w-0 flex-col leading-tight xl:flex">
          <span className="max-w-[130px] truncate text-[13px] font-bold text-slate-800">{user.name}</span>
          <span className="max-w-[140px] truncate text-[11px] text-slate-500">{user.email}</span>
        </span>
      </Link>
      <form action={signOut} className="shrink-0">
        <button
          type="submit"
          className="ui-touch ui-interactive inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          aria-label="Đăng xuất"
          title="Đăng xuất"
        >
          <LogOut className="size-4" />
        </button>
      </form>
    </div>
  );
}

export function UserMenuSkeleton({ variant = "inline" }: { variant?: "inline" | "card" }) {
  return (
    <div
      className={
        variant === "card"
          ? "h-11 w-[92px] animate-pulse rounded-xl border border-slate-200/80 bg-white xl:w-56"
          : "ml-1 size-9 animate-pulse rounded-full bg-violet-100"
      }
    />
  );
}
