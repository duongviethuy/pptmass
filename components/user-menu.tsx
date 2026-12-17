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
          className="ui-touch ui-interactive inline-flex h-11 items-center rounded-xl px-3 text-xs font-bold text-slate-600 hover:bg-violet-50 hover:text-violet-800 sm:h-9 sm:text-[13px]"
        >
          Đăng nhập
        </Link>
        <Link
          href="/sign-up"
          className="ui-touch ui-interactive inline-flex h-11 items-center rounded-xl bg-violet-700 px-3.5 text-xs font-bold text-white shadow-sm shadow-violet-200/70 hover:bg-violet-800 sm:h-9 sm:text-[13px]"
        >
          Đăng ký
        </Link>
      </div>
    );
  }
  const initial = user.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div
      className={
        variant === "card"
          ? "flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2 py-1.5 shadow-[0_8px_20px_-16px_rgba(53,30,82,0.42)]"
          : "flex items-center gap-1.5 border-l border-slate-200/90 pl-2.5"
      }
    >
      <Link
        href="/account"
        title="Quản lý tài khoản & tệp đã tải lên"
        className="ui-interactive flex min-h-11 items-center gap-2 rounded-lg px-1.5 py-0.5 hover:bg-violet-50"
      >
        <span
          className={
            variant === "card"
              ? "flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-violet-100 text-sm font-bold text-violet-700"
              : "flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-100 text-sm font-bold text-violet-700"
          }
          aria-hidden
        >
          {user.avatarUrl ? (
            <img src={user.avatarUrl} alt={user.name} className="size-full object-cover" />
          ) : (
            initial
          )}
        </span>
        <span className="hidden max-w-40 flex-col leading-tight sm:flex">
          <span className="truncate text-sm font-bold text-slate-800">{user.name}</span>
          <span className="truncate text-[11px] text-slate-500">{user.email}</span>
        </span>
      </Link>
      <form action={signOut}>
        <button
          type="submit"
          className="ui-touch ui-interactive rounded-lg p-2 text-slate-500 hover:bg-violet-50 hover:text-violet-800"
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
          ? "h-11 w-44 animate-pulse rounded-xl border border-slate-200/90 bg-white"
          : "ml-1 size-8 animate-pulse rounded-full bg-violet-100"
      }
    />
  );
}
