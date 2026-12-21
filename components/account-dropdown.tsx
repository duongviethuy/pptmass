"use client";

/* eslint-disable @next/next/no-img-element -- user avatar URL is hosted on external Cloudflare R2 storage. */
import { ArrowUpRight, ChevronDown, Crown, LogOut, Settings, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { signOut } from "@/app/auth/actions";
import type { UserRole } from "@/lib/auth";
import { cn } from "@/lib/utils";

type AccountDropdownProps = {
  name: string;
  email: string;
  role?: UserRole;
  avatarUrl?: string;
  variant?: "inline" | "card";
};

const ACCOUNT_LINKS = [
  { href: "/account?tab=profile", label: "Hồ sơ cá nhân", icon: UserRound },
  { href: "/account?tab=security", label: "Quản lý tài khoản", icon: Settings },
] as const;

const MENU_WIDTH_PX = 288;
const VIEWPORT_MARGIN_PX = 12;

/**
 * Compact Account Dropdown phong cách Modern SaaS:
 * - Trigger gọn gồm Avatar tròn + Tên + ChevronDown, thẳng hàng tuyệt đối với nút tạo bài mới và không làm phình Navbar.
 * - Khi mở menu: tài khoản `admin` / `moderator` có huy hiệu vai trò và lối vào nổi bật "Trung tâm quản trị" (`/admin`).
 * - Dropdown căn phải theo cạnh phải trigger (`align="end"`), rộng 288px.
 */
export function AccountDropdown({
  name,
  email,
  role = "member",
  avatarUrl,
  variant = "inline",
}: AccountDropdownProps) {
  const isAdmin = role === "admin";
  const isModerator = role === "moderator";
  const hasAdminAccess = isAdmin || isModerator;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const initial = name.trim().charAt(0).toUpperCase() || "?";

  const computeCoords = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const rawLeft = rect.right - MENU_WIDTH_PX;
    const maxLeft = Math.max(VIEWPORT_MARGIN_PX, window.innerWidth - MENU_WIDTH_PX - VIEWPORT_MARGIN_PX);
    const left = Math.min(maxLeft, Math.max(VIEWPORT_MARGIN_PX, rawLeft));
    const top = Math.min(window.innerHeight - 16, rect.bottom + 8);
    return { top, left };
  }, []);

  const closeMenu = useCallback((returnFocus = false) => {
    setVisible(false);
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setMounted(false);
      closeTimerRef.current = null;
    }, 150);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const openMenu = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    const nextCoords = computeCoords();
    if (!nextCoords) return;
    setCoords(nextCoords);
    setMounted(true);
    window.requestAnimationFrame(() => {
      setVisible(true);
    });
  }, [computeCoords]);

  const toggleMenu = () => {
    if (visible) {
      closeMenu(false);
    } else {
      openMenu();
    }
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!mounted) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      closeMenu(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
        return;
      }

      if (!menuRef.current) return;
      const items = Array.from(
        menuRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)'),
      );
      if (items.length === 0) return;
      const currentIdx = items.indexOf(document.activeElement as HTMLElement);

      if (event.key === "ArrowDown") {
        event.preventDefault();
        items[(currentIdx + 1) % items.length]?.focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        items[(currentIdx - 1 + items.length) % items.length]?.focus();
      } else if (event.key === "Home") {
        event.preventDefault();
        items[0]?.focus();
      } else if (event.key === "End") {
        event.preventDefault();
        items[items.length - 1]?.focus();
      }
    };

    const handleReposition = () => {
      const next = computeCoords();
      if (next) setCoords(next);
    };

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [mounted, closeMenu, computeCoords]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        aria-haspopup="menu"
        aria-expanded={visible}
        aria-label={`Tài khoản ${name}`}
        className={cn(
          "group box-border inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border pl-[3px] pr-2 text-left transition outline-none focus-visible:ring-2 focus-visible:ring-violet-500/40 focus-visible:ring-offset-1 sm:h-10 md:gap-2 md:pr-2.5",
          variant === "card"
            ? "border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 hover:bg-slate-50/80"
            : "border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/80",
          visible && "border-violet-300 bg-violet-50/60",
        )}
      >
        <span
          className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-100 text-xs font-semibold text-violet-700 sm:size-8"
          aria-hidden
        >
          {avatarUrl ? (
            <img src={avatarUrl} alt={name} className="size-full object-cover" />
          ) : (
            initial
          )}
        </span>
        <span className="hidden max-w-[136px] truncate text-sm leading-none font-semibold text-slate-800 md:inline">
          {name}
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:text-slate-600",
            visible && "rotate-180 text-violet-600",
          )}
          aria-hidden
        />
      </button>

      {mounted &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Menu tài khoản"
            style={{ top: coords.top, left: coords.left, width: MENU_WIDTH_PX }}
            className={cn(
              "fixed z-[100] origin-top-right overflow-hidden rounded-[18px] border border-slate-200/90 bg-white p-2 shadow-[0_14px_34px_-10px_rgba(15,23,42,0.14),0_4px_12px_-4px_rgba(15,23,42,0.06)] transition-[opacity,transform] duration-150 ease-out",
              visible ? "translate-y-0 scale-100 opacity-100" : "-translate-y-1 scale-[0.97] opacity-0",
            )}
          >
            {/* Header gọn: Avatar 40px + Tên + huy hiệu quyền (nếu là Admin/Moderator) + Email */}
            <div className="flex items-center gap-3 rounded-xl p-3">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-semibold",
                  isAdmin
                    ? "bg-slate-900 text-amber-300 ring-2 ring-amber-400/80"
                    : isModerator
                      ? "bg-violet-100 text-violet-700 ring-2 ring-violet-400/70"
                      : "bg-violet-100 text-violet-700 ring-1 ring-violet-200/60",
                )}
                aria-hidden
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt={name} className="size-full object-cover" />
                ) : (
                  initial
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-semibold text-slate-900">{name}</p>
                  {isAdmin && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      <Crown className="size-2.5" aria-hidden />
                      Admin
                    </span>
                  )}
                  {isModerator && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">
                      <ShieldCheck className="size-2.5" aria-hidden />
                      Kiểm duyệt
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">{email}</p>
              </div>
            </div>

            {hasAdminAccess && (
              <>
                <div role="separator" className="my-1.5 border-t border-slate-200/80" />
                <Link
                  href="/admin"
                  role="menuitem"
                  onClick={() => closeMenu(false)}
                  className={cn(
                    "group/admin flex h-[44px] w-full items-center justify-between gap-2.5 rounded-xl px-3 text-sm font-semibold outline-none transition",
                    isAdmin
                      ? "bg-slate-900 text-white hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-amber-400/50"
                      : "bg-violet-50 text-violet-800 hover:bg-violet-100/90 focus-visible:ring-2 focus-visible:ring-violet-400/50",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {isAdmin ? (
                      <Crown className="size-[18px] shrink-0 text-amber-400" aria-hidden />
                    ) : (
                      <ShieldCheck className="size-[18px] shrink-0 text-violet-600" aria-hidden />
                    )}
                    <span className="truncate">Trung tâm quản trị</span>
                  </span>
                  <ArrowUpRight
                    className={cn(
                      "size-4 shrink-0 transition-transform duration-150 group-hover/admin:translate-x-0.5 group-hover/admin:-translate-y-0.5",
                      isAdmin ? "text-amber-300/80" : "text-violet-500",
                    )}
                    aria-hidden
                  />
                </Link>
              </>
            )}

            <div role="separator" className="my-1.5 border-t border-slate-200/80" />

            {/* 2 mục chính */}
            <div className="space-y-0.5">
              {ACCOUNT_LINKS.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  role="menuitem"
                  onClick={() => closeMenu(false)}
                  className="flex h-[42px] w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 outline-none transition hover:bg-slate-100/90 hover:text-slate-950 focus-visible:bg-violet-50 focus-visible:text-violet-700"
                >
                  <Icon className="size-[18px] shrink-0 text-slate-400" aria-hidden />
                  <span className="truncate">{label}</span>
                </Link>
              ))}
            </div>

            <div role="separator" className="my-1.5 border-t border-slate-200/80" />

            {/* Đăng xuất */}
            <form action={signOut}>
              <button
                type="submit"
                role="menuitem"
                className="flex h-[42px] w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-rose-600 outline-none transition hover:bg-rose-50/90 hover:text-rose-700 focus-visible:bg-rose-50"
              >
                <LogOut className="size-[18px] shrink-0" aria-hidden />
                <span>Đăng xuất</span>
              </button>
            </form>
          </div>,
          document.body,
        )}
    </>
  );
}
