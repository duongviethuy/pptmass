"use client";

import {
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  closestCenter,
  type DragEndEvent,
  type DragStartEvent,
  type SensorDescriptor,
  type SensorOptions,
} from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Layers, LayoutList, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import Link from "next/link";
import { createPortal } from "react-dom";

import { SectionRowOverlay, SortableSectionRow } from "@/components/editor/sortable-section-row";
import type { MassSection, SavedSection } from "@/lib/pptmass-types";
import type { SlidePreviewItem } from "@/lib/slide-utils";
import { cn } from "@/lib/utils";

type MassSequenceSidebarProps = {
  focusMode: boolean;
  sections: MassSection[];
  selectedSection?: MassSection;
  sectionSlidesMap: Map<string, SlidePreviewItem[]>;
  totalSlides: number;
  totalDeckItems: number;
  imageInsertCount: number;
  readOnly: boolean;
  sensors: SensorDescriptor<SensorOptions>[];
  activeDragId: string | null;
  savedSections: SavedSection[];
  filteredSavedSections: SavedSection[];
  savedSectionQuery: string;
  savingSectionId: string | null;
  onSavedSectionQueryChange: (value: string) => void;
  onDragStart: (event: DragStartEvent) => void;
  onDragEnd: (event: DragEndEvent) => void;
  onDragCancel: () => void;
  onSelectSection: (sectionId: string) => void;
  onRenameSection: (sectionId: string, nextTitle: string) => void;
  onDuplicateSection: (sectionId: string) => void;
  onSaveSectionPrompt: (section: MassSection) => void;
  onRemoveSection: (sectionId: string) => void;
  onOpenAddSequenceModal: () => void;
  onAddSection: (kind: "text" | "image", targetIndex?: number | null) => void;
  onOpenSongLibraryModal: () => void;
  onOpenSavedSectionPicker: () => void;
  onInsertSavedSection: (saved: SavedSection) => void;
  onEditSavedSection: (saved: SavedSection) => void;
  onDeleteSavedSection: (saved: SavedSection) => void;
};

