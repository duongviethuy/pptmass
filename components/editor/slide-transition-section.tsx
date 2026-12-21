"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  Ban,
  Blend,
  ChevronDown,
  Maximize2,
} from "lucide-react";

import type {
  SlideTransitionConfig,
  SlideTransitionDirection,
  SlideTransitionType,
} from "@/lib/pptmass-types";
import {
  SLIDE_TRANSITION_DIRECTIONS,
  SLIDE_TRANSITION_OPTIONS,
  TRANSITION_MAX_DELAY_MS,
  TRANSITION_MAX_DURATION_MS,
  TRANSITION_MIN_DELAY_MS,
  TRANSITION_MIN_DURATION_MS,
  formatTransitionSeconds,
  getSlideTransitionLabel,
  resolveEffectiveSlideTransition,
} from "@/lib/slide-transitions";
import { cn } from "@/lib/utils";

const TRANSITION_ICONS: Record<SlideTransitionType, typeof Ban> = {
  none: Ban,
  fade: Blend,
  push: ArrowRightLeft,
  zoom: Maximize2,
};

const DIRECTION_ICONS: Record<SlideTransitionDirection, typeof ArrowLeft> = {
  left: ArrowLeft,
  right: ArrowRight,
  up: ArrowUp,
  down: ArrowDown,
};

const DIRECTION_SHORT_LABELS: Record<SlideTransitionDirection, string> = {
  left: "Trái",
  right: "Phải",
  up: "Lên",
  down: "Xuống",
};

type SlideTransitionSectionProps = {
  transition?: SlideTransitionConfig;
  readOnly: boolean;
  onChangeTransition: (next: SlideTransitionConfig) => void;
};

/**
 * Khối tùy chỉnh Hiệu ứng chuyển slide trong tab Thiết kế của SlideInspectorPanel.
 * Mặc định áp dụng cho toàn bộ các slide trong mục đang chọn.
 */
export function SlideTransitionSection({
  transition,
  readOnly,
  onChangeTransition,
}: SlideTransitionSectionProps) {
  const effective = resolveEffectiveSlideTransition(transition);
  const summaryLabel = getSlideTransitionLabel(effective);

  function selectType(nextType: SlideTransitionType) {
    if (readOnly) return;
    onChangeTransition({
      type: nextType,
      durationMs: effective.durationMs,
      delayMs: effective.delayMs,
      direction: nextType === "push" ? (effective.direction ?? "left") : undefined,
    });
  }

  return (
    <details open className="group space-y-3 border-t border-slate-100 pt-3">
      <summary className="flex cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
        <span className="block text-[11px] font-bold text-slate-500">Hiệu ứng chuyển slide</span>
        <span className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400">
          {summaryLabel}
          <ChevronDown className="size-3 transition group-open:rotate-180" />
        </span>
      </summary>

      {/* 4 hiệu ứng trang trọng */}
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Chọn kiểu hiệu ứng chuyển slide">
        {SLIDE_TRANSITION_OPTIONS.map((opt) => {
          const Icon = TRANSITION_ICONS[opt.value];
          const active = effective.type === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={readOnly}
              onClick={() => selectType(opt.value)}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition disabled:opacity-50",
                active
                  ? "border-violet-400 bg-violet-50/90 text-violet-800 ring-1 ring-violet-200/80"
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
              )}
            >
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-lg",
                  active ? "bg-white text-violet-700 shadow-2xs" : "bg-slate-100 text-slate-500",
                )}
              >
                <Icon className="size-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[11px] font-bold">{opt.label}</span>
                <span className="block truncate text-[10px] font-medium text-slate-400">{opt.description}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Thông số chi tiết khi đã bật hiệu ứng */}
      {effective.type !== "none" && (
        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
          {effective.type === "push" && (
            <div className="space-y-1.5">
              <span className="block text-[10px] font-bold text-slate-500">Hướng đẩy</span>
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-200/60 p-0.5">
                {SLIDE_TRANSITION_DIRECTIONS.map((dir) => {
                  const DirIcon = DIRECTION_ICONS[dir.value];
                  const isActive = (effective.direction ?? "left") === dir.value;
                  return (
                    <button
                      key={dir.value}
                      type="button"
                      disabled={readOnly}
                      title={dir.label}
                      aria-label={dir.label}
                      aria-pressed={isActive}
                      onClick={() =>
                        onChangeTransition({
                          ...effective,
                          direction: dir.value,
                        })
                      }
                      className={cn(
                        "flex flex-col items-center justify-center gap-0.5 rounded-md py-1.5 text-[10px] font-semibold transition",
                        isActive
                          ? "bg-white text-violet-700 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800",
                      )}
                    >
                      <DirIcon className="size-3.5" />
                      <span className="leading-none">{DIRECTION_SHORT_LABELS[dir.value]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Thời lượng */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="transition-duration-range" className="font-semibold text-slate-600">
                Thời lượng
              </label>
              <span className="font-bold tabular-nums text-violet-700">
                {formatTransitionSeconds(effective.durationMs)}
              </span>
            </div>
            <input
              id="transition-duration-range"
              type="range"
              min={TRANSITION_MIN_DURATION_MS}
              max={TRANSITION_MAX_DURATION_MS}
              step={100}
              disabled={readOnly}
              value={effective.durationMs}
              onChange={(event) =>
                onChangeTransition({
                  ...effective,
                  durationMs: Number(event.target.value),
                })
              }
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-violet-600 disabled:opacity-50"
            />
          </div>

          {/* Độ trễ */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="transition-delay-range" className="font-semibold text-slate-600">
                Độ trễ
              </label>
              <span className="font-bold tabular-nums text-violet-700">
                {formatTransitionSeconds(effective.delayMs)}
              </span>
            </div>
            <input
              id="transition-delay-range"
              type="range"
              min={TRANSITION_MIN_DELAY_MS}
              max={TRANSITION_MAX_DELAY_MS}
              step={100}
              disabled={readOnly}
              value={effective.delayMs}
              onChange={(event) =>
                onChangeTransition({
                  ...effective,
                  delayMs: Number(event.target.value),
                })
              }
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-violet-600 disabled:opacity-50"
            />
          </div>
        </div>
      )}
    </details>
  );
}
