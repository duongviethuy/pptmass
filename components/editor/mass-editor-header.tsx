"use client";

import {
  CalendarDays,
  Download,
  LayoutList,
  Loader2,
  Monitor,
  Pencil,
  Play,
  Redo2,
  Save,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useRef, type ReactNode } from "react";

import { EditorHeaderNav } from "@/components/editor/editor-header-nav";
import { NavbarBrand } from "@/components/navigation/navbar-brand";
import { formatIsoDateVi } from "@/lib/format";
import type { Mass } from "@/lib/pptmass-types";
import { cn } from "@/lib/utils";

type MassEditorHeaderProps = {
  focusMode: boolean;
  mass: Mass;
  readOnly: boolean;
  userMenu?: ReactNode;
  persistedSlideId: string | null;
  isSavingSlide: boolean;
  savingSlideStage: "uploading" | "saving" | null;
  hasUnsavedChanges: boolean;
  canUndo: boolean;
  canRedo: boolean;
  totalSlides: number;
  totalDeckItems: number;
  imageInsertCount: number;
  pendingImageCount: number;
  activePaddingLabel: string;
  isExporting: boolean;
  onUpdateField: <K extends keyof Mass>(key: K, value: Mass[K]) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenPresentation: () => void;
  onSaveSlide: () => void;
  onExportPptx: () => void;
  onOpenMobileSections?: () => void;
  sectionsCount?: number;
};

