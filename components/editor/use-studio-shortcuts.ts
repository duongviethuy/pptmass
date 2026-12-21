"use client";

import { useEffect } from "react";

import type { EditableSlideItem, MassSection } from "@/lib/pptmass-types";
import { generateUuid } from "@/lib/utils";

type UseStudioShortcutsParams = {
  section: MassSection;
  readOnly: boolean;
  editableSlides: EditableSlideItem[];
  selectedIdSet: ReadonlySet<string>;
  activeEditableSlide?: EditableSlideItem;
  safeSlideIdx: number;
  isEditingBody: boolean;
  isEditingTitle: boolean;
  isEditingSubheading: boolean;
  showInsertSongModal: boolean;
  showClearAllSlidesConfirm: boolean;
  onChange: (nextSection: MassSection) => void;
  onSetActiveSlideIdx: (idx: number) => void;
  onSetSlideSelection: (next: { sectionId: string; ids: string[]; anchorId: string | null }) => void;
  onSetClipboardFeedback: (msg: string | null) => void;
  onPasteMainImage: (file: File) => void;
  onPasteInlineImage: (file: File) => void;
};

const SLIDE_CLIPBOARD_KEY = "pptmass:slide-clipboard";

function isTextInputFocused(target: EventTarget | null): boolean {
  const el = (target instanceof HTMLElement ? target : document.activeElement) as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest('[contenteditable="true"]'));
}

/**
 * Đăng ký các phím tắt cấp slide cho SectionStudioEditor:
 * - `Delete`: xóa các slide đang chọn khi không gõ chữ.
 * - `Ctrl/Cmd + C` & `Ctrl/Cmd + V`: sao chép/dán slide qua `sessionStorage`.
 * - `Ctrl/Cmd + V` ảnh từ clipboard: gán ảnh chính (section ảnh) hoặc chèn ảnh inline vào slide.
 */
