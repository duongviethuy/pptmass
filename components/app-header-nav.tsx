"use client";

import { House, FileText, Image as ImageIcon, Layers3, Music2, Presentation } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", icon: House, exact: true },
  { href: "/slides", label: "Bài trình chiếu", icon: Presentation, exact: false },
  { href: "/sections", label: "Slide nhỏ đã lưu", icon: Layers3, exact: false },
  { href: "/songs", label: "Thư viện bài hát", icon: Music2, exact: false },
  { href: "/images", label: "Kho ảnh", icon: ImageIcon, exact: false },
  { href: "/editor", label: "Soạn bài", icon: FileText, exact: false },
] as const;

type AppHeaderNavProps = {
  className?: string;
  omitHref?: readonly (typeof NAV_ITEMS)[number]["href"][];
};

export function AppHeaderNav({ className, omitHref }: AppHeaderNavProps) {
  return (
    <Suspense fallback={null}>
      <ActiveAppHeaderNav className={className} omitHref={omitHref} />
    </Suspense>
  );
}

function ActiveAppHeaderNav({ className, omitHref }: AppHeaderNavProps) {
  const pathname = usePathname() ?? "";
  const items = NAV_ITEMS.filter((item) => !omitHref?.includes(item.href));
  const activeLinkRef = useRef<HTMLAnchorElement>(null);
  const isMobileStrip = className === "flex";

  useEffect(() => {
    if (!isMobileStrip) return;
    const el = activeLinkRef.current;
    if (!el) return;
    el.scrollIntoView({ inline: "center", block: "nearest", behavior: "auto" });
  }, [isMobileStrip, pathname]);

  const navContent = (
    <nav
      aria-label="Điều hướng chính"
      className={cn(
        "items-center gap-0.5",
        isMobileStrip
          ? "flex overflow-x-auto scrollbar-none px-1 pr-6"
          : "hidden min-w-0 lg:flex",
      )}
    >
      {items.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            ref={active ? activeLinkRef : undefined}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "ui-touch ui-interactive inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold whitespace-nowrap xl:text-[13px]",
              active
                ? "bg-violet-50 text-violet-700"
                : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );

  if (!isMobileStrip) return navContent;

  return (
    <div className="relative">
      {navContent}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-white via-white/80 to-transparent"
      />
    </div>
  );
}