/** Thanh đầu trang của MassEditor: tiêu đề bài trình chiếu, ngày cử hành, undo/redo, trình chiếu, lưu và xuất PowerPoint. */
export function MassEditorHeader({
  focusMode,
  mass,
  readOnly,
  userMenu,
  persistedSlideId,
  isSavingSlide,
  savingSlideStage,
  hasUnsavedChanges,
  canUndo,
  canRedo,
  totalSlides,
  totalDeckItems,
  imageInsertCount,
  pendingImageCount,
  activePaddingLabel,
  isExporting,
  onUpdateField,
  onUndo,
  onRedo,
  onOpenPresentation,
  onSaveSlide,
  onExportPptx,
  onOpenMobileSections,
  sectionsCount,
}: MassEditorHeaderProps) {
  const dateInputRef = useRef<HTMLInputElement>(null);

  const openDatePicker = () => {
    if (readOnly) return;
    const input = dateInputRef.current;
    if (!input) return;
    if (typeof input.showPicker === "function") {
      try {
        input.showPicker();
      } catch {
        input.focus();
      }
    } else {
      input.focus();
    }
  };

  return (
    <header
      className={cn(
        "sticky top-0 z-30 shrink-0 border-b border-slate-200/90 bg-white/95 backdrop-blur-xl",
        focusMode && "focus-topbar-in",
      )}
    >
      {focusMode ? (
        <>
          {/* Mobile / Tablet 2-row compact header (< lg): 0 bị cắt nút, chạm dễ dàng */}
          <div className="flex flex-col lg:hidden">
            <div className="flex h-13 items-center gap-2 px-2.5 sm:px-4">
              {onOpenMobileSections && (
                <button
                  type="button"
                  onClick={onOpenMobileSections}
                  aria-label="Mở danh sách mục"
                  title="Danh sách mục"
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
                >
                  <LayoutList className="size-4 text-violet-600" />
                  {typeof sectionsCount === "number" && (
                    <span className="tabular-nums text-[11px]">{sectionsCount}</span>
                  )}
                </button>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <input
                    value={mass.title}
                    disabled={readOnly}
                    onChange={(event) => onUpdateField("title", event.target.value)}
                    placeholder="Tên bài trình chiếu"
                    aria-label="Tên bài trình chiếu"
                    className="w-full min-w-0 truncate rounded bg-transparent px-1 -ml-1 text-sm font-bold text-slate-900 outline-none placeholder:text-slate-400 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-violet-300"
                  />
                  {!readOnly && <Pencil className="pointer-events-none size-3 shrink-0 text-slate-400" aria-hidden />}
                </div>
                <p className="flex items-center gap-1.5 text-[10px] whitespace-nowrap text-slate-500">
                  <span
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      isSavingSlide
                        ? "animate-pulse bg-amber-500"
                        : hasUnsavedChanges
                          ? "bg-amber-500"
                          : persistedSlideId
                            ? "bg-emerald-500"
                            : "bg-slate-300",
                    )}
                  />
                  <span>
                    {savingSlideStage === "uploading"
                      ? "Đang tải ảnh..."
                      : savingSlideStage === "saving"
                        ? "Đang lưu..."
                        : hasUnsavedChanges
                          ? "Chưa lưu"
                          : persistedSlideId
                            ? "Đã lưu"
                            : "Bản nháp"}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-semibold text-slate-600">{mass.aspectRatio}</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center">{userMenu}</div>
            </div>

            <div className="flex h-10.5 items-center gap-1.5 border-t border-slate-100 bg-slate-50/75 px-2.5 sm:px-4">
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={onUndo}
                  title="Hoàn tác"
                  aria-label="Hoàn tác"
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-violet-300 hover:text-violet-700 disabled:opacity-40"
                >
                  <Undo2 className="size-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={onRedo}
                  title="Làm lại"
                  aria-label="Làm lại"
                  className="inline-flex size-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-violet-300 hover:text-violet-700 disabled:opacity-40"
                >
                  <Redo2 className="size-3.5" />
                </button>
              </div>

              <div
                onClick={openDatePicker}
                title="Ngày trình chiếu (dd/mm/yyyy)"
                className={cn(
                  "relative hidden h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 sm:flex",
                  readOnly ? "cursor-not-allowed opacity-70" : "cursor-pointer hover:border-violet-300",
                )}
              >
                <CalendarDays className="pointer-events-none size-3.5 shrink-0 text-violet-600" />
                <span className={cn("pointer-events-none select-none tabular-nums", !mass.celebrationDate && "text-slate-400")}>
                  {mass.celebrationDate ? formatIsoDateVi(mass.celebrationDate) : "dd/mm/yyyy"}
                </span>
                <input
                  type="date"
                  value={mass.celebrationDate}
                  disabled={readOnly}
                  onChange={(event) => onUpdateField("celebrationDate", event.target.value)}
                  aria-label="Ngày trình chiếu"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                />
              </div>

              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenPresentation}
                  disabled={totalDeckItems === 0}
                  title="Trình chiếu"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-violet-700 px-2.5 text-[11px] font-bold whitespace-nowrap text-white transition hover:bg-violet-800 disabled:opacity-50"
                >
                  <Play className="size-3 shrink-0 fill-current" />
                  <span>Trình chiếu</span>
                </button>
                <button
                  type="button"
                  disabled={isSavingSlide}
                  onClick={onSaveSlide}
                  title={pendingImageCount > 0 ? `Lưu bài và ${pendingImageCount} ảnh mới` : "Lưu bài trình chiếu"}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 text-[11px] font-bold whitespace-nowrap text-violet-800 transition hover:bg-violet-100 disabled:opacity-50"
                >
                  {isSavingSlide ? <Loader2 className="size-3 shrink-0 animate-spin" /> : <Save className="size-3 shrink-0" />}
                  <span>Lưu</span>
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onExportPptx}
                  title="Xuất tệp PowerPoint (.pptx)"
                  aria-label="Xuất PowerPoint"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold whitespace-nowrap text-slate-700 transition hover:border-violet-300 hover:text-violet-700 disabled:opacity-50"
                >
                  {isExporting ? <Loader2 className="size-3 shrink-0 animate-spin" /> : <Download className="size-3 shrink-0" />}
                  <span>PPTX</span>
                </button>
              </div>
            </div>
          </div>

          {/* Desktop 1-row header (lg+) */}
          <div className="hidden h-16 w-full items-center gap-2.5 overflow-x-auto scrollbar-none px-4 lg:flex lg:px-5">
            <NavbarBrand />
            <span className="h-7 w-px shrink-0 bg-slate-200" aria-hidden />
            <div className="min-w-[130px] flex-1">
              <div className="flex items-center gap-1.5">
                <input
                  value={mass.title}
                  disabled={readOnly}
                  onChange={(event) => onUpdateField("title", event.target.value)}
                  placeholder="Tên bài trình chiếu"
                  aria-label="Tên bài trình chiếu"
                  className="w-full min-w-0 truncate rounded px-1 -ml-1 bg-transparent text-sm font-bold text-slate-900 outline-none placeholder:text-slate-400 hover:bg-slate-100/70 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-violet-300"
                />
                {!readOnly && <Pencil className="size-3 shrink-0 text-slate-400 pointer-events-none" aria-hidden />}
              </div>
              <p className="flex items-center gap-1.5 text-[11px] whitespace-nowrap text-slate-500">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    isSavingSlide
                      ? "animate-pulse bg-amber-500"
                      : hasUnsavedChanges
                        ? "bg-amber-500"
                        : persistedSlideId
                          ? "bg-emerald-500"
                          : "bg-slate-300",
                  )}
                />
                {savingSlideStage === "uploading"
                  ? "Đang tải ảnh..."
                  : savingSlideStage === "saving"
                    ? "Đang lưu..."
                    : hasUnsavedChanges
                      ? "Có thay đổi chưa lưu"
                      : persistedSlideId
                        ? "Đã lưu"
                        : "Chưa lưu"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <div
                onClick={openDatePicker}
                title="Ngày trình chiếu (dd/mm/yyyy)"
                className={cn(
                  "relative flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition focus-within:border-violet-400",
                  readOnly ? "cursor-not-allowed opacity-70" : "cursor-pointer hover:border-violet-300",
                )}
              >
                <CalendarDays className="pointer-events-none size-3.5 shrink-0 text-violet-600" />
                <span className={cn("pointer-events-none select-none tabular-nums", !mass.celebrationDate && "text-slate-400")}>
                  {mass.celebrationDate ? formatIsoDateVi(mass.celebrationDate) : "dd/mm/yyyy"}
                </span>
                <input
                  ref={dateInputRef}
                  type="date"
                  value={mass.celebrationDate}
                  disabled={readOnly}
                  onChange={(event) => onUpdateField("celebrationDate", event.target.value)}
                  aria-label="Ngày trình chiếu"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                />
              </div>
              <span
                title="Tỉ lệ khung hình hiện tại (đổi mặc định trong Cài đặt tài khoản)"
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50/80 px-2 text-[11px] font-bold whitespace-nowrap text-slate-600 select-none"
              >
                <Monitor className="size-3.5 shrink-0 text-violet-600" /> {mass.aspectRatio}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                title="Hoàn tác"
                aria-label="Hoàn tác"
                className="focus-toolbar-button"
              >
                <Undo2 className="size-4" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                title="Làm lại"
                aria-label="Làm lại"
                className="focus-toolbar-button"
              >
                <Redo2 className="size-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={onOpenPresentation}
              disabled={totalDeckItems === 0}
              title="Trình chiếu"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-violet-700 px-3 text-xs font-bold whitespace-nowrap text-white transition hover:bg-violet-800 disabled:opacity-50"
            >
              <Play className="size-3.5 shrink-0 fill-current" /> <span>Trình chiếu</span>
            </button>
            <button
              type="button"
              disabled={isSavingSlide}
              onClick={onSaveSlide}
              title={pendingImageCount > 0 ? `Lưu bài và ${pendingImageCount} ảnh mới` : "Lưu bài trình chiếu"}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 text-xs font-bold whitespace-nowrap text-violet-800 transition hover:bg-violet-100 disabled:opacity-50"
            >
              {isSavingSlide ? <Loader2 className="size-3.5 shrink-0 animate-spin" /> : <Save className="size-3.5 shrink-0" />}
              <span>Lưu</span>
            </button>
            <button
              type="button"
              disabled={isExporting}
              onClick={onExportPptx}
              title="Xuất tệp PowerPoint (.pptx)"
              aria-label="Xuất PowerPoint"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold whitespace-nowrap text-slate-700 transition hover:border-violet-300 hover:bg-violet-50/60 hover:text-violet-700 disabled:opacity-50"
            >
              {isExporting ? <Loader2 className="size-3.5 shrink-0 animate-spin" /> : <Download className="size-3.5 shrink-0" />}
              <span>{isExporting ? "Đang xuất..." : "Xuất PowerPoint"}</span>
            </button>
            <span className="h-7 w-px shrink-0 bg-slate-200" aria-hidden />
            <div className="flex shrink-0 items-center">{userMenu}</div>
          </div>
        </>
      ) : (
        <>
          <div className="mx-auto flex h-[58px] max-w-[1320px] items-center gap-2 px-3 sm:px-6 lg:gap-3 lg:px-8">
            <NavbarBrand />
            <span className="mx-0.5 hidden h-7 w-px shrink-0 bg-slate-200 xl:block" aria-hidden />
            <div className="min-w-0 flex-1">
              <EditorHeaderNav />
            </div>
            <div className="flex shrink-0 items-center gap-2">{userMenu}</div>
          </div>

          <div className="border-t border-slate-200/70 lg:hidden">
            <div className="mx-auto max-w-[1320px] scrollbar-none overflow-hidden px-2 py-1">
              <EditorHeaderNav className="flex" />
            </div>
          </div>

          <div className="border-t border-slate-200/80 bg-slate-50/60">
            <div className="mx-auto flex max-w-[1320px] items-center gap-2 overflow-x-auto scrollbar-none px-3 py-1.5 sm:px-6 lg:gap-2.5 lg:px-8">
              <input
                value={mass.title}
                disabled={readOnly}
                onChange={(event) => onUpdateField("title", event.target.value)}
                placeholder="Tên bài trình chiếu"
                aria-label="Tên bài trình chiếu"
                className="h-9 min-w-[140px] max-w-[260px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-900 outline-none transition focus:border-violet-400 disabled:cursor-not-allowed disabled:opacity-70"
              />
              <div
                onClick={openDatePicker}
                className={cn(
                  "relative flex h-9 w-32 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-800 transition focus-within:border-violet-400",
                  readOnly ? "cursor-not-allowed opacity-70" : "cursor-pointer hover:border-violet-300",
                )}
              >
                <CalendarDays className="pointer-events-none size-3.5 shrink-0 text-slate-400" />
                <span className={cn("pointer-events-none select-none", !mass.celebrationDate && "text-slate-400")}>
                  {mass.celebrationDate ? formatIsoDateVi(mass.celebrationDate) : "Chọn ngày"}
                </span>
                <input
                  ref={dateInputRef}
                  type="date"
                  value={mass.celebrationDate}
                  disabled={readOnly}
                  onChange={(event) => onUpdateField("celebrationDate", event.target.value)}
                  aria-label="Ngày cử hành"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                />
              </div>
              <Link
                href="/account?tab=presentation"
                title="Tỉ lệ màn hình và lề màn hình được chỉnh trong Tài khoản → Cài đặt trình chiếu"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-600 transition hover:border-violet-300 hover:text-violet-700"
              >
                <Monitor className="size-3.5 text-violet-600" />
                <span>{mass.aspectRatio}</span>
                <span className="text-slate-300">·</span>
                <span>{activePaddingLabel}</span>
              </Link>
              <span className="hidden shrink-0 items-center gap-1.5 text-[11px] font-semibold text-slate-500 md:inline-flex">
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    isSavingSlide ? "animate-pulse bg-amber-500" : persistedSlideId ? "bg-emerald-500" : "bg-slate-300",
                  )}
                  aria-hidden
                />
                {savingSlideStage === "uploading"
                  ? "Đang tải ảnh..."
                  : savingSlideStage === "saving"
                    ? "Đang lưu..."
                    : persistedSlideId
                      ? "Đã lưu"
                      : "Chưa lưu"}
              </span>
              <span className="hidden shrink-0 text-[11px] text-slate-500 xl:inline">
                <strong className="font-semibold text-slate-700">{totalSlides} slide</strong>
                {imageInsertCount > 0 ? <span className="text-amber-600"> · {imageInsertCount} ảnh</span> : null}
              </span>

              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={totalDeckItems === 0}
                  onClick={onOpenPresentation}
                  className="ui-touch ui-interactive inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-violet-700 px-3 text-xs font-bold whitespace-nowrap text-white hover:bg-violet-800 active:bg-violet-900 disabled:cursor-not-allowed disabled:opacity-50"
                  title="Trình chiếu toàn màn hình hoặc chiếu ra máy chiếu (2 màn hình)"
                >
                  <Play className="size-3.5 shrink-0 fill-current" />
                  <span>Trình chiếu</span>
                </button>
                <button
                  type="button"
                  disabled={isSavingSlide}
                  onClick={onSaveSlide}
                  title={pendingImageCount > 0 ? `Lưu bài và ${pendingImageCount} ảnh mới` : "Lưu bài trình chiếu"}
                  className="ui-touch ui-interactive inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-violet-200/80 bg-violet-50/70 px-3 text-xs font-bold whitespace-nowrap text-violet-800 hover:border-violet-300 hover:bg-violet-100/70 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSavingSlide ? (
                    <Loader2 className="size-4 shrink-0 animate-spin text-violet-600" />
                  ) : (
                    <Save className="size-4 shrink-0 text-violet-600" />
                  )}
                  <span>
                    {savingSlideStage === "uploading"
                      ? "Đang tải ảnh..."
                      : savingSlideStage === "saving"
                        ? "Đang lưu..."
                        : persistedSlideId
                          ? "Lưu thay đổi"
                          : "Lưu bài"}
                  </span>
                  {!isSavingSlide && pendingImageCount > 0 && (
                    <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                      +{pendingImageCount} ảnh
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onExportPptx}
                  title="Xuất tệp PowerPoint (.pptx)"
                  aria-label="Xuất tệp PowerPoint"
                  className="ui-touch ui-interactive inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold whitespace-nowrap text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isExporting ? (
                    <Loader2 className="size-4 shrink-0 animate-spin" />
                  ) : (
                    <Download className="size-4 shrink-0" />
                  )}
                  <span>{isExporting ? "Đang xuất..." : "Xuất PowerPoint"}</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