export function useStudioShortcuts({
  section,
  readOnly,
  editableSlides,
  selectedIdSet,
  activeEditableSlide,
  safeSlideIdx,
  isEditingBody,
  isEditingTitle,
  isEditingSubheading,
  showInsertSongModal,
  showClearAllSlidesConfirm,
  onChange,
  onSetActiveSlideIdx,
  onSetSlideSelection,
  onSetClipboardFeedback,
  onPasteMainImage,
  onPasteInlineImage,
}: UseStudioShortcutsParams) {
  useEffect(() => {
    if (section.kind === "image") return;

    const handleSlideCopyPaste = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Delete" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
        if (
          readOnly ||
          showInsertSongModal ||
          showClearAllSlidesConfirm ||
          isEditingBody ||
          isEditingTitle ||
          isEditingSubheading ||
          isTextInputFocused(event.target)
        ) {
          return;
        }
        const selectedSlides = editableSlides.filter((s) => selectedIdSet.has(s.id));
        const targetIds = new Set(
          selectedSlides.length > 0
            ? selectedSlides.map((s) => s.id)
            : activeEditableSlide
              ? [activeEditableSlide.id]
              : [],
        );
        if (targetIds.size === 0) return;
        event.preventDefault();
        const firstRemovedIdx = editableSlides.findIndex((s) => targetIds.has(s.id));
        const remaining = editableSlides.filter((s) => !targetIds.has(s.id));
        const nextIdx = remaining.length === 0 ? 0 : Math.min(Math.max(0, firstRemovedIdx), remaining.length - 1);
        const nextActiveId = remaining[nextIdx]?.id ?? null;
        if (section.kind === "text") {
          onChange({ ...section, slides: remaining, content: remaining[0]?.body ?? "" });
        } else {
          onChange({ ...section, slides: remaining });
        }
        onSetActiveSlideIdx(nextIdx);
        onSetSlideSelection({
          sectionId: section.id,
          ids: nextActiveId ? [nextActiveId] : [],
          anchorId: nextActiveId,
        });
        onSetClipboardFeedback(`Đã xóa ${targetIds.size} slide`);
        return;
      }

      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "c" && key !== "v") return;
      if (isEditingBody || isEditingTitle || isEditingSubheading || isTextInputFocused(event.target)) {
        return;
      }

      if (key === "c") {
        const selectionText = window.getSelection()?.toString().trim();
        if (selectionText) return;
        const selectedSlides = editableSlides.filter((s) => selectedIdSet.has(s.id));
        const toCopy = selectedSlides.length > 0 ? selectedSlides : activeEditableSlide ? [activeEditableSlide] : [];
        if (toCopy.length === 0) return;

        event.preventDefault();
        try {
          const payload = toCopy.map((slide) => ({
            ...slide,
            backgroundImage: slide.backgroundImage ? { ...slide.backgroundImage } : undefined,
            images: slide.images
              ? slide.images.map((img) => ({ ...img, position: img.position ? { ...img.position } : undefined }))
              : undefined,
          }));
          window.sessionStorage.setItem(SLIDE_CLIPBOARD_KEY, JSON.stringify(payload));
          onSetClipboardFeedback(`Đã sao chép ${payload.length} slide · Ctrl+V để dán`);
        } catch {
          onSetClipboardFeedback("Không thể sao chép slide vào bộ nhớ tạm.");
        }
        return;
      }

      if (key === "v") {
        if (readOnly) return;
        let raw: string | null = null;
        try {
          raw = window.sessionStorage.getItem(SLIDE_CLIPBOARD_KEY);
        } catch {
          raw = null;
        }
        if (!raw) return;

        let parsed: EditableSlideItem[] = [];
        try {
          const data = JSON.parse(raw) as unknown;
          if (Array.isArray(data)) {
            parsed = data.filter((item): item is EditableSlideItem => Boolean(item && typeof item === "object"));
          }
        } catch {
          return;
        }
        if (parsed.length === 0) return;

        event.preventDefault();
        const insertAt = editableSlides.length === 0 ? 0 : Math.min(editableSlides.length, safeSlideIdx + 1);
        const cloned: EditableSlideItem[] = parsed.map((item) => ({
          ...item,
          id: `slide-${generateUuid()}`,
          flowWithPrev: false,
          backgroundImage: item.backgroundImage ? { ...item.backgroundImage } : undefined,
          images: item.images
            ? item.images.map((img) => ({
                ...img,
                id: `img-${generateUuid().slice(0, 8)}`,
                position: img.position ? { ...img.position } : undefined,
              }))
            : undefined,
        }));

        const nextSlides = [
          ...editableSlides.slice(0, insertAt),
          ...cloned,
          ...editableSlides.slice(insertAt),
        ];
        if (section.kind === "text") {
          onChange({ ...section, slides: nextSlides, content: nextSlides[0]?.body ?? section.content });
        } else {
          onChange({ ...section, slides: nextSlides });
        }
        onSetActiveSlideIdx(insertAt);
        onSetSlideSelection({
          sectionId: section.id,
          ids: cloned.map((s) => s.id),
          anchorId: cloned[0].id,
        });
        onSetClipboardFeedback(`Đã dán ${cloned.length} slide`);
      }
    };

    window.addEventListener("keydown", handleSlideCopyPaste);
    return () => window.removeEventListener("keydown", handleSlideCopyPaste);
  }, [
    section,
    readOnly,
    editableSlides,
    selectedIdSet,
    activeEditableSlide,
    safeSlideIdx,
    isEditingBody,
    isEditingTitle,
    isEditingSubheading,
    showInsertSongModal,
    showClearAllSlidesConfirm,
    onChange,
    onSetActiveSlideIdx,
    onSetSlideSelection,
    onSetClipboardFeedback,
  ]);

  useEffect(() => {
    if (readOnly) return;
    const handleWindowPasteImage = (event: globalThis.ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items || items.length === 0) return;
      let imageFile: File | null = null;
      for (const item of Array.from(items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          imageFile = item.getAsFile();
          if (imageFile) break;
        }
      }
      if (!imageFile) return;

      event.preventDefault();
      if (section.kind === "image") {
        onPasteMainImage(imageFile);
      } else {
        onPasteInlineImage(imageFile);
      }
    };

    window.addEventListener("paste", handleWindowPasteImage);
    return () => window.removeEventListener("paste", handleWindowPasteImage);
  });
}
