"use client";

import { House, Layers3, Music2, Presentation } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", icon: House, exact: true },
  { href: "/slides", label: "Bài trình chiếu", icon: Presentation, exact: false },
  { href: "/sections", label: "Slide đã lưu", icon: Layers3, exact: false },
  { href: "/songs", label: "Thư viện bài hát", icon: Music2, exact: false },
] as const;

export function AppHeaderNav({ className }: { className?: string }) {
  return (
    <Suspense fallback={null}>
      <ActiveAppHeaderNav className={className} />
    </Suspense>
  );
}

function ActiveAppHeaderNav({ className }: { className?: string }) {
  const pathname = usePathname() ?? "";

  return (
    <nav aria-label="Điều hướng chính" className={cn("grid grid-cols-4 items-stretch gap-1 md:flex md:items-center", className?.replace("flex", "") ?? "hidden md:flex")}>
      {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "ui-touch inline-flex shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-[10px] font-bold whitespace-nowrap transition-colors md:h-auto md:min-h-0 md:min-w-0 md:flex-row md:gap-2 md:px-3 md:py-1.5 md:text-xs lg:text-[13px]",
              active
                ? "bg-violet-100/90 text-violet-800"
                : "text-slate-600 hover:bg-violet-50/80 hover:text-violet-800",
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
