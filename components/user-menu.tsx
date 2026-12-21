import Link from "next/link";

import { AccountDropdown } from "@/components/account-dropdown";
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

  return (
    <AccountDropdown
      name={user.name}
      email={user.email}
      role={user.role}
      avatarUrl={user.avatarUrl}
      variant={variant}
    />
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