/** Thanh bên trái của MassEditor: danh sách mục trình tự có kéo-thả sắp xếp và kho mẫu đã lưu. */
export function MassSequenceSidebar({
  focusMode,
  sections,
  selectedSection,
  sectionSlidesMap,
  totalSlides,
  totalDeckItems,
  imageInsertCount,
  readOnly,
  sensors,
  activeDragId,
  savedSections,
  filteredSavedSections,
  savedSectionQuery,
  savingSectionId,
  onSavedSectionQueryChange,
  onDragStart,
  onDragEnd,
  onDragCancel,
  onSelectSection,
  onRenameSection,
  onDuplicateSection,
  onSaveSectionPrompt,
  onRemoveSection,
  onOpenAddSequenceModal,
  onAddSection,
  onOpenSongLibraryModal,
  onOpenSavedSectionPicker,
  onInsertSavedSection,
  onEditSavedSection,
  onDeleteSavedSection,
}: MassSequenceSidebarProps) {
  const draggedSection = activeDragId ? sections.find((item) => item.id === activeDragId) : undefined;

  return (
    <aside
      className={cn(
        "flex min-h-0 min-w-0 flex-col border-b border-slate-200 bg-white lg:h-full lg:overflow-hidden lg:border-r lg:border-b-0",
        focusMode ? "focus-sequence-nav border-slate-200/90 bg-slate-50/75 p-3" : "p-3 sm:p-4",
      )}
    >
      {focusMode ? (
        <>
          <div className="mb-3 flex items-center justify-between gap-2 px-1">
            <div>
              <h2 className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <LayoutList className="size-3.5 text-violet-600" /> Danh sách mục
              </h2>
              <p className="mt-1 text-[10px] text-slate-500">
                {sections.length} mục · {totalDeckItems} slide
              </p>
            </div>
            {!readOnly && (
              <button
                type="button"
                onClick={onOpenAddSequenceModal}
                title="Thêm mục mới"
                aria-label="Thêm mục mới"
                className="flex size-8 items-center justify-center rounded-lg border border-violet-200 bg-white text-violet-700 transition hover:bg-violet-50"
              >
                <Plus className="size-4" />
              </button>
            )}
          </div>
          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-0.5 pb-1">
            <DndContext
              id="mass-focus-sections-dnd"
              sensors={sensors}
              collisionDetection={closestCenter}
              measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onDragCancel={onDragCancel}
            >
              <SortableContext items={sections.map((section) => section.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-1.5">
                  {sections.map((section) => (
                    <SortableSectionRow
                      key={section.id}
                      section={section}
                      slideCount={sectionSlidesMap.get(section.id)?.length ?? 0}
                      selected={section.id === selectedSection?.id}
                      readOnly={readOnly}
                      canDelete={!readOnly && sections.length > 1}
                      isSaved={Boolean(
                        section.savedSectionId && savedSections.some((item) => item.id === section.savedSectionId),
                      )}
                      isSaving={savingSectionId === section.id}
                      anyDragging={Boolean(activeDragId)}
                      onSelect={() => onSelectSection(section.id)}
                      onRename={(nextTitle) => onRenameSection(section.id, nextTitle)}
                      onDuplicate={() => onDuplicateSection(section.id)}
                      onSave={() => onSaveSectionPrompt(section)}
                      onDelete={() => onRemoveSection(section.id)}
                    />
                  ))}
                </div>
              </SortableContext>
              {typeof document !== "undefined" &&
                createPortal(
                  <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
                    {draggedSection ? (
                      <SectionRowOverlay
                        section={draggedSection}
                        slideCount={sectionSlidesMap.get(draggedSection.id)?.length ?? 0}
                      />
                    ) : null}
                  </DragOverlay>,
                  document.body,
                )}
            </DndContext>
            {!readOnly && (
              <button
                type="button"
                onClick={onOpenAddSequenceModal}
                className="mt-1.5 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-violet-300 bg-white/80 px-3 text-xs font-bold text-violet-700 transition hover:border-violet-400 hover:bg-violet-50"
              >
                <Plus className="size-4 shrink-0" />
                <span>Thêm mục mới</span>
              </button>
            )}
          </div>
          <div className="mt-2 flex shrink-0 items-center justify-between gap-2 border-t border-slate-200/80 px-1 pt-2 text-[10px] text-slate-500">
            <span className="truncate">{selectedSection?.title || "Chọn một mục"}</span>
            <Link
              href="/sections"
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-violet-700 hover:text-violet-900"
            >
              <Layers className="size-3" /> Slide nhỏ đã lưu
            </Link>
          </div>
        </>
      ) : (
        <>
          <div className="flex min-h-0 flex-col lg:max-h-[55%]">
            <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <LayoutList className="size-4 text-violet-600" /> Trình tự Thánh lễ
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {readOnly ? "Chọn một mục để xem." : "Kéo thả để sắp xếp thứ tự."}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {totalSlides} slide{imageInsertCount > 0 ? ` · ${imageInsertCount} ảnh` : ""}
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-0.5 py-0.5">
              <DndContext
                id="mass-sections-dnd"
                sensors={sensors}
                collisionDetection={closestCenter}
                measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
                onDragStart={onDragStart}
                onDragEnd={onDragEnd}
                onDragCancel={onDragCancel}
              >
                <SortableContext items={sections.map((section) => section.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-1.5">
                    {sections.map((section, index) => {
                      const isSaved = Boolean(
                        section.savedSectionId && savedSections.some((item) => item.id === section.savedSectionId),
                      );
                      const isLastSection = index === sections.length - 1;
                      return (
                        <SortableSectionRow
                          key={section.id}
                          section={section}
                          slideCount={sectionSlidesMap.get(section.id)?.length ?? 0}
                          selected={section.id === selectedSection?.id}
                          readOnly={readOnly}
                          canDelete={!readOnly && sections.length > 1}
                          isSaved={isSaved}
                          isSaving={savingSectionId === section.id}
                          anyDragging={Boolean(activeDragId)}
                          onSelect={() => onSelectSection(section.id)}
                          onRename={(nextTitle) => onRenameSection(section.id, nextTitle)}
                          onInsertAfter={isLastSection ? undefined : () => onAddSection("text", index + 1)}
                          onDuplicate={() => onDuplicateSection(section.id)}
                          onSave={() => onSaveSectionPrompt(section)}
                          onDelete={() => onRemoveSection(section.id)}
                        />
                      );
                    })}
                  </div>
                </SortableContext>

                {typeof document !== "undefined" &&
                  createPortal(
                    <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
                      {draggedSection ? (
                        <SectionRowOverlay
                          section={draggedSection}
                          slideCount={sectionSlidesMap.get(draggedSection.id)?.length ?? 0}
                        />
                      ) : null}
                    </DragOverlay>,
                    document.body,
                  )}
              </DndContext>
            </div>

            {!readOnly && (
              <div className="mt-2 shrink-0">
                <div className="grid grid-cols-1 gap-1.5 xl:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onAddSection("text", sections.length)}
                    title="Thêm một slide nội dung trắng để soạn chữ và chèn ảnh"
                    className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-violet-200 bg-white px-2 py-2 text-center text-[11px] font-bold leading-4 text-violet-700 transition hover:bg-violet-50 xl:col-span-2"
                  >
                    <Plus className="size-3.5 shrink-0" /> <span>Slide trắng</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSongLibraryModal}
                    title="Tạo slide nội dung từ bài hát có sẵn"
                    className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/60 px-2 py-2 text-center text-[11px] font-bold leading-4 text-rose-700 transition hover:bg-rose-50"
                  >
                    <Plus className="size-3.5 shrink-0" /> <span>Bài hát có sẵn</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSavedSectionPicker}
                    title="Chọn một slide đã lưu để thêm vào bài trình chiếu"
                    className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50/60 px-2 py-2 text-center text-[11px] font-bold leading-4 text-violet-700 transition hover:bg-violet-50"
                  >
                    <Plus className="size-3.5 shrink-0" /> <span>Slide đã lưu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddSection("image", sections.length)}
                    title="Chèn ảnh toàn màn hình; ảnh này không tính vào số slide"
                    className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/60 px-2 py-2 text-center text-[11px] font-bold leading-4 text-amber-700 transition hover:bg-amber-50 xl:col-span-2"
                  >
                    <Plus className="size-3.5 shrink-0" /> <span>Thêm slide ảnh</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex min-h-0 flex-1 flex-col border-t border-slate-100 pt-3.5">
            <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Layers className="size-3.5 text-violet-600" /> Slide đã lưu (
                {savedSectionQuery.trim()
                  ? `${filteredSavedSections.length}/${savedSections.length}`
                  : savedSections.length}
                )
              </h3>
              <Link href="/sections" className="shrink-0 text-[11px] font-bold text-violet-700 hover:underline">
                Mở trang riêng →
              </Link>
            </div>

            {savedSections.length > 0 && (
              <div className="relative mb-2 shrink-0">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={savedSectionQuery}
                  onChange={(event) => onSavedSectionQueryChange(event.target.value)}
                  placeholder="Tìm slide đã lưu..."
                  aria-label="Tìm slide đã lưu"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/80 py-1.5 pr-7 pl-8 text-[11px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white"
                />
                {savedSectionQuery && (
                  <button
                    type="button"
                    onClick={() => onSavedSectionQueryChange("")}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
            )}

            {savedSections.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-3 text-[11px] leading-4 text-slate-400">
                Bấm biểu tượng <strong className="font-semibold text-slate-600">Lưu mẫu</strong> (hình dấu trang) trên từng mục để lưu lại dùng cho các Thánh lễ sau.
              </p>
            ) : filteredSavedSections.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-4 text-center text-[11px] text-slate-400">
                Không tìm thấy mẫu phù hợp với &ldquo;{savedSectionQuery.trim()}&rdquo;.
              </p>
            ) : (
              <div className="max-h-56 min-h-0 flex-1 space-y-1.5 overflow-y-auto px-0.5 py-0.5 sm:max-h-72 lg:max-h-none">
                {filteredSavedSections.map((saved) => (
                  <div
                    key={saved.id}
                    className="group flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-2 py-1.5 transition-colors hover:border-violet-200 hover:bg-white"
                  >
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                      <Layers className="size-3" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-bold text-slate-800">{saved.title}</p>
                      {saved.sectionData.title &&
                        saved.sectionData.title.trim().toLowerCase() !== saved.title.trim().toLowerCase() && (
                          <p className="truncate text-[10px] text-slate-400">
                            Tiêu đề: {saved.sectionData.title}
                          </p>
                        )}
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => onInsertSavedSection(saved)}
                          title="Chèn vào Trình tự Thánh lễ"
                          aria-label={`Thêm ${saved.title} vào Thánh lễ`}
                          className="rounded-md p-1 text-violet-600 transition hover:bg-violet-50"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditSavedSection(saved)}
                        title="Chỉnh sửa mẫu này"
                        aria-label={`Sửa ${saved.title}`}
                        className="rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-violet-700"
                      >
                        <Pencil className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSavedSection(saved)}
                        title="Xóa khỏi Slide nhỏ đã lưu"
                        aria-label={`Xóa ${saved.title}`}
                        className="rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
