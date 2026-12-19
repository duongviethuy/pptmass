"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type CustomSelectOption = {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
};

/**
 * Dropdown tùy chỉnh đồng bộ giao diện sáng của PPTMass (thay thế `<select>` mặc định của trình duyệt).
 * Hỗ trợ:
 * - Điều hướng bàn phím (`ArrowDown`, `ArrowUp`, `Enter`, `Escape`).
 * - Đóng khi click ra ngoài hoặc mất tiêu điểm.
 * - Hiển thị icon, badge (Công khai/Riêng tư) và dấu tích cho mục đang chọn.
 */
export function CustomSelect({
  id,
  value,
  options,
  onChange,
  placeholder = "Chọn một mục...",
  disabled = false,
  className,
  buttonClassName,
  menuClassName,
  leadingIcon,
  ariaLabel,
  align = "left",
}: {
  id?: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  leadingIcon?: ReactNode;
  ariaLabel?: string;
  align?: "left" | "right";
}) {
  const autoId = useId();
  const triggerId = id ?? autoId;
  const listboxId = `${triggerId}-listbox`;

  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  function openMenu() {
    if (disabled) return;
    const idx = options.findIndex((o) => o.value === value && !o.disabled);
    setActiveIndex(idx >= 0 ? idx : options.findIndex((o) => !o.disabled));
    setOpen(true);
  }

  function handleTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      const step = e.key === "ArrowDown" ? 1 : -1;
      let next = activeIndex;
      for (let i = 0; i < options.length; i += 1) {
        next = (next + step + options.length) % options.length;
        if (!options[next]?.disabled) {
          setActiveIndex(next);
          break;
        }
      }
    } else if (e.key === "Enter" || e.key === " ") {
      if (open && activeIndex >= 0 && options[activeIndex] && !options[activeIndex].disabled) {
        e.preventDefault();
        onChange(options[activeIndex].value);
        setOpen(false);
      }
    }
  }

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-xl border bg-white px-3 text-left text-xs font-medium text-slate-900 transition outline-none disabled:cursor-not-allowed disabled:opacity-55",
          open
            ? "border-violet-400 ring-2 ring-violet-100"
            : "border-slate-200 hover:border-slate-300 focus-visible:border-violet-400 focus-visible:ring-2 focus-visible:ring-violet-100",
          buttonClassName,
        )}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {leadingIcon && <span className="shrink-0 text-slate-400">{leadingIcon}</span>}
          {selectedOption?.icon && <span className="shrink-0">{selectedOption.icon}</span>}
          <span className={cn("truncate", !selectedOption && "text-slate-400")}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && <span className="shrink-0">{selectedOption.badge}</span>}
        </span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-slate-400 transition-transform duration-150",
            open && "rotate-180 text-violet-600",
          )}
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className={cn(
            "animate-modal-panel absolute z-[120] mt-1.5 max-h-64 w-full min-w-[160px] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl",
            align === "right" ? "right-0" : "left-0",
            menuClassName,
          )}
        >
          {options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-400">Không có lựa chọn</div>
          ) : (
            options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    if (opt.disabled) return;
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition disabled:cursor-not-allowed disabled:opacity-45",
                    isSelected
                      ? "bg-violet-50 font-semibold text-violet-800"
                      : isHighlighted
                        ? "bg-slate-50 text-slate-900"
                        : "text-slate-700 hover:bg-slate-50",
                  )}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{opt.label}</span>
                      {opt.description && (
                        <span className="mt-0.5 block truncate text-[11px] font-normal text-slate-400">
                          {opt.description}
                        </span>
                      )}
                    </span>
                    {opt.badge && <span className="shrink-0">{opt.badge}</span>}
                  </span>
                  {isSelected && <Check className="size-3.5 shrink-0 text-violet-700" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
