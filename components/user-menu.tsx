import { LogOut } from "lucide-react";
import Link from "next/link";

import { signOut } from "@/app/auth/actions";
import { getCurrentUser } from "@/lib/auth";

/** Server Component: đọc người dùng hiện tại (phụ thuộc request) — cần đặt trong <Suspense>. */
export default async function UserMenu({ variant = "inline" }: { variant?: "inline" | "card" }) {
  const user = await getCurrentUser();
  if (!user) return null;
  const initial = user.name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div
      className={
        variant === "card"
          ? "flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-2 py-1.5 shadow-2xs"
          : "flex items-center gap-1.5 border-l border-slate-200 pl-2.5"
      }
    >
      <Link
        href="/account"
        title="Quản lý tài khoản & tệp đã tải lên"
        className="flex items-center gap-2 rounded-lg px-1.5 py-0.5 transition hover:bg-slate-100/80"
      >
        <span
          className={
            variant === "card"
              ? "flex size-8 items-center justify-center rounded-lg bg-violet-100 text-sm font-bold text-violet-700"
              : "flex size-8 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-700"
          }
          aria-hidden
        >
          {initial}
        </span>
        <span className="hidden max-w-40 flex-col leading-tight sm:flex">
          <span className="truncate text-sm font-semibold text-slate-800">{user.name}</span>
          <span className="truncate text-[11px] text-slate-400">{user.email}</span>
        </span>
      </Link>
      <form action={signOut}>
        <button type="submit" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800" aria-label="Đăng xuất" title="Đăng xuất">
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
          ? "h-11 w-44 animate-pulse rounded-xl border border-slate-200/80 bg-white"
          : "ml-1 size-8 animate-pulse rounded-full bg-slate-100"
      }
    />
  );
}
