"use client";

import { BookmarkCheck, BookmarkPlus, Info, Loader2, Save, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { SECTION_META } from "@/components/editor/section-meta";
import type { MassSection } from "@/lib/pptmass-types";
import { cn } from "@/lib/utils";

export function SaveSectionModal({
  initialName,
  section,
  slideHeading,
  isExistingSaved = false,
  isSaving = false,
  onConfirm,
  onClose,
}: {
  initialName: string;
  section: MassSection;
  slideHeading?: string;
  isExistingSaved?: boolean;
  isSaving?: boolean;
  onConfirm: (savedName: string, mode: "update" | "new") => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const inputRef = useRef<HTMLInputElement>(null);
  const meta = SECTION_META[section.kind];
  const Icon = meta.icon;

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 20);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSaving) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSaving, onClose]);

  const trimmedName = name.trim();
  const displaySlideHeading = (slideHeading ?? "").trim();

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Đặt tên mẫu đã lưu"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
              {isExistingSaved ? <BookmarkCheck className="size-4" /> : <BookmarkPlus className="size-4" />}
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                {isExistingSaved ? "Cập nhật hoặc lưu mẫu mới" : "Lưu làm mẫu dùng lại"}
              </h2>
              <p className="text-[11px] text-slate-500">Lưu riêng cho tài khoản của bạn để chèn nhanh cho những lễ sau</p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Đóng hộp thoại lưu mẫu"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!trimmedName || isSaving) return;
            onConfirm(trimmedName, isExistingSaved ? "update" : "new");
          }}
          className="space-y-4 p-5"
        >
          <div>
            <label htmlFor="save-section-name-input" className="block text-xs font-extrabold text-slate-800">
              Đặt tên dễ nhớ cho mẫu này
            </label>
            <input
              id="save-section-name-input"
              ref={inputRef}
              value={name}
              disabled={isSaving}
              maxLength={160}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ví dụ: Nhập lễ Chúa Nhật - Giao Ước..."
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs font-bold text-slate-900 outline-none transition focus:border-violet-500 focus:bg-white focus:ring-2 focus:ring-violet-500/15 disabled:opacity-60"
            />
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold", meta.color)}>
                <Icon className="size-3" /> {meta.label}
              </span>
              {section.kind !== "image" && displaySlideHeading && (
                <span className="truncate text-[11px] text-slate-500">
                  Tiêu đề trên slide: <strong className="font-bold text-slate-800 uppercase">{displaySlideHeading}</strong>
                </span>
              )}
            </div>
            <p className="mt-2 flex items-start gap-1.5 leading-4 text-slate-500">
              <Info className="mt-0.5 size-3.5 shrink-0 text-violet-600" />
              <span>
                Tên này chỉ giúp bạn tìm lại mẫu cho dễ,{" "}
                <strong className="font-semibold text-slate-700">không làm thay đổi</strong> tiêu đề đang hiện trên slide.
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Hủy
            </button>

            {isExistingSaved && (
              <button
                type="button"
                disabled={!trimmedName || isSaving}
                onClick={() => onConfirm(trimmedName, "new")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50/80 px-3.5 py-2 text-xs font-bold text-violet-700 transition hover:bg-violet-100 disabled:opacity-50"
              >
                {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <BookmarkPlus className="size-3.5" />}
                Lưu thành mẫu mới
              </button>
            )}

            <button
              type="submit"
              disabled={!trimmedName || isSaving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              {isExistingSaved ? "Cập nhật mẫu" : "Lưu mẫu"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
