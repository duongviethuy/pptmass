"use client";

import { Loader2, Plus, Save, Search, X } from "lucide-react";
import Link from "next/link";

import { SECTION_META } from "@/components/editor/section-meta";
import SectionStudioEditor from "@/components/section-studio-editor";
import type {
  CustomSlideTheme,
  MassSection,
  MassThemeId,
  SavedSection,
  SlideAspectRatio,
  SlidePadding,
  Song,
} from "@/lib/pptmass-types";
import { cn } from "@/lib/utils";

type SavedSectionPickerModalProps = {
  savedSections: SavedSection[];
  filteredSavedSections: SavedSection[];
  query: string;
  onQueryChange: (value: string) => void;
  onSelect: (saved: SavedSection) => void;
  onClose: () => void;
};

/** Hộp thoại chọn nhanh một mẫu slide đã lưu để chèn vào cuối bài trình chiếu. */
export function SavedSectionPickerModal({
  savedSections,
  filteredSavedSections,
  query,
  onQueryChange,
  onSelect,
  onClose,
}: SavedSectionPickerModalProps) {
  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chọn slide đã lưu"
      onClick={onClose}
    >
      <div
        className="animate-modal-panel flex max-h-[min(80vh,680px)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Chọn slide đã lưu</h2>
            <p className="mt-0.5 text-xs text-slate-500">Chọn một slide để thêm vào cuối bài trình chiếu.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng danh sách slide đã lưu"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="relative border-b border-slate-100 p-4">
          <Search className="pointer-events-none absolute top-1/2 left-7 size-4 -translate-y-1/2 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Tìm slide đã lưu..."
            aria-label="Tìm slide đã lưu để thêm"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white"
          />
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
          {savedSections.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
              <p className="text-sm font-semibold text-slate-700">Bạn chưa lưu slide nào</p>
              <p className="mt-1 text-xs text-slate-500">Hãy lưu một slide trước rồi quay lại đây để thêm vào bài.</p>
              <Link
                href="/sections"
                onClick={onClose}
                className="mt-3 inline-flex rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-violet-700"
              >
                Mở trang slide đã lưu
              </Link>
            </div>
          ) : filteredSavedSections.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
              Không tìm thấy slide phù hợp.
            </p>
          ) : (
            filteredSavedSections.map((saved) => {
              const SavedIcon = SECTION_META[saved.kind].icon;
              return (
                <button
                  key={saved.id}
                  type="button"
                  onClick={() => onSelect(saved)}
                  className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-violet-300 hover:bg-violet-50/50"
                >
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      SECTION_META[saved.kind].color,
                    )}
                  >
                    <SavedIcon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-800">{saved.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                      {saved.sectionData.title || SECTION_META[saved.kind].label}
                    </span>
                  </span>
                  <Plus className="size-4 shrink-0 text-violet-600" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

type SavedSectionStudioModalProps = {
  savedId: string;
  savedTitle: string;
  draft: MassSection;
  aspectRatio: SlideAspectRatio;
  slidePadding?: Partial<SlidePadding> | null;
  themeId: MassThemeId;
  customTheme: CustomSlideTheme;
  songs: Song[];
  usingDemoSongs: boolean;
  currentUserId?: string;
  isSaving: boolean;
  onSavedTitleChange: (nextTitle: string) => void;
  onDraftChange: (nextDraft: MassSection) => void;
  onSave: () => void;
  onClose: () => void;
};

/** Hộp thoại chỉnh sửa trực tiếp một slide nhỏ đã lưu ngay bên trong MassEditor. */
export function SavedSectionStudioModal({
  savedId,
  savedTitle,
  draft,
  aspectRatio,
  slidePadding,
  themeId,
  customTheme,
  songs,
  usingDemoSongs,
  currentUserId,
  isSaving,
  onSavedTitleChange,
  onDraftChange,
  onSave,
  onClose,
}: SavedSectionStudioModalProps) {
  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Chỉnh sửa slide nhỏ đã lưu"
    >
      <div className="animate-modal-panel flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-border bg-background shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
                SECTION_META[draft.kind].color,
              )}
            >
              {SECTION_META[draft.kind].label}
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Chỉnh sửa slide nhỏ đã lưu</h2>
              <p className="text-[11px] text-slate-500">
                Bấm thẳng vào Tiêu đề hoặc Nội dung trên slide để gõ, chỉnh phông chữ, cỡ chữ, màu sắc và căn lề.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ chỉnh sửa"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <SectionStudioEditor
            key={savedId}
            workspaceMode
            focusMode
            section={draft}
            savedSectionTitle={savedTitle}
            onSavedSectionTitleChange={onSavedTitleChange}
            aspectRatio={aspectRatio}
            slidePadding={slidePadding}
            themeId={themeId}
            customTheme={customTheme}
            songs={songs}
            usingDemoSongs={usingDemoSongs}
            currentUserId={currentUserId}
            onChange={onDraftChange}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-white px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            Hủy
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={onSave}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            Cập nhật mẫu
          </button>
        </div>
      </div>
    </div>
  );
}
