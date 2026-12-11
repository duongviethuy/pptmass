"use client";

import { House, Layers3, Music2, Presentation } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", icon: House, exact: true },
  { href: "/slides", label: "Bài trình chiếu", icon: Presentation, exact: false },
  { href: "/sections", label: "Mẫu đã lưu", icon: Layers3, exact: false },
  { href: "/songs", label: "Thư viện bài hát", icon: Music2, exact: false },
] as const;

export function AppHeaderNav() {
  const pathname = usePathname() ?? "";

  return (
    <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 md:flex">
      {NAV_ITEMS.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold transition lg:text-[13px]",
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
