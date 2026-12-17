"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import {
  AlertTriangle,
  BookHeart,
  ChevronLeft,
  ChevronRight,
  Copy,
  Film,
  GripVertical,
  Image as FocusImageIcon,
  Image as ImageIcon,
  Maximize2,
  Music2,
  PanelRight,
  Plus,
  Sparkles,
  Trash2,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { readEditableBodyState, setEditableCaret, syncEditableBodyDom } from "@/components/editor/editable-dom";
import { PrayerLibraryModal } from "@/components/editor/prayer-library-modal";
import { SECTION_META } from "@/components/editor/section-meta";
import { SlideImageCanvasLayer } from "@/components/editor/slide-image-canvas-layer";
import { SlideScaledFrame, SortableSlideThumbnail } from "@/components/editor/slide-canvas";
import { SlideInspectorPanel } from "@/components/editor/slide-inspector-panel";
import { SongLibraryModal } from "@/components/editor/song-library-modal";
import { demoPrayers, songLibrary as demoSongs } from "@/lib/demo-data";
import { normalizeSongLyrics } from "@/lib/text-normalizer";
import { registerPendingImageFile, validateLocalImageFile } from "@/lib/pending-images";
import type {
  CustomSlideTheme,
  EditableSlideItem,
  MassSection,
  MassThemeId,
  Prayer,
  SlideAspectRatio,
  SlideBackgroundImage,
  SlideFontFamily,
  SlideImageItem,
  SlidePadding,
  SlideTextAlign,
  Song,
} from "@/lib/pptmass-types";
import {
  DEFAULT_CUSTOM_THEME,
  MAX_SLIDE_FONT_PT,
  MAX_TITLE_FONT_PT,
  MIN_SLIDE_FONT_PT,
  MIN_TITLE_FONT_PT,
  SLIDE_DPI,
  buildRepeatChorusOrder,
  clampLineSpacingPt,
  clampSlideFontPt,
  clampTitleFontPt,
  createEditableSlidesFromPrayer,
  createEditableSlidesFromSongOrder,
  createEditableSlidesFromSongPart,
  formatSongPartPrefix,
  getEffectiveEditableSlides,
  getSlideDimensions,
  getSlideFontOption,
  getSlideLayoutBoxes,
  getSlideTypography,
  getTitleTypography,
  normalizeHexColor,
  reflowEditableSlides,
  reorderEditableSlideCluster,
  resolveEffectiveSectionTheme,
  resolveSectionSlidePadding,
  resolveSlideTheme,
  resolveSlideVisibility,
  splitTextIntoSlideChunks,
  type SlideEditOperation,
} from "@/lib/slide-utils";
import { cn, generateUuid } from "@/lib/utils";

function isUntouchedDefaultBody(body: string): boolean {
  const trimmed = body.trim();
  return (
    !trimmed ||
    trimmed === "Nhập nội dung hiển thị trên slide." ||
    trimmed === "Bấm vào đây để nhập nội dung slide..."
  );
}

function isDefaultTextSectionTitle(title: string): boolean {
  const trimmed = title.trim();
  return (
    !trimmed ||
    trimmed === "TIÊU ĐỀ SLIDE" ||
    trimmed === "NỘI DUNG MỚI" ||
    trimmed === "Mục văn bản mới"
  );
}

type SectionStudioEditorProps = {
  section: MassSection;
  /** Tên lưu trữ riêng của Cụm slide đã lưu (khác hoàn toàn với tiêu đề cụm slide). */
  savedSectionTitle?: string;
  onSavedSectionTitleChange?: (nextTitle: string) => void;
  aspectRatio: SlideAspectRatio;
  slidePadding?: Partial<SlidePadding> | null;
  themeId: MassThemeId;
  customTheme?: CustomSlideTheme;
  songs?: Song[];
  prayers?: Prayer[];
  usingDemoSongs?: boolean;
  currentUserId?: string;
  onChange: (nextSection: MassSection) => void;
  onThemeIdChange?: (themeId: MassThemeId) => void;
  /** Áp dụng giao diện slide (themeId + customTheme + ảnh nền nếu có) cho toàn bộ bài trình chiếu (trừ các section Hình ảnh). */
  onApplyThemeToAllSections?: (
    nextThemeId: MassThemeId,
    nextCustomTheme?: CustomSlideTheme,
    nextBgImage?: SlideBackgroundImage,
  ) => void;
  /** Áp dụng toàn bộ cài đặt định dạng (phông, cỡ chữ, giãn dòng, căn lề, màu sắc, giao diện, ảnh nền) cho tất cả slide (trừ section Hình ảnh). */
  onApplyStyleToAllSlides?: (
    sourceSection: Exclude<MassSection, { kind: "image" }>,
    activeBgImage?: SlideBackgroundImage,
  ) => void;
  readOnly?: boolean;
  /** Tiêu đề hiển thị phía trên viewport chính (tuỳ chọn, dùng cho trang /editor). */
  headerSlot?: ReactNode;
  /** Trình cài đặt ảnh tuỳ chỉnh ở cột phải cho section Hình ảnh (VD: áp dụng cho tất cả Ảnh bìa lễ). */
  imageInspectorSlot?: ReactNode;
  /** Chế độ tích hợp trực tiếp làm 2 cột [Giữa | Phải] của trang /editor. */
  workspaceMode?: boolean;
  /** Hiển thị navigator slide và thanh công cụ rút gọn dành riêng cho Focus Mode. */
  focusMode?: boolean;
  /** Chỉ số bắt đầu khi navigator bên ngoài yêu cầu mở một slide cụ thể. */
  initialActiveSlideIndex?: number;
  /** Ẩn cột tùy chỉnh bên phải để mở rộng không gian canvas. */
  hideInspector?: boolean;
  /** Bật/tắt cột tùy chỉnh bên phải. */
  onToggleInspector?: () => void;
  /** Báo ngược chỉ số slide (0-based) đang hiển thị trong section để hỗ trợ "Bắt đầu trình chiếu từ slide hiện tại". */
  onActiveSlideIndexChange?: (slideIndex: number) => void;
};

/**
 * Trình chỉnh sửa Section trực tiếp phong cách PowerPoint/Canva (1:1 với bản xuất .pptx):
 * - Bố cục thường: canvas WYSIWYG, filmstrip tùy chọn và inspector giao cho `SlideInspectorPanel`.
 * - Focus Mode: cột Slide View dọc đảm nhiệm toàn bộ tính năng của dải slide (xem trước thu nhỏ, kéo thả, chọn nhiều, chèn nội dung/lời hát, xóa tiêu đề/xóa tất cả) và thanh tab công cụ đặt ở header sidebar phải.
 * - Chảy chữ 2 chiều (bidirectional reflow) + giữ nguyên căn đều justify & tiền tố câu hát bất biến.
 */
function SectionStudioEditorInner({
  section,
  savedSectionTitle,
  onSavedSectionTitleChange,
  aspectRatio,
  slidePadding,
  themeId,
  customTheme,
  songs = [],
  prayers,
  usingDemoSongs,
  currentUserId,
  onChange,
  onThemeIdChange,
  onApplyThemeToAllSections,
  onApplyStyleToAllSlides,
  readOnly = false,
  headerSlot,
  imageInspectorSlot,
  workspaceMode = false,
  focusMode = false,
  initialActiveSlideIndex = 0,
  hideInspector = false,
  onToggleInspector,
  onActiveSlideIndexChange,
}: SectionStudioEditorProps) {
  const thumbTrackRef = useRef<HTMLDivElement>(null);
  const thumbCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const bodyMirrorRef = useRef<HTMLDivElement>(null);
  const bodyEditableRef = useRef<HTMLDivElement>(null);
  const headingInputRef = useRef<HTMLInputElement>(null);
  const subheadingInputRef = useRef<HTMLInputElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const inlineImageFileInputRef = useRef<HTMLInputElement>(null);
  const pendingCursorRef = useRef<{ slideIdx: number; offset: number } | null>(null);
  const isComposingRef = useRef(false);

  const availableSongsForInsert = useMemo(() => (songs.length > 0 ? songs : demoSongs), [songs]);
  const availablePrayers = useMemo(() => (prayers && prayers.length > 0 ? prayers : demoPrayers), [prayers]);
  const effectiveUsingDemoSongs = usingDemoSongs ?? songs.length === 0;

  const dims = getSlideDimensions(aspectRatio);
  const [draggingSlideId, setDraggingSlideId] = useState<string | null>(null);
  const [draggingClusterIds, setDraggingClusterIds] = useState<string[]>([]);
  const [slideSelection, setSlideSelection] = useState<{
    sectionId: string;
    ids: string[];
    anchorId: string | null;
  }>({ sectionId: section.id, ids: [], anchorId: null });
  const [activeTarget, setActiveTarget] = useState<"title" | "body">("body");
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isEditingSubheading, setIsEditingSubheading] = useState(false);
  const [isEditingBody, setIsEditingBody] = useState(false);
  const [activeSlideIdx, setActiveSlideIdx] = useState(initialActiveSlideIndex);
  const [cursorSyncTick, setCursorSyncTick] = useState(0);
  const [themeFeedback, setThemeFeedback] = useState<string | null>(null);
  const [allSettingsFeedback, setAllSettingsFeedback] = useState<string | null>(null);
  const [showBgUploader, setShowBgUploader] = useState(false);
  const [isBodyOverflowing, setIsBodyOverflowing] = useState(false);
  const [canScrollThumbLeft, setCanScrollThumbLeft] = useState(false);
  const [canScrollThumbRight, setCanScrollThumbRight] = useState(false);
  const [showFilmstrip, setShowFilmstrip] = useState(false);
  const [canvasZoom, setCanvasZoom] = useState(100);
  const [focusTool, setFocusTool] = useState<"content" | "design" | "images">(
    section.kind === "image" ? "images" : "content",
  );

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showClearAllSlidesConfirm, setShowClearAllSlidesConfirm] = useState(false);
  const [showInsertPrayerModal, setShowInsertPrayerModal] = useState(false);
  const [showInsertSongModal, setShowInsertSongModal] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<{ left: number; top: number; width: number; height: number } | null>(
    null,
  );
  const didMarqueeDragRef = useRef(false);

  const thumbSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Section Hình ảnh hoàn toàn độc lập, luôn dùng nền trắng trung tính và không bị ảnh hưởng bởi Giao diện slide
  const resolvedSectionTheme = resolveEffectiveSectionTheme(section, themeId, customTheme);
  const effectiveThemeId: MassThemeId = resolvedSectionTheme.themeId;
  const effectiveCustomTheme: CustomSlideTheme = resolvedSectionTheme.customTheme ?? DEFAULT_CUSTOM_THEME;
  const resolvedTheme = resolveSlideTheme(effectiveThemeId, effectiveCustomTheme);
  const linkedSong = useMemo(
    () => (section.kind === "song" ? songs.find((item) => item.id === section.songId) : undefined),
    [section, songs],
  );

  const effectiveSlidePadding = useMemo(
    () => resolveSectionSlidePadding(section, slidePadding),
    [section, slidePadding],
  );

  // Danh sách slide đã luôn được reflow 2 chiều để không tràn viewport
  const editableSlides = useMemo(() => {
    if (section.kind === "image") return [];
    const base = getEffectiveEditableSlides(section, linkedSong, aspectRatio);
    return reflowEditableSlides(
      base,
      section,
      aspectRatio,
      undefined,
      activeSlideIdx,
      isEditingBody ? activeSlideIdx : undefined,
      effectiveSlidePadding,
    ).slides;
  }, [section, linkedSong, aspectRatio, activeSlideIdx, isEditingBody, effectiveSlidePadding]);

  const safeSlideIdx =
    section.kind === "image" ? 0 : Math.min(activeSlideIdx, Math.max(0, editableSlides.length - 1));
  const activeEditableSlide: EditableSlideItem | undefined = editableSlides[safeSlideIdx];

  const selectedOrderedIds = useMemo(() => {
    if (section.kind === "image" || editableSlides.length === 0) return [];
    if (slideSelection.sectionId === section.id && slideSelection.ids.length > 0) {
      const pickedSet = new Set(slideSelection.ids);
      const validOrdered = editableSlides.filter((s) => pickedSet.has(s.id)).map((s) => s.id);
      if (validOrdered.length > 0) return validOrdered;
    }
    return activeEditableSlide ? [activeEditableSlide.id] : [];
  }, [section.kind, section.id, editableSlides, slideSelection, activeEditableSlide]);

  const selectedIdSet = useMemo(() => new Set(selectedOrderedIds), [selectedOrderedIds]);
  const hasMultiSelection = selectedOrderedIds.length > 1;
  const draggingClusterSet = useMemo(() => new Set(draggingClusterIds), [draggingClusterIds]);
  const selectionAnchorIdx = useMemo(() => {
    if (slideSelection.sectionId === section.id && slideSelection.anchorId) {
      const found = editableSlides.findIndex((s) => s.id === slideSelection.anchorId);
      if (found >= 0) return found;
    }
    return safeSlideIdx;
  }, [slideSelection, section.id, editableSlides, safeSlideIdx]);

  useEffect(() => {
    if (!hasMultiSelection) return;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        const activeId = activeEditableSlide?.id ?? null;
        setSlideSelection({ sectionId: section.id, ids: activeId ? [activeId] : [], anchorId: activeId });
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasMultiSelection, activeEditableSlide?.id, section.id]);

  useEffect(() => {
    onActiveSlideIndexChange?.(safeSlideIdx);
  }, [safeSlideIdx, onActiveSlideIndexChange]);

  const titleFont: SlideFontFamily =
    section.kind === "text"
      ? (section.titleFontFamily ?? section.style.titleFontFamily ?? "Arial")
      : section.kind !== "image"
        ? (section.style.titleFontFamily ?? "Arial")
        : "Arial";
  const bodyFont: SlideFontFamily = section.kind !== "image" ? (section.style.fontFamily ?? "Arial") : "Arial";

  const { showHeading: showHeadingOnActiveSlide, showBody: showBodyOnActiveSlide } =
    section.kind === "image" || !activeEditableSlide
      ? { showHeading: false, showBody: false }
      : resolveSlideVisibility(section, activeEditableSlide, safeSlideIdx);

  // Slide tiêu đề riêng (chỉ hiện tiêu đề, ẩn nội dung) có cỡ chữ mặc định là 70pt
  const isActiveSlideTitleOnly = showHeadingOnActiveSlide && !showBodyOnActiveSlide;
  const rawCustomTitlePt =
    section.kind === "text"
      ? (section.titleFontSizePt ?? section.style.titleFontSizePt)
      : section.kind !== "image"
        ? section.style.titleFontSizePt
        : undefined;
  const rawCustomTitleLinePt =
    section.kind === "text"
      ? (section.titleLineSpacingPt ?? section.style.titleLineSpacingPt)
      : section.kind !== "image"
        ? section.style.titleLineSpacingPt
        : undefined;

  const titleTypo =
    isActiveSlideTitleOnly && rawCustomTitlePt === undefined
      ? getTitleTypography("xlarge", 70, rawCustomTitleLinePt)
      : section.kind === "text"
        ? getTitleTypography(section.titleFontSize ?? "large", rawCustomTitlePt, rawCustomTitleLinePt)
        : section.kind !== "image"
          ? getTitleTypography("large", rawCustomTitlePt, rawCustomTitleLinePt)
          : getTitleTypography("large");

  const bodyTypo =
    section.kind !== "image"
      ? getSlideTypography(section.style.fontSize, section.style.fontSizePt, section.style.lineSpacingPt)
      : getSlideTypography("xlarge");

  const titleAlign: SlideTextAlign =
    section.kind === "text"
      ? (section.titleAlign ?? section.style.titleAlign ?? "center")
      : section.kind !== "image"
        ? (section.style.titleAlign ?? "center")
        : "center";
  const bodyAlign: SlideTextAlign = section.kind !== "image" ? (section.style.textAlign ?? "justify") : "justify";

  const titleColor =
    section.kind === "text"
      ? (section.titleColor ?? section.style.titleColor)
      : section.kind !== "image"
        ? section.style.titleColor
        : undefined;
  const bodyColor =
    section.kind === "text"
      ? (section.contentColor ?? section.style.contentColor)
      : section.kind !== "image"
        ? section.style.contentColor
        : undefined;

  const boxes = getSlideLayoutBoxes(
    aspectRatio,
    section.kind === "image" ? true : showHeadingOnActiveSlide,
    section.kind === "image" ? false : showBodyOnActiveSlide,
    effectiveSlidePadding,
  );
  const bodyBoxHeightPx = (boxes.bodyBox?.h ?? 5.4) * SLIDE_DPI;

  const activeBgImage = activeEditableSlide?.backgroundImage;
  const showPartPrefix = section.kind === "song";
  const activeHeadingValue = activeEditableSlide?.heading ?? section.title;
  const activeSubheadingValue = activeEditableSlide?.subheading ?? "";
  const showSubheadingOnActiveSlide = Boolean(
    showHeadingOnActiveSlide && !showBodyOnActiveSlide && activeEditableSlide?.showSubheading,
  );
  const subheadingPt = Math.max(20, Math.round(titleTypo.fontSizePt * 0.65));
  const subheadingLinePt = Math.max(24, Math.round(subheadingPt * 1.2));
  const activeBodyValue = activeEditableSlide?.body ?? "";
  const activeBodyPrefix = showPartPrefix ? activeEditableSlide?.bodyPrefix : undefined;

  // Đo tràn khung thực tế trên slide hiện tại (dự phòng khi font/glyph cực lớn vượt khung)
  useEffect(() => {
    const mirror = bodyMirrorRef.current;
    if (!mirror || !showBodyOnActiveSlide) {
      setIsBodyOverflowing(false);
      return;
    }

    const checkOverflow = () => {
      setIsBodyOverflowing(mirror.scrollHeight > bodyBoxHeightPx + 6);
    };

    checkOverflow();
    const observer = new ResizeObserver(checkOverflow);
    observer.observe(mirror);
    return () => observer.disconnect();
  }, [
    showBodyOnActiveSlide,
    bodyBoxHeightPx,
    activeEditableSlide?.body,
    activeBodyPrefix,
    bodyTypo.fontSizePt,
    bodyTypo.lineSpacingPt,
    bodyFont,
    bodyAlign,
    aspectRatio,
  ]);

  const effectiveTarget: "title" | "body" =
    activeTarget === "title" && showHeadingOnActiveSlide ? "title" : showBodyOnActiveSlide ? "body" : "title";

  const ribbonFont = effectiveTarget === "title" ? titleFont : bodyFont;
  const ribbonPt = effectiveTarget === "title" ? titleTypo.fontSizePt : bodyTypo.fontSizePt;
  const ribbonMinPt = effectiveTarget === "title" ? MIN_TITLE_FONT_PT : MIN_SLIDE_FONT_PT;
  const ribbonMaxPt = effectiveTarget === "title" ? MAX_TITLE_FONT_PT : MAX_SLIDE_FONT_PT;
  const ribbonLinePt = effectiveTarget === "title" ? titleTypo.lineSpacingPt : bodyTypo.lineSpacingPt;
  const ribbonMinLinePt = Math.max(16, Math.round(ribbonPt * 0.85));
  const ribbonMaxLinePt = Math.round(ribbonPt * 2.5);
  const ribbonAlign = effectiveTarget === "title" ? titleAlign : bodyAlign;
  const ribbonColor = effectiveTarget === "title" ? titleColor : bodyColor;
  const ribbonDefaultHex = effectiveTarget === "title" ? "#dc2626" : "#0f172a";
  const pickerColor = normalizeHexColor(ribbonColor ?? ribbonDefaultHex, ribbonDefaultHex);

  // Đồng bộ DOM của khung contentEditable (giữ 100% căn đều justify + tiền tố ĐK:/1./2. bất biến) và phục hồi con trỏ
  useLayoutEffect(() => {
    if (readOnly || section.kind === "image" || !showBodyOnActiveSlide) return;
    const el = bodyEditableRef.current;
    if (!el || isComposingRef.current) return;

    const prefixClassName = cn("select-none", !titleColor && resolvedTheme.titleClass);
    const didRebuild = syncEditableBodyDom(el, activeBodyValue, activeBodyPrefix, prefixClassName, titleColor);

    const pending = pendingCursorRef.current;
    if (pending && pending.slideIdx === safeSlideIdx) {
      pendingCursorRef.current = null;
      if (document.activeElement !== el) {
        el.focus();
      }
      setEditableCaret(el, pending.offset);
    } else if (didRebuild && document.activeElement === el) {
      setEditableCaret(el, activeBodyValue.length);
    }
  }, [
    readOnly,
    section.kind,
    showBodyOnActiveSlide,
    safeSlideIdx,
    activeBodyValue,
    activeBodyPrefix,
    titleColor,
    resolvedTheme.titleClass,
    editableSlides.length,
    cursorSyncTick,
  ]);

  // Theo dõi khả năng trượt trái/phải của dải hình thu nhỏ
  useEffect(() => {
    const track = thumbTrackRef.current;
    if (!track || section.kind === "image") return;

    const syncScrollState = () => {
      setCanScrollThumbLeft(track.scrollLeft > 4);
      setCanScrollThumbRight(track.scrollLeft + track.clientWidth < track.scrollWidth - 4);
    };

    syncScrollState();
    track.addEventListener("scroll", syncScrollState, { passive: true });
    const observer = new ResizeObserver(syncScrollState);
    observer.observe(track);
    return () => {
      track.removeEventListener("scroll", syncScrollState);
      observer.disconnect();
    };
  }, [section.kind, editableSlides.length, aspectRatio]);

  // Tự động trượt dải hình thu nhỏ đưa thumbnail đang chọn vào khung nhìn
  useEffect(() => {
    if (section.kind === "image" || draggingSlideId) return;
    const track = thumbTrackRef.current;
    const activeId = activeEditableSlide?.id;
    const card = activeId ? thumbCardRefs.current.get(activeId) : undefined;
    if (!track || !card) return;

    const cardLeft = card.offsetLeft;
    const cardRight = cardLeft + card.offsetWidth;
    if (cardLeft < track.scrollLeft) {
      track.scrollTo({ left: Math.max(0, cardLeft - 8), behavior: "smooth" });
    } else if (cardRight > track.scrollLeft + track.clientWidth) {
      track.scrollTo({ left: cardRight - track.clientWidth + 8, behavior: "smooth" });
    }
  }, [section.kind, activeEditableSlide?.id, editableSlides.length, draggingSlideId]);

  function scrollThumbTrack(direction: -1 | 1) {
    const track = thumbTrackRef.current;
    if (!track) return;
    const step = Math.max(240, Math.round(track.clientWidth * 0.72));
    track.scrollBy({ left: direction * step, behavior: "smooth" });
  }

  function registerThumbEl(id: string, el: HTMLDivElement | null) {
    if (el) {
      thumbCardRefs.current.set(id, el);
    } else {
      thumbCardRefs.current.delete(id);
    }
  }

  function selectSlide(idx: number, focusBody = false) {
    if (editableSlides.length === 0) {
      setActiveSlideIdx(0);
      setSlideSelection({ sectionId: section.id, ids: [], anchorId: null });
      setIsEditingBody(false);
      return;
    }
    const clamped = Math.min(Math.max(0, idx), editableSlides.length - 1);
    setActiveSlideIdx(clamped);
    const targetSlide = editableSlides[clamped];
    if (targetSlide) {
      setSlideSelection({ sectionId: section.id, ids: [targetSlide.id], anchorId: targetSlide.id });
    }
    if (targetSlide?.showBody === false) {
      setActiveTarget("title");
      setIsEditingBody(false);
      return;
    }
    if (focusBody && !readOnly) {
      const targetBody = targetSlide?.body ?? "";
      pendingCursorRef.current = { slideIdx: clamped, offset: targetBody.length };
      setCursorSyncTick((tick) => tick + 1);
      setActiveTarget("body");
      setIsEditingBody(true);
    } else {
      setActiveTarget("body");
      setIsEditingBody(false);
    }
  }

  function handleThumbnailClick(idx: number, event: MouseEvent<HTMLElement>) {
    if (didMarqueeDragRef.current) {
      didMarqueeDragRef.current = false;
      return;
    }
    const clicked = editableSlides[idx];
    if (!clicked) return;

    // Giữ Shift + bấm: chọn toàn bộ dải slide từ điểm neo đến slide vừa bấm
    if (event.shiftKey && !readOnly) {
      event.preventDefault();
      const start = Math.min(selectionAnchorIdx, idx);
      const end = Math.max(selectionAnchorIdx, idx);
      const rangeIds = editableSlides.slice(start, end + 1).map((s) => s.id);
      const anchorId = editableSlides[selectionAnchorIdx]?.id ?? clicked.id;
      setSlideSelection({ sectionId: section.id, ids: rangeIds, anchorId });
      setActiveSlideIdx(idx);
      setIsEditingBody(false);
      return;
    }

    // Giữ Ctrl/Cmd + bấm: thêm hoặc bỏ chọn từng slide riêng lẻ
    if ((event.ctrlKey || event.metaKey) && !readOnly) {
      event.preventDefault();
      const nextSet = new Set(selectedIdSet);
      let nextActiveIdx = idx;
      if (nextSet.has(clicked.id)) {
        if (nextSet.size > 1) {
          nextSet.delete(clicked.id);
          const remainingFirstIdx = editableSlides.findIndex((s) => nextSet.has(s.id));
          nextActiveIdx = remainingFirstIdx >= 0 ? remainingFirstIdx : 0;
        }
      } else {
        nextSet.add(clicked.id);
      }
      const nextOrdered = editableSlides.filter((s) => nextSet.has(s.id)).map((s) => s.id);
      const nextAnchorId = editableSlides[nextActiveIdx]?.id ?? nextOrdered[0] ?? null;
      setSlideSelection({ sectionId: section.id, ids: nextOrdered, anchorId: nextAnchorId });
      setActiveSlideIdx(nextActiveIdx);
      setIsEditingBody(false);
      return;
    }

    selectSlide(idx, true);
  }

  function clearMultiSelection() {
    const activeId = activeEditableSlide?.id ?? null;
    setSlideSelection({ sectionId: section.id, ids: activeId ? [activeId] : [], anchorId: activeId });
  }

  /** Kéo chuột tạo khung chọn nhanh nhiều slide trên dải hình thu nhỏ (tự động cuộn ngang khi kéo sát 2 mép). */
  function handleThumbTrackPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (readOnly || event.button !== 0 || editableSlides.length === 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-thumb-drag-handle="true"], [data-thumb-action="true"], button')) {
      return;
    }

    const track = thumbTrackRef.current;
    if (!track) return;

    const initialRect = track.getBoundingClientRect();
    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startContentX = startClientX - initialRect.left + track.scrollLeft;
    const startContentY = startClientY - initialRect.top + track.scrollTop;

    let latestClientX = startClientX;
    let latestClientY = startClientY;
    let isSelecting = false;
    let rafId: number | null = null;

    const updateSelectionFromPointer = () => {
      const rect = track.getBoundingClientRect();
      const curContentX = latestClientX - rect.left + track.scrollLeft;
      const curContentY = latestClientY - rect.top + track.scrollTop;

      const selMinX = Math.min(startContentX, curContentX);
      const selMaxX = Math.max(startContentX, curContentX);
      const selMinY = Math.min(startContentY, curContentY);
      const selMaxY = Math.max(startContentY, curContentY);

      const visStartX = startContentX - track.scrollLeft;
      const visCurX = curContentX - track.scrollLeft;
      const visStartY = startContentY - track.scrollTop;
      const visCurY = curContentY - track.scrollTop;
      const boxLeft = Math.max(0, Math.min(visStartX, visCurX));
      const boxRight = Math.min(rect.width, Math.max(visStartX, visCurX));
      const boxTop = Math.max(0, Math.min(visStartY, visCurY));
      const boxBottom = Math.min(rect.height, Math.max(visStartY, visCurY));

      setMarqueeBox({
        left: boxLeft,
        top: boxTop,
        width: Math.max(0, boxRight - boxLeft),
        height: Math.max(0, boxBottom - boxTop),
      });

      const hitIds: string[] = [];
      for (const slide of editableSlides) {
        const cardEl = thumbCardRefs.current.get(slide.id);
        if (!cardEl) continue;
        const cardRect = cardEl.getBoundingClientRect();
        const cardLeft = cardRect.left - rect.left + track.scrollLeft;
        const cardRight = cardLeft + cardRect.width;
        const cardTop = cardRect.top - rect.top + track.scrollTop;
        const cardBottom = cardTop + cardRect.height;
        if (cardRight >= selMinX && cardLeft <= selMaxX && cardBottom >= selMinY && cardTop <= selMaxY) {
          hitIds.push(slide.id);
        }
      }

      if (hitIds.length > 0) {
        setSlideSelection({ sectionId: section.id, ids: hitIds, anchorId: hitIds[0] });
        const firstIdx = editableSlides.findIndex((s) => s.id === hitIds[0]);
        if (firstIdx >= 0) setActiveSlideIdx(firstIdx);
        setIsEditingBody(false);
      }
    };

    const tickAutoScroll = () => {
      if (!isSelecting) return;
      const rect = track.getBoundingClientRect();
      const edgeZone = 36;
      let deltaX = 0;
      let deltaY = 0;
      if (latestClientX > rect.right - edgeZone) {
        deltaX = Math.min(18, Math.ceil((latestClientX - (rect.right - edgeZone)) * 0.45));
      } else if (latestClientX < rect.left + edgeZone) {
        deltaX = -Math.min(18, Math.ceil((rect.left + edgeZone - latestClientX) * 0.45));
      }
      if (latestClientY > rect.bottom - edgeZone) {
        deltaY = Math.min(18, Math.ceil((latestClientY - (rect.bottom - edgeZone)) * 0.45));
      } else if (latestClientY < rect.top + edgeZone) {
        deltaY = -Math.min(18, Math.ceil((rect.top + edgeZone - latestClientY) * 0.45));
      }
      let scrolled = false;
      if (deltaX !== 0) {
        const prevX = track.scrollLeft;
        track.scrollLeft += deltaX;
        if (track.scrollLeft !== prevX) scrolled = true;
      }
      if (deltaY !== 0) {
        const prevY = track.scrollTop;
        track.scrollTop += deltaY;
        if (track.scrollTop !== prevY) scrolled = true;
      }
      if (scrolled) {
        updateSelectionFromPointer();
      }
      rafId = window.requestAnimationFrame(tickAutoScroll);
    };

    const handlePointerMove = (moveEvent: globalThis.PointerEvent) => {
      latestClientX = moveEvent.clientX;
      latestClientY = moveEvent.clientY;
      if (!isSelecting) {
        const dx = Math.abs(latestClientX - startClientX);
        const dy = Math.abs(latestClientY - startClientY);
        if (dx < 6 && dy < 6) return;
        isSelecting = true;
        didMarqueeDragRef.current = true;
        rafId = window.requestAnimationFrame(tickAutoScroll);
      }
      moveEvent.preventDefault();
      updateSelectionFromPointer();
    };

    const handlePointerUp = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      setMarqueeBox(null);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      if (isSelecting) {
        window.setTimeout(() => {
          didMarqueeDragRef.current = false;
        }, 0);
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: false });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
  }

  function commitSlides(nextSlides: EditableSlideItem[], extraPatch?: Partial<MassSection>) {
    if (readOnly || section.kind === "image") return;
    const candidateSection =
      section.kind === "text"
        ? {
            ...section,
            ...(extraPatch as Partial<Extract<MassSection, { kind: "text" }>>),
            slides: nextSlides,
            content: nextSlides[0]?.body ?? section.content,
          }
        : section.kind === "prayer"
          ? {
              ...section,
              ...(extraPatch as Partial<Extract<MassSection, { kind: "prayer" }>>),
              slides: nextSlides,
            }
          : {
              ...section,
              ...(extraPatch as Partial<Extract<MassSection, { kind: "song" }>>),
              slides: nextSlides,
            };

    const { slides: reflowedSlides, targetSlideIndex, didMerge } = reflowEditableSlides(
      nextSlides,
      candidateSection,
      aspectRatio,
      undefined,
      safeSlideIdx,
      undefined,
      effectiveSlidePadding,
    );
    if (didMerge) {
      setActiveSlideIdx(targetSlideIndex);
    }

    if (candidateSection.kind === "text") {
      onChange({ ...candidateSection, slides: reflowedSlides, content: reflowedSlides[0]?.body ?? candidateSection.content });
      return;
    }
    onChange({ ...candidateSection, slides: reflowedSlides });
  }

  function updateActiveSlide(patch: Partial<EditableSlideItem>) {
    if (readOnly || section.kind === "image" || editableSlides.length === 0) return;
    const nextSlides = editableSlides.map((item, idx) => (idx === safeSlideIdx ? { ...item, ...patch } : item));
    commitSlides(nextSlides);
  }

  /** Ghi vị trí/kích thước ảnh vào slide đang chọn để chúng còn nguyên sau khi đổi slide hoặc lưu bài. */
  function updateActiveSlideImages(images: SlideImageItem[]) {
    updateActiveSlide({ images: images.length > 0 ? images : undefined });
  }

  function runBodyEditOp(op: SlideEditOperation) {
    if (readOnly || section.kind === "image" || editableSlides.length === 0) return;
    const result = reflowEditableSlides(
      editableSlides,
      section,
      aspectRatio,
      op,
      undefined,
      undefined,
      effectiveSlidePadding,
    );

    if (section.kind === "text") {
      onChange({ ...section, slides: result.slides, content: result.slides[0]?.body ?? section.content });
    } else {
      onChange({ ...section, slides: result.slides });
    }

    if (result.targetCursorOffset !== null) {
      pendingCursorRef.current = { slideIdx: result.targetSlideIndex, offset: result.targetCursorOffset };
      setCursorSyncTick((tick) => tick + 1);
    }
    if (result.targetSlideIndex !== safeSlideIdx) {
      setActiveSlideIdx(result.targetSlideIndex);
    }
    setIsEditingBody(true);
  }

  function handleEditableBodyInput() {
    if (isComposingRef.current) return;
    const el = bodyEditableRef.current;
    if (!el) return;
    const { text, start } = readEditableBodyState(el);
    const nextBody = section.kind === "song" ? normalizeSongLyrics(text) : text;
    const cursorOffset = section.kind === "song" ? normalizeSongLyrics(text.slice(0, start)).length : start;
    runBodyEditOp({
      kind: "replaceBody",
      slideIndex: safeSlideIdx,
      nextBody,
      cursorOffset,
    });
  }

  function handleEditableBodyPaste(event: ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    const el = bodyEditableRef.current;
    if (!el) return;
    const pasted = event.clipboardData.getData("text/plain").replace(/\r\n/g, "\n");
    const { text, start, end } = readEditableBodyState(el);
    const rawNextBody = text.slice(0, start) + pasted + text.slice(end);
    const nextBody = section.kind === "song" ? normalizeSongLyrics(rawNextBody) : rawNextBody;
    const cursorOffset =
      section.kind === "song" ? normalizeSongLyrics(rawNextBody.slice(0, start + pasted.length)).length : start + pasted.length;
    runBodyEditOp({
      kind: "replaceBody",
      slideIndex: safeSlideIdx,
      nextBody,
      cursorOffset,
    });
  }

  function handleEditableBodyMouseUp() {
    const el = bodyEditableRef.current;
    if (!el || !activeBodyPrefix) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return;
    const range = selection.getRangeAt(0);
    const prefixEl = el.querySelector('[data-slide-prefix="true"]');
    if (
      prefixEl &&
      (prefixEl.contains(range.startContainer) || (range.startContainer === el && range.startOffset === 0))
    ) {
      setEditableCaret(el, 0);
    }
  }

  function handleEditableBodyKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || isComposingRef.current) return;
    if (event.key === "Escape") {
      event.currentTarget.blur();
      setIsEditingBody(false);
      return;
    }

    const el = event.currentTarget;
    const { text, start, end } = readEditableBodyState(el);
    const hasSelection = start !== end;

    if (event.key === "Enter") {
      event.preventDefault();
      const nextBody = text.slice(0, start) + "\n" + text.slice(end);
      runBodyEditOp({
        kind: "replaceBody",
        slideIndex: safeSlideIdx,
        nextBody,
        cursorOffset: start + 1,
      });
      return;
    }

    if (hasSelection) return;

    if (event.key === "Delete" && start === text.length && safeSlideIdx < editableSlides.length - 1) {
      event.preventDefault();
      runBodyEditOp({ kind: "forwardDeleteAtEnd", slideIndex: safeSlideIdx });
      return;
    }

    if (event.key === "Backspace" && start === 0) {
      event.preventDefault();
      if (safeSlideIdx > 0 && !activeBodyPrefix) {
        runBodyEditOp({ kind: "backspaceAtStart", slideIndex: safeSlideIdx });
      }
      return;
    }

    if (event.key === "ArrowRight" && start === text.length && safeSlideIdx < editableSlides.length - 1) {
      event.preventDefault();
      pendingCursorRef.current = { slideIdx: safeSlideIdx + 1, offset: 0 };
      setCursorSyncTick((tick) => tick + 1);
      setActiveSlideIdx(safeSlideIdx + 1);
      setIsEditingBody(true);
      return;
    }

    if (event.key === "ArrowLeft" && start === 0) {
      event.preventDefault();
      if (safeSlideIdx > 0) {
        const prevLen = editableSlides[safeSlideIdx - 1]?.body.length ?? 0;
        pendingCursorRef.current = { slideIdx: safeSlideIdx - 1, offset: prevLen };
        setCursorSyncTick((tick) => tick + 1);
        setActiveSlideIdx(safeSlideIdx - 1);
        setIsEditingBody(true);
      }
    }
  }

  function commitStyleChange(nextSection: Exclude<MassSection, { kind: "image" }>) {
    const { slides: reflowedSlides, targetSlideIndex } = reflowEditableSlides(
      editableSlides,
      nextSection,
      aspectRatio,
      undefined,
      safeSlideIdx,
      undefined,
      effectiveSlidePadding,
    );
    setActiveSlideIdx(targetSlideIndex);

    if (nextSection.kind === "text") {
      onChange({ ...nextSection, slides: reflowedSlides, content: reflowedSlides[0]?.body ?? nextSection.content });
      return;
    }
    onChange({ ...nextSection, slides: reflowedSlides });
  }

  function updateRibbonFont(nextFont: SlideFontFamily) {
    if (readOnly || section.kind === "image") return;
    if (effectiveTarget === "title") {
      if (section.kind === "text") {
        onChange({ ...section, titleFontFamily: nextFont, style: { ...section.style, titleFontFamily: nextFont } });
      } else {
        onChange({ ...section, style: { ...section.style, titleFontFamily: nextFont } });
      }
      return;
    }
    commitStyleChange({ ...section, style: { ...section.style, fontFamily: nextFont } });
  }

  function updateRibbonPt(nextPt: number) {
    if (readOnly || section.kind === "image") return;
    if (effectiveTarget === "title") {
      const clamped = clampTitleFontPt(nextPt);
      const scaledLine =
        typeof rawCustomTitleLinePt === "number"
          ? clampLineSpacingPt(Math.round(clamped * (titleTypo.lineSpacingPt / titleTypo.fontSizePt)), clamped)
          : undefined;
      if (section.kind === "text") {
        onChange({
          ...section,
          titleFontSizePt: clamped,
          titleLineSpacingPt: scaledLine,
          style: { ...section.style, titleFontSizePt: clamped, titleLineSpacingPt: scaledLine },
        });
      } else {
        onChange({
          ...section,
          style: { ...section.style, titleFontSizePt: clamped, titleLineSpacingPt: scaledLine },
        });
      }
      return;
    }
    const clamped = clampSlideFontPt(nextPt);
    const scaledLine =
      typeof section.style.lineSpacingPt === "number"
        ? clampLineSpacingPt(Math.round(clamped * (bodyTypo.lineSpacingPt / bodyTypo.fontSizePt)), clamped)
        : undefined;
    commitStyleChange({ ...section, style: { ...section.style, fontSizePt: clamped, lineSpacingPt: scaledLine } });
  }

  function updateRibbonLinePt(nextLinePt: number) {
    if (readOnly || section.kind === "image") return;
    const clamped = clampLineSpacingPt(nextLinePt, ribbonPt);
    if (effectiveTarget === "title") {
      if (section.kind === "text") {
        onChange({
          ...section,
          titleLineSpacingPt: clamped,
          style: { ...section.style, titleLineSpacingPt: clamped },
        });
      } else {
        onChange({ ...section, style: { ...section.style, titleLineSpacingPt: clamped } });
      }
      return;
    }
    commitStyleChange({ ...section, style: { ...section.style, lineSpacingPt: clamped } });
  }

  function selectSectionTheme(nextThemeId: MassThemeId) {
    if (readOnly || section.kind === "image") return;
    setThemeFeedback(null);
    setAllSettingsFeedback(null);
    if (onThemeIdChange && !workspaceMode && !onApplyThemeToAllSections) {
      onThemeIdChange(nextThemeId);
    }
    onChange({
      ...section,
      themeId: nextThemeId,
      customTheme: nextThemeId === "custom" ? { ...effectiveCustomTheme } : undefined,
    });
  }

  function updateSectionCustomTheme(patch: Partial<CustomSlideTheme>) {
    if (readOnly || section.kind === "image") return;
    setThemeFeedback(null);
    setAllSettingsFeedback(null);
    onChange({
      ...section,
      themeId: "custom",
      customTheme: { ...effectiveCustomTheme, ...patch },
    });
  }

  function handleApplyThemeToCurrentSection() {
    if (readOnly || section.kind === "image") return;
    const targetBg = activeBgImage ? { ...activeBgImage } : undefined;
    const syncedSlides = editableSlides.map((s) => ({
      ...s,
      backgroundImage: targetBg ? { ...targetBg } : undefined,
    }));
    onChange({
      ...section,
      themeId: effectiveThemeId,
      customTheme: effectiveThemeId === "custom" ? { ...effectiveCustomTheme } : undefined,
      slides: syncedSlides,
    });
    setThemeFeedback(
      targetBg
        ? `Đã áp dụng giao diện và ảnh nền (độ rõ ${targetBg.opacity}%) cho cả ${syncedSlides.length} slide trong mục này.`
        : `Đã áp dụng giao diện cho cả ${syncedSlides.length} slide trong mục này.`,
    );
  }

  function handleApplyThemeToAll() {
    if (readOnly || section.kind === "image") return;
    const targetBg = activeBgImage ? { ...activeBgImage } : undefined;
    if (onApplyThemeToAllSections) {
      onApplyThemeToAllSections(
        effectiveThemeId,
        effectiveThemeId === "custom" ? { ...effectiveCustomTheme } : undefined,
        targetBg,
      );
      setThemeFeedback("Đã áp dụng giao diện và ảnh nền cho toàn bộ bài trình chiếu.");
      return;
    }
    const syncedSlides = editableSlides.map((s) => ({
      ...s,
      backgroundImage: targetBg ? { ...targetBg } : undefined,
    }));
    onChange({
      ...section,
      themeId: effectiveThemeId,
      customTheme: effectiveThemeId === "custom" ? { ...effectiveCustomTheme } : undefined,
      slides: syncedSlides,
    });
  }

  function handleApplyAllSettingsToAllSlides() {
    if (readOnly || section.kind === "image") return;
    const targetBg = activeBgImage ? { ...activeBgImage } : undefined;
    const syncedSlides = editableSlides.map((s) => ({
      ...s,
      backgroundImage: targetBg ? { ...targetBg } : undefined,
    }));
    const updatedSection: Exclude<MassSection, { kind: "image" }> = {
      ...section,
      themeId: effectiveThemeId,
      customTheme: effectiveThemeId === "custom" ? { ...effectiveCustomTheme } : undefined,
      slides: syncedSlides,
    };
    if (onApplyStyleToAllSlides) {
      onApplyStyleToAllSlides(updatedSection, targetBg);
      setAllSettingsFeedback("Đã áp dụng định dạng này cho toàn bộ bài trình chiếu.");
    } else {
      onChange(updatedSection);
      setAllSettingsFeedback(`Đã áp dụng định dạng này cho cả ${syncedSlides.length} slide trong mục này.`);
    }
  }

  function updateRibbonAlign(nextAlign: SlideTextAlign) {
    if (readOnly || section.kind === "image") return;
    if (effectiveTarget === "title") {
      if (section.kind === "text") {
        onChange({ ...section, titleAlign: nextAlign, style: { ...section.style, titleAlign: nextAlign } });
      } else {
        onChange({ ...section, style: { ...section.style, titleAlign: nextAlign } });
      }
      return;
    }
    onChange({ ...section, style: { ...section.style, textAlign: nextAlign } });
  }

  function updateRibbonColor(nextColor: string | undefined) {
    if (readOnly || section.kind === "image") return;
    if (effectiveTarget === "title") {
      if (section.kind === "text") {
        onChange({ ...section, titleColor: nextColor, style: { ...section.style, titleColor: nextColor } });
      } else {
        onChange({ ...section, style: { ...section.style, titleColor: nextColor } });
      }
      return;
    }
    if (section.kind === "text") {
      onChange({ ...section, contentColor: nextColor, style: { ...section.style, contentColor: nextColor } });
    } else {
      onChange({ ...section, style: { ...section.style, contentColor: nextColor } });
    }
  }

  // Nhận diện chế độ Tiêu đề hiện tại của section:
  // 1) `hasDedicatedTitleSlide`: Slide 1 là slide tiêu đề riêng (chỉ có tiêu đề, ẩn nội dung), các slide sau ẩn tiêu đề.
  // 2) `hasFirstSlideInlineTitle`: Slide 1 hiện cả tiêu đề lẫn nội dung, các slide sau ẩn tiêu đề.
  const firstSlideVis =
    section.kind !== "image" && editableSlides.length >= 1
      ? resolveSlideVisibility(section, editableSlides[0], 0)
      : { showHeading: false, showBody: false };
  const hasDedicatedTitleSlide = firstSlideVis.showHeading && !firstSlideVis.showBody;
  const hasFirstSlideInlineTitle = firstSlideVis.showHeading && firstSlideVis.showBody;
  /** Thêm vùng tiêu đề vào slide đang chọn mà không tạo slide mới. */
  function addHeadingToActiveSlide() {
    if (readOnly || section.kind === "image" || editableSlides.length === 0 || !activeEditableSlide) return;
    if (showHeadingOnActiveSlide || !showBodyOnActiveSlide) return;

    const nextHeading = (activeEditableSlide.heading ?? section.title).trim() || "TIÊU ĐỀ MỚI";
    const nextSlides = editableSlides.map((item, idx) =>
      idx === safeSlideIdx
        ? {
            ...item,
            heading: nextHeading,
            showHeading: true,
            showBody: true,
            flowWithPrev: false,
            joinSeparator: undefined,
          }
        : item,
    );
    commitSlides(
      nextSlides,
      safeSlideIdx === 0 && section.kind === "text" ? ({ showTitle: true } as Partial<MassSection>) : undefined,
    );
    setActiveTarget("title");
    setTimeout(() => headingInputRef.current?.focus(), 0);
  }

  function removeHeadingFromActiveSlide() {
    if (readOnly || section.kind === "image" || editableSlides.length === 0 || !activeEditableSlide) return;
    if (!showHeadingOnActiveSlide || !showBodyOnActiveSlide) return;

    const nextSlides = editableSlides.map((item, idx) =>
      idx === safeSlideIdx ? { ...item, heading: "", showHeading: false } : item,
    );
    commitSlides(
      nextSlides,
      safeSlideIdx === 0 && section.kind === "text" ? ({ showTitle: false } as Partial<MassSection>) : undefined,
    );
    setIsEditingTitle(false);
    setActiveTarget("body");
  }

  function stageLocalImage(file: File): string | null {
    const validationError = validateLocalImageFile(file);
    if (validationError) {
      setUploadError(validationError);
      return null;
    }
    setUploadError(null);
    return registerPendingImageFile(file);
  }

  function handleMainImageUpload(file: File) {
    if (readOnly || section.kind !== "image") return;
    const blobUrl = stageLocalImage(file);
    if (imageFileInputRef.current) imageFileInputRef.current.value = "";
    if (blobUrl) onChange({ ...section, imageUrl: blobUrl });
  }

  function handleBgImageUpload(file: File) {
    if (readOnly || section.kind === "image") return;
    const blobUrl = stageLocalImage(file);
    if (bgFileInputRef.current) bgFileInputRef.current.value = "";
    if (!blobUrl) return;

    const nextBg: SlideBackgroundImage = {
      url: blobUrl,
      opacity: activeBgImage?.opacity ?? 25,
      fit: activeBgImage?.fit ?? "cover",
    };
    setThemeFeedback(null);
    setAllSettingsFeedback(null);
    setShowBgUploader(true);
    updateActiveSlide({ backgroundImage: nextBg });
  }

  function handleInlineImageUpload(file: File) {
    if (readOnly || section.kind === "image") return;
    const blobUrl = stageLocalImage(file);
    if (inlineImageFileInputRef.current) inlineImageFileInputRef.current.value = "";
    if (!blobUrl) return;
    const images: SlideImageItem[] = [
      ...(activeEditableSlide?.images ?? []),
      { id: `img-${Date.now()}`, url: blobUrl, fit: "contain" },
    ];
    updateActiveSlide({ images });
  }

  function updateActiveBg(patch: Partial<SlideBackgroundImage>) {
    if (readOnly || section.kind === "image" || !activeBgImage) return;
    setThemeFeedback(null);
    setAllSettingsFeedback(null);
    updateActiveSlide({ backgroundImage: { ...activeBgImage, ...patch } });
  }

  function handleThumbDragStart(event: DragStartEvent) {
    const activeId = String(event.active.id);
    setDraggingSlideId(activeId);
    setIsEditingBody(false);

    if (selectedIdSet.has(activeId) && selectedOrderedIds.length > 1) {
      setDraggingClusterIds(selectedOrderedIds);
    } else {
      setDraggingClusterIds([activeId]);
      setSlideSelection({ sectionId: section.id, ids: [activeId], anchorId: activeId });
    }
  }

  function handleThumbDragEnd(event: DragEndEvent) {
    const movedClusterIds = draggingClusterIds;
    setDraggingSlideId(null);
    setDraggingClusterIds([]);
    if (readOnly || section.kind === "image") return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    const clusterSet = new Set(movedClusterIds.length > 0 ? movedClusterIds : [activeId]);
    const reordered = reorderEditableSlideCluster(editableSlides, clusterSet, activeId, overId);
    if (reordered === editableSlides) return;

    if (section.kind === "text") {
      onChange({ ...section, slides: reordered, content: reordered[0]?.body ?? section.content });
    } else {
      onChange({ ...section, slides: reordered });
    }

    const nextActiveIdx = reordered.findIndex((item) => item.id === activeId);
    setActiveSlideIdx(nextActiveIdx >= 0 ? nextActiveIdx : 0);
    if (clusterSet.size > 1) {
      const nextOrderedIds = reordered.filter((item) => clusterSet.has(item.id)).map((item) => item.id);
      setSlideSelection({ sectionId: section.id, ids: nextOrderedIds, anchorId: activeId });
    } else {
      setSlideSelection({ sectionId: section.id, ids: [activeId], anchorId: activeId });
    }
  }

  function addBlankSlideAfterCurrent() {
    if (readOnly || section.kind === "image") return;
    const isEmpty = editableSlides.length === 0;
    const newSlide: EditableSlideItem = {
      id: `slide-${generateUuid()}`,
      showHeading: isEmpty ? true : section.style.showTitleOnEverySlide,
      body: "",
      showBody: true,
      backgroundImage: activeBgImage ? { ...activeBgImage } : undefined,
      flowWithPrev: false,
    };
    const nextIdx = isEmpty ? 0 : safeSlideIdx + 1;
    const nextSlides = [...editableSlides];
    nextSlides.splice(nextIdx, 0, newSlide);
    commitSlides(nextSlides);
    setSlideSelection({ sectionId: section.id, ids: [newSlide.id], anchorId: newSlide.id });
    pendingCursorRef.current = { slideIdx: nextIdx, offset: 0 };
    setCursorSyncTick((tick) => tick + 1);
    setActiveSlideIdx(nextIdx);
    setIsEditingBody(true);
    setActiveTarget("body");
  }

  function duplicateSlideAt(targetIdx: number) {
    if (readOnly || section.kind === "image") return;
    const source = editableSlides[targetIdx];
    if (!source) return;
    const cloned: EditableSlideItem = {
      ...source,
      id: `slide-${generateUuid()}`,
      backgroundImage: source.backgroundImage ? { ...source.backgroundImage } : undefined,
      flowWithPrev: false,
      joinSeparator: undefined,
    };
    const nextSlides = [...editableSlides];
    nextSlides.splice(targetIdx + 1, 0, cloned);
    commitSlides(nextSlides);
    setSlideSelection({ sectionId: section.id, ids: [cloned.id], anchorId: cloned.id });
    setActiveSlideIdx(targetIdx + 1);
  }

  function duplicateSelectedSlides() {
    if (readOnly || section.kind === "image" || selectedOrderedIds.length === 0) return;
    let lastSelectedIdx = -1;
    const clones: EditableSlideItem[] = [];
    editableSlides.forEach((slide, idx) => {
      if (!selectedIdSet.has(slide.id)) return;
      lastSelectedIdx = idx;
      clones.push({
        ...slide,
        id: `slide-${generateUuid()}`,
        backgroundImage: slide.backgroundImage ? { ...slide.backgroundImage } : undefined,
        flowWithPrev: false,
        joinSeparator: undefined,
      });
    });
    if (clones.length === 0 || lastSelectedIdx < 0) return;
    const insertIdx = lastSelectedIdx + 1;
    const nextSlides = [...editableSlides];
    nextSlides.splice(insertIdx, 0, ...clones);
    commitSlides(nextSlides);
    const clonedIds = clones.map((s) => s.id);
    setSlideSelection({ sectionId: section.id, ids: clonedIds, anchorId: clonedIds[0] ?? null });
    setActiveSlideIdx(insertIdx);
    setIsEditingBody(false);
  }

  function removeSlideAt(targetIdx: number) {
    if (readOnly || section.kind === "image" || editableSlides.length === 0) return;
    const nextSlides = editableSlides.filter((_, idx) => idx !== targetIdx);
    if (nextSlides.length === 0) {
      clearAllSlidesInSection();
      return;
    }
    commitSlides(nextSlides);
    const nextActiveIdx =
      safeSlideIdx > targetIdx ? safeSlideIdx - 1 : Math.min(safeSlideIdx, nextSlides.length - 1);
    const nextActiveId = nextSlides[nextActiveIdx]?.id ?? null;
    setActiveSlideIdx(nextActiveIdx);
    setSlideSelection({ sectionId: section.id, ids: nextActiveId ? [nextActiveId] : [], anchorId: nextActiveId });
    setIsEditingBody(false);
  }

  function removeSelectedSlides() {
    if (readOnly || section.kind === "image" || selectedOrderedIds.length === 0) return;
    const remaining = editableSlides.filter((s) => !selectedIdSet.has(s.id));
    if (remaining.length === 0) {
      clearAllSlidesInSection();
      return;
    }

    const firstDeletedIdx = editableSlides.findIndex((s) => selectedIdSet.has(s.id));
    commitSlides(remaining);
    const nextActiveIdx = Math.min(Math.max(0, firstDeletedIdx), remaining.length - 1);
    const nextActiveId = remaining[nextActiveIdx]?.id ?? null;
    setActiveSlideIdx(nextActiveIdx);
    setSlideSelection({ sectionId: section.id, ids: nextActiveId ? [nextActiveId] : [], anchorId: nextActiveId });
    setIsEditingBody(false);
  }

  function clearAllSlidesInSection() {
    if (readOnly || section.kind === "image") return;
    if (section.kind === "text") {
      onChange({ ...section, slides: [], content: "", extraSlides: undefined });
    } else if (section.kind === "song") {
      onChange({ ...section, slides: [], partOrder: [] });
    } else {
      onChange({ ...section, slides: [] });
    }
    setActiveSlideIdx(0);
    setSlideSelection({ sectionId: section.id, ids: [], anchorId: null });
    setIsEditingBody(false);
    setShowClearAllSlidesConfirm(false);
  }

  function appendSongPartSlides(partId: string) {
    if (readOnly || section.kind !== "song" || !linkedSong) return;
    const part = linkedSong.parts.find((item) => item.id === partId);
    if (!part) return;
    // Khi section bài hát đang rỗng -> tự động bật Tiêu đề ở slide đầu tiên vừa tạo
    const showHeadingOnFirst = editableSlides.length === 0 ? true : Boolean(section.style.showTitleOnEverySlide);
    const addedSlides = createEditableSlidesFromSongPart(
      linkedSong,
      part,
      { ...section.style, slidePadding: effectiveSlidePadding },
      aspectRatio,
      `song-${generateUuid().slice(0, 8)}`,
      showHeadingOnFirst,
    );
    const syncedSlides = activeBgImage
      ? addedSlides.map((s) => ({ ...s, backgroundImage: { ...activeBgImage } }))
      : addedSlides;
    const insertStartIdx = editableSlides.length;
    commitSlides([...editableSlides, ...syncedSlides]);
    const firstAddedId = syncedSlides[0]?.id ?? null;
    setSlideSelection({ sectionId: section.id, ids: firstAddedId ? [firstAddedId] : [], anchorId: firstAddedId });
    setActiveSlideIdx(insertStartIdx);
    setIsEditingBody(false);
  }

  function applyRepeatChorusSlides() {
    if (readOnly || section.kind !== "song" || !linkedSong) return;
    const repeatedOrder = buildRepeatChorusOrder(linkedSong.parts);
    const firstSlideHasHeading =
      editableSlides.length === 0 ? true : hasDedicatedTitleSlide ? false : hasFirstSlideInlineTitle;
    const generatedSlides = createEditableSlidesFromSongOrder(
      linkedSong,
      repeatedOrder,
      { ...section.style, slidePadding: effectiveSlidePadding },
      aspectRatio,
      `song-${generateUuid().slice(0, 8)}`,
      firstSlideHasHeading,
    );
    const syncedGenerated = activeBgImage
      ? generatedSlides.map((s) => ({ ...s, backgroundImage: { ...activeBgImage } }))
      : generatedSlides;
    const nextSlides = hasDedicatedTitleSlide ? [editableSlides[0], ...syncedGenerated] : syncedGenerated;
    commitSlides(nextSlides, { partOrder: repeatedOrder });
    const firstId = nextSlides[0]?.id ?? null;
    setSlideSelection({ sectionId: section.id, ids: firstId ? [firstId] : [], anchorId: firstId });
    setActiveSlideIdx(0);
    setIsEditingBody(false);
  }

  /** Chèn nhanh Kinh có sẵn từ thư viện vào cuối mục Văn bản hiện tại (hoặc thay thế nếu mục đang trống/chưa gõ). */
  function insertPresetPrayer(prayer: Prayer) {
    if (readOnly || (section.kind !== "text" && section.kind !== "prayer")) return;
    const rawSlides = createEditableSlidesFromPrayer(
      prayer.title,
      prayer.content,
      { ...section.style, slidePadding: effectiveSlidePadding },
      aspectRatio,
      `${section.id}-pr-${generateUuid().slice(0, 6)}`,
    );
    const syncedSlides = rawSlides.map((s, idx) => ({
      ...s,
      heading: prayer.title,
      showHeading: idx === 0 ? true : Boolean(section.style.showTitleOnEverySlide),
      ...(activeBgImage ? { backgroundImage: { ...activeBgImage } } : {}),
    }));

    const isReplaceableEmpty =
      editableSlides.length === 0 ||
      (editableSlides.length === 1 && editableSlides[0].showBody !== false && isUntouchedDefaultBody(editableSlides[0].body));

    const nextSlides = isReplaceableEmpty ? syncedSlides : [...editableSlides, ...syncedSlides];
    const targetIdx = isReplaceableEmpty ? 0 : editableSlides.length;

    commitSlides(
      nextSlides,
      isReplaceableEmpty && isDefaultTextSectionTitle(section.title) ? { title: prayer.title } : undefined,
    );
    const firstId = syncedSlides[0]?.id ?? null;
    setSlideSelection({ sectionId: section.id, ids: firstId ? [firstId] : [], anchorId: firstId });
    setActiveSlideIdx(targetIdx);
    setActiveTarget("body");
    setIsEditingBody(false);
    setShowInsertPrayerModal(false);
  }

  /** Chèn lời Bài hát từ thư viện dưới dạng slide văn bản tự do vào cuối mục Văn bản hiện tại. */
  function insertPresetSongAsText(song: Song) {
    if (readOnly || (section.kind !== "text" && section.kind !== "prayer")) return;
    const idPrefix = `${section.id}-sg-${generateUuid().slice(0, 6)}`;
    const songSlides: EditableSlideItem[] = [];

    song.parts.forEach((part, partIdx) => {
      const trimmedLyrics = normalizeSongLyrics(part.lyrics);
      if (!trimmedLyrics) return;
      const hasLeadingPrefix = /^((?:ĐK|DK|Coda|Kết)\s*\d*\s*[:.]|\d+\s*[:.)])/i.test(trimmedLyrics);
      const partPrefix = formatSongPartPrefix(part, song.parts);
      const fullPartText = hasLeadingPrefix ? trimmedLyrics : `${partPrefix} ${trimmedLyrics}`;
      const isFirstSongSlide = songSlides.length === 0;
      const chunks = splitTextIntoSlideChunks(
        fullPartText,
        section.style.fontSize,
        aspectRatio,
        isFirstSongSlide || Boolean(section.style.showTitleOnEverySlide),
        Boolean(section.style.showTitleOnEverySlide),
        section.style.fontSizePt,
        {
          preserveLineBreaks: true,
          fontFamily: section.style.fontFamily,
          customLineSpacingPt: section.style.lineSpacingPt,
          slidePadding: effectiveSlidePadding,
        },
      );

      chunks.forEach((body, chunkIdx) => {
        const isVeryFirst = songSlides.length === 0;
        songSlides.push({
          id: `${idPrefix}-${partIdx}-${chunkIdx}`,
          heading: song.title,
          showHeading: isVeryFirst ? true : Boolean(section.style.showTitleOnEverySlide),
          body,
          showBody: true,
          ...(activeBgImage ? { backgroundImage: { ...activeBgImage } } : {}),
          flowWithPrev: chunkIdx > 0,
          joinSeparator: chunkIdx > 0 ? " " : undefined,
        });
      });
    });

    if (songSlides.length === 0) {
      songSlides.push({
        id: `${idPrefix}-0`,
        heading: song.title,
        showHeading: true,
        body: "",
        showBody: true,
        ...(activeBgImage ? { backgroundImage: { ...activeBgImage } } : {}),
        flowWithPrev: false,
      });
    }

    const isReplaceableEmpty =
      editableSlides.length === 0 ||
      (editableSlides.length === 1 && editableSlides[0].showBody !== false && isUntouchedDefaultBody(editableSlides[0].body));

    const nextSlides = isReplaceableEmpty ? songSlides : [...editableSlides, ...songSlides];
    const targetIdx = isReplaceableEmpty ? 0 : editableSlides.length;

    commitSlides(
      nextSlides,
      isReplaceableEmpty && isDefaultTextSectionTitle(section.title) ? { title: song.title } : undefined,
    );
    const firstId = songSlides[0]?.id ?? null;
    setSlideSelection({ sectionId: section.id, ids: firstId ? [firstId] : [], anchorId: firstId });
    setActiveSlideIdx(targetIdx);
    setActiveTarget("body");
    setIsEditingBody(false);
    setShowInsertSongModal(false);
  }

  function renderStaticSlideContent(slideItem: EditableSlideItem, idx: number, includeImages = true) {
    if (section.kind === "image") return null;
    const { showHeading, showBody } = resolveSlideVisibility(section, slideItem, idx);
    const slideBoxes = getSlideLayoutBoxes(aspectRatio, showHeading, showBody, effectiveSlidePadding);
    const headingText = (slideItem.heading ?? section.title).trim();
    const subheadingText =
      showHeading && !showBody && slideItem.showSubheading ? (slideItem.subheading ?? "").trim() : "";
    const bodyText = slideItem.body ?? "";
    const prefixText = showPartPrefix ? slideItem.bodyPrefix : undefined;
    const isTitleOnly = showHeading && !showBody;
    const staticTitleTypo =
      isTitleOnly && rawCustomTitlePt === undefined
        ? getTitleTypography("xlarge", 70, rawCustomTitleLinePt)
        : titleTypo;
    const staticSubheadingPt = Math.max(20, Math.round(staticTitleTypo.fontSizePt * 0.65));
    const staticSubheadingLinePt = Math.max(24, Math.round(staticSubheadingPt * 1.2));

    return (
      <>
        {showHeading && slideBoxes.headingBox && (
          <div
            style={{
              left: slideBoxes.headingBox.x * SLIDE_DPI,
              top: slideBoxes.headingBox.y * SLIDE_DPI,
              width: slideBoxes.headingBox.w * SLIDE_DPI,
              height: slideBoxes.headingBox.h * SLIDE_DPI,
            }}
            className="absolute flex flex-col items-center justify-center gap-3"
          >
            <p
              className={cn(
                "w-full font-bold uppercase",
                !titleColor && resolvedTheme.titleClass,
                !headingText && "opacity-35",
              )}
              style={{
                fontFamily: getSlideFontOption(titleFont).cssFont,
                fontSize: `${staticTitleTypo.fontSizePt}pt`,
                lineHeight: `${staticTitleTypo.lineSpacingPt}pt`,
                textAlign: titleAlign,
                ...(titleColor ? { color: titleColor } : {}),
              }}
            >
              {headingText || "TIÊU ĐỀ..."}
            </p>
            {subheadingText && (
              <p
                className={cn("w-full font-bold", !bodyColor && resolvedTheme.bodyClass)}
                style={{
                  fontFamily: getSlideFontOption(titleFont).cssFont,
                  fontSize: `${staticSubheadingPt}pt`,
                  lineHeight: `${staticSubheadingLinePt}pt`,
                  textAlign: titleAlign,
                  ...(bodyColor ? { color: bodyColor } : {}),
                }}
              >
                {subheadingText}
              </p>
            )}
          </div>
        )}

        {showBody && slideBoxes.bodyBox && (
          <div
            style={{
              left: slideBoxes.bodyBox.x * SLIDE_DPI,
              top: slideBoxes.bodyBox.y * SLIDE_DPI,
              width: slideBoxes.bodyBox.w * SLIDE_DPI,
              height: slideBoxes.bodyBox.h * SLIDE_DPI,
            }}
            className="absolute flex flex-col items-center justify-center gap-2 overflow-hidden"
          >
            {bodyText.trim() || prefixText ? (
              <p
                className={cn(
                  "w-full break-words whitespace-pre-wrap font-bold",
                  !bodyColor && resolvedTheme.bodyClass,
                )}
                style={{
                  fontFamily: getSlideFontOption(bodyFont).cssFont,
                  fontSize: `${bodyTypo.fontSizePt}pt`,
                  lineHeight: `${bodyTypo.lineSpacingPt}pt`,
                  textAlign: bodyAlign,
                  ...(bodyColor ? { color: bodyColor } : {}),
                }}
              >
                {prefixText && (
                  <span
                    className={cn(!titleColor && resolvedTheme.titleClass)}
                    style={titleColor ? { color: titleColor } : undefined}
                  >
                    {prefixText}{" "}
                  </span>
                )}
                {bodyText}
              </p>
            ) : (
              <p className={cn("opacity-45", resolvedTheme.mutedClass)} style={{ fontSize: "28pt", lineHeight: "36pt" }}>
                Slide trống
              </p>
            )}
          </div>
        )}
        {includeImages && <SlideImageCanvasLayer images={slideItem.images} />}
      </>
    );
  }

  const draggingSlideIdx = draggingSlideId ? editableSlides.findIndex((s) => s.id === draggingSlideId) : -1;
  const draggingSlide = draggingSlideIdx >= 0 ? editableSlides[draggingSlideIdx] : undefined;
  const defaultSectionMeta = SECTION_META[section.kind];
  const DefaultSectionIcon = defaultSectionMeta.icon;
  const fallbackSlideCount = section.kind === "image" ? 1 : editableSlides.length;
  const canvasBaseWidth = aspectRatio === "4:3" ? 500 : 680;
  const canvasMaxWidth = Math.round((canvasBaseWidth * canvasZoom) / 100);

  return (
      <div
        className={cn(
          "grid min-w-0 grid-cols-1",
          workspaceMode
            ? cn(
              "min-h-0 lg:h-full lg:overflow-hidden",
              focusMode
                ? "lg:grid-cols-[184px_minmax(0,1fr)_330px]"
                : hideInspector
                  ? "lg:grid-cols-1"
                  : "lg:grid-cols-[minmax(0,1fr)_290px]",
            )
          : "items-start gap-5 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_340px]",
      )}
    >
      {focusMode && (
        <aside className="focus-slide-nav flex max-h-72 min-h-0 flex-col border-b border-violet-100/80 bg-white/90 p-2 lg:h-full lg:max-h-none lg:border-r lg:border-b-0">
          <div className="mb-1.5 flex shrink-0 items-center justify-between gap-1 px-0.5">
            <div className="min-w-0">
              <h2 className="text-[11px] font-bold text-slate-800">Slide</h2>
              <p className="text-[10px] leading-tight text-slate-500">
                {section.kind === "image"
                  ? "Ảnh toàn màn"
                  : editableSlides.length === 0
                    ? "0 slide"
                    : `${safeSlideIdx + 1} / ${editableSlides.length}`}
              </p>
            </div>
            {section.kind !== "image" && !readOnly && (
              <div className="flex items-center gap-0.5">
                <button type="button" onClick={addBlankSlideAfterCurrent} title="Thêm slide" aria-label="Thêm slide" className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"><Plus className="size-3.5" /></button>
                <button type="button" onClick={() => duplicateSlideAt(safeSlideIdx)} disabled={editableSlides.length === 0} title="Nhân bản slide" aria-label="Nhân bản slide" className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:opacity-40"><Copy className="size-3.5" /></button>
                <button type="button" onClick={() => removeSlideAt(safeSlideIdx)} disabled={editableSlides.length === 0} title="Xóa slide" aria-label="Xóa slide" className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"><Trash2 className="size-3.5" /></button>
              </div>
            )}
          </div>
          {section.kind === "image" ? (
            <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-2.5 text-center">
              <FocusImageIcon className="mx-auto mb-1.5 size-4 text-violet-600" />
              <p className="text-[11px] font-semibold text-slate-700">Ảnh toàn màn</p>
              <p className="mt-0.5 text-[10px] leading-4 text-slate-500">Mục ảnh không tính vào số slide.</p>
            </div>
          ) : editableSlides.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-2.5 text-center text-[10px] leading-4 text-slate-500">
              {section.kind === "song"
                ? "Chưa có slide — chọn phần lời bên dưới hoặc bấm +."
                : "Chưa có slide. Bấm + để thêm slide đầu tiên."}
            </div>
          ) : (
            <div className="relative min-h-0 flex-1 overflow-hidden">
              <DndContext id={`focus-slides-${section.id}`} sensors={thumbSensors} collisionDetection={closestCenter} onDragStart={handleThumbDragStart} onDragEnd={handleThumbDragEnd} onDragCancel={() => { setDraggingSlideId(null); setDraggingClusterIds([]); }}>
                <SortableContext items={editableSlides.map((slide) => slide.id)} strategy={verticalListSortingStrategy}>
                  <div
                    ref={thumbTrackRef}
                    onPointerDown={handleThumbTrackPointerDown}
                    className="h-full space-y-1.5 overflow-y-auto pr-0.5 pb-1 select-none"
                  >
                    {editableSlides.map((slide, index) => {
                      const isActive = index === safeSlideIdx;
                      return (
                        <FocusSlideNavigatorItem
                          key={slide.id}
                          id={slide.id}
                          index={index}
                          active={isActive}
                          selected={selectedIdSet.has(slide.id)}
                          multiSelected={hasMultiSelection && selectedIdSet.has(slide.id)}
                          dragging={draggingClusterSet.has(slide.id)}
                          disabled={readOnly}
                          onRegisterEl={registerThumbEl}
                          onSelect={(event) => handleThumbnailClick(index, event)}
                          onDuplicate={() => duplicateSlideAt(index)}
                          onRemove={() => removeSlideAt(index)}
                          canRemove={true}
                        >
                          <SlideScaledFrame
                            aspectRatio={aspectRatio}
                            dims={dims}
                            resolvedTheme={resolvedTheme}
                            backgroundImage={slide.backgroundImage}
                            initialWidthPx={142}
                            className="rounded-[4px] border border-slate-200/80"
                          >
                            {renderStaticSlideContent(slide, index)}
                          </SlideScaledFrame>
                        </FocusSlideNavigatorItem>
                      );
                    })}
                  </div>
                </SortableContext>

                {marqueeBox && (
                  <div
                    aria-hidden
                    style={{
                      left: marqueeBox.left,
                      top: marqueeBox.top,
                      width: marqueeBox.width,
                      height: marqueeBox.height,
                    }}
                    className="pointer-events-none absolute z-30 rounded-[4px] border border-violet-500 bg-violet-500/15"
                  />
                )}

                {typeof document !== "undefined" &&
                  createPortal(
                    <DragOverlay dropAnimation={null}>
                      {draggingSlide && draggingSlideIdx >= 0 ? (
                        <div className="w-[156px] rounded-lg border-2 border-violet-500 bg-white p-1 shadow-xl">
                          <div className="mb-1 flex items-center justify-between gap-1 px-0.5">
                            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-[4px] bg-violet-600 px-1 text-[10px] font-extrabold text-white">
                              {draggingSlideIdx + 1}
                            </span>
                            {draggingClusterIds.length > 1 && (
                              <span className="inline-flex h-4 items-center rounded-full bg-violet-600 px-1.5 text-[9px] font-extrabold text-white">
                                {draggingClusterIds.length} slide
                              </span>
                            )}
                          </div>
                          <SlideScaledFrame
                            aspectRatio={aspectRatio}
                            dims={dims}
                            resolvedTheme={resolvedTheme}
                            backgroundImage={draggingSlide.backgroundImage}
                            initialWidthPx={144}
                            className="rounded-[4px] border border-slate-200/80"
                          >
                            {renderStaticSlideContent(draggingSlide, draggingSlideIdx)}
                          </SlideScaledFrame>
                        </div>
                      ) : null}
                    </DragOverlay>,
                    document.body,
                  )}
              </DndContext>
            </div>
          )}
          {hasMultiSelection && (
            <div className="mt-1.5 shrink-0 space-y-1 border-t border-slate-100 pt-1.5">
              <p className="text-center text-[10px] font-semibold text-violet-700">Đang chọn {selectedOrderedIds.length} slide</p>
              <div className="grid grid-cols-2 gap-1">
                <button type="button" onClick={duplicateSelectedSlides} className="rounded-md border border-violet-200 px-1.5 py-1 text-[10px] font-bold text-violet-700 hover:bg-violet-50">Nhân đôi</button>
                <button type="button" onClick={removeSelectedSlides} className="rounded-md border border-rose-200 px-1.5 py-1 text-[10px] font-bold text-rose-600 hover:bg-rose-50">Xóa ({selectedOrderedIds.length})</button>
              </div>
              <button type="button" onClick={clearMultiSelection} className="w-full rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50">Bỏ chọn</button>
            </div>
          )}
          {!readOnly && section.kind === "song" && linkedSong && (
            <div className="mt-1.5 shrink-0 space-y-1 border-t border-slate-100 pt-1.5">
              <div className="flex flex-wrap gap-1">
                {linkedSong.parts.map((part) => (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => appendSongPartSlides(part.id)}
                    className={cn(
                      "inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition",
                      part.kind === "chorus"
                        ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700",
                    )}
                  >
                    <Plus className="size-2.5" /> {part.label}
                  </button>
                ))}
              </div>
              {linkedSong.parts.length > 1 && (
                <button
                  type="button"
                  onClick={applyRepeatChorusSlides}
                  title="Tự động chèn Điệp khúc xen kẽ sau mỗi Phiên khúc"
                  className="inline-flex w-full items-center justify-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-[10px] font-bold text-violet-700 transition hover:bg-violet-100"
                >
                  <Sparkles className="size-3" /> Lặp Điệp khúc
                </button>
              )}
            </div>
          )}
          {!readOnly && (section.kind === "text" || section.kind === "prayer") && (
            <div className="mt-1.5 grid shrink-0 grid-cols-2 gap-1 border-t border-slate-100 pt-1.5">
              <button
                type="button"
                onClick={() => setShowInsertPrayerModal(true)}
                title="Chèn Kinh có sẵn từ thư viện"
                className="inline-flex items-center justify-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-1.5 py-1 text-[10px] font-bold text-teal-700 transition hover:bg-teal-100"
              >
                <BookHeart className="size-3 shrink-0" /> Kinh
              </button>
              <button
                type="button"
                onClick={() => setShowInsertSongModal(true)}
                title="Chèn lời Bài hát từ thư viện"
                className="inline-flex items-center justify-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-1 text-[10px] font-bold text-rose-700 transition hover:bg-rose-100"
              >
                <Music2 className="size-3 shrink-0" /> Bài hát
              </button>
            </div>
          )}
          {!readOnly && section.kind !== "image" && editableSlides.length > 0 && (
            <div className="mt-1.5 shrink-0 border-t border-slate-100 pt-1.5">
              <button type="button" onClick={() => setShowClearAllSlidesConfirm(true)} className="w-full rounded-md border border-rose-200 px-2 py-1 text-[10px] font-semibold text-rose-600 transition hover:bg-rose-50">Xóa tất cả slide</button>
            </div>
          )}
          {!hasMultiSelection && <div className="mt-1 shrink-0 text-center text-[9px] text-slate-400">Quét chuột chọn nhiều · Kéo ⠿ đổi vị trí</div>}
        </aside>
      )}

      {/* Cột chính (Giữa): 1 Slide duy nhất WYSIWYG + Dải hình thu nhỏ kéo thả */}
      <div
        className={cn(
          "flex min-w-0 flex-col",
          workspaceMode
            ? "min-h-0 overflow-y-auto border-b border-slate-200 p-4 sm:p-5 lg:border-b-0 lg:p-5"
            : "",
        )}
      >
        <div className="mx-auto flex w-full min-w-0 max-w-[880px] flex-1 flex-col gap-3">
          {/* Thanh trên cùng: tiêu đề slide và chế độ tiêu đề */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {headerSlot ? (
              <div className="min-w-0 flex-1">{headerSlot}</div>
            ) : (
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
                      defaultSectionMeta.color,
                    )}
                  >
                    <DefaultSectionIcon className="size-3.5" /> {defaultSectionMeta.label}
                  </span>
                  <h2 className="truncate text-base font-bold text-slate-900">
                    {section.title || "Chưa đặt tiêu đề"}
                  </h2>
                </div>
                <span className="shrink-0 rounded-full bg-slate-200/70 px-2.5 py-1 text-xs font-bold text-slate-600">
                  {fallbackSlideCount} slide
                </span>
              </div>
            )}

          </div>

          {/* Viewport chính: luôn hiển thị DUY NHẤT 1 slide lớn sắc nét */}
          <div className="relative rounded-2xl border border-slate-200/80 bg-slate-100/90 p-3.5 sm:p-5">
            {section.kind === "image" ? (
              <div className="mx-auto w-full" style={{ maxWidth: canvasMaxWidth }}>
                <SlideScaledFrame
                  aspectRatio={aspectRatio}
                  dims={dims}
                  resolvedTheme={resolvedTheme}
                  initialWidthPx={aspectRatio === "4:3" ? 500 : 680}
                  className="rounded-[14px] border border-slate-200/80 shadow-xl shadow-slate-300/60"
                >
                  {section.imageUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={section.imageUrl}
                      alt={section.title || "Ảnh Thánh lễ"}
                      className={cn(
                        "absolute inset-0 h-full w-full",
                        (section.imageFit ?? "cover") === "contain" ? "object-contain" : "object-cover",
                      )}
                    />
                  ) : (
                    <div
                      style={{
                        left: effectiveSlidePadding.left,
                        top: effectiveSlidePadding.top,
                        right: effectiveSlidePadding.right,
                        bottom: effectiveSlidePadding.bottom,
                      }}
                      className="pointer-events-none absolute flex select-none flex-col items-center justify-center rounded-3xl border-4 border-dashed border-slate-300/75 bg-white/60 px-12 text-center"
                    >
                      <ImageIcon className={cn("mb-5 size-24 opacity-45", resolvedTheme.mutedClass)} />
                      <p className="font-bold text-slate-700" style={{ fontSize: "38pt", lineHeight: "48pt" }}>
                        Chưa có hình ảnh
                      </p>
                      <p
                        className={cn("mt-3 max-w-[78%]", resolvedTheme.mutedClass)}
                        style={{ fontSize: "22pt", lineHeight: "32pt" }}
                      >
                        Hãy chọn hoặc tải ảnh lên ở mục Cài đặt Hình ảnh
                      </p>
                    </div>
                  )}
                </SlideScaledFrame>
              </div>
            ) : (
              <div className="relative flex items-center justify-center gap-2 sm:gap-3">
                {editableSlides.length > 1 && (
                  <button
                    type="button"
                    disabled={safeSlideIdx <= 0}
                    onClick={() => selectSlide(safeSlideIdx - 1)}
                    aria-label="Slide trước"
                    title="Slide trước"
                    className="hidden size-9 shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 shadow-sm transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:pointer-events-none disabled:opacity-30 sm:flex"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                )}

                <div className="w-full min-w-0" style={{ maxWidth: canvasMaxWidth }}>
                  <SlideScaledFrame
                    aspectRatio={aspectRatio}
                    dims={dims}
                    resolvedTheme={resolvedTheme}
                    backgroundImage={activeBgImage}
                    initialWidthPx={aspectRatio === "4:3" ? 500 : 680}
                    className="rounded-[14px] border border-slate-200/80 shadow-xl shadow-slate-300/60"
                  >
                    {editableSlides.length === 0 ? (
                      <div
                        style={{
                          left: effectiveSlidePadding.left,
                          top: effectiveSlidePadding.top,
                          right: effectiveSlidePadding.right,
                          bottom: effectiveSlidePadding.bottom,
                        }}
                        className="absolute flex flex-col items-center justify-center rounded-3xl border-4 border-dashed border-slate-300/80 bg-white/70 px-12 text-center"
                      >
                        {section.kind === "song" ? (
                          <Music2 className={cn("mb-5 size-24 opacity-80", resolvedTheme.titleClass)} />
                        ) : (
                          <Type className={cn("mb-5 size-24 opacity-80", resolvedTheme.titleClass)} />
                        )}
                        <p className="font-bold text-slate-800" style={{ fontSize: "38pt", lineHeight: "48pt" }}>
                          {section.kind === "song" ? "Chưa có slide lời hát" : "Mục này chưa có slide nào"}
                        </p>
                        <p className="mt-3 max-w-[900px] text-slate-500" style={{ fontSize: "24pt", lineHeight: "34pt" }}>
                          {section.kind === "song"
                            ? "Chọn các phần lời bên dưới (Phiên khúc, Điệp khúc, Lặp Điệp khúc) hoặc bấm “+ Thêm slide” để bắt đầu."
                            : "Bấm “+ Thêm slide” bên dưới để bắt đầu nhập nội dung."}
                        </p>
                      </div>
                    ) : !readOnly ? (
                      <>
                        {!showHeadingOnActiveSlide && showBodyOnActiveSlide && (
                          <button
                            type="button"
                            onClick={() => {
                              addHeadingToActiveSlide();
                              setTimeout(() => headingInputRef.current?.focus(), 0);
                            }}
                            title="Thêm tiêu đề phía trên nội dung slide này"
                            className="absolute top-6 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-2 rounded-full border-2 border-dashed border-violet-300/90 bg-white/85 px-5 py-1.5 text-[20px] font-bold text-violet-700 opacity-55 shadow-sm backdrop-blur-xs transition hover:scale-105 hover:border-violet-500 hover:bg-violet-50 hover:opacity-100"
                          >
                            <Plus className="size-5 stroke-[2.5]" />
                            <span>Thêm tiêu đề</span>
                          </button>
                        )}
                        {showHeadingOnActiveSlide && boxes.headingBox && (
                          <div
                            onClick={(event) => {
                              setActiveTarget("title");
                              setIsEditingBody(false);
                              if (event.target === event.currentTarget) {
                                headingInputRef.current?.focus();
                              }
                            }}
                            style={{
                              left: boxes.headingBox.x * SLIDE_DPI,
                              top: boxes.headingBox.y * SLIDE_DPI,
                              width: boxes.headingBox.w * SLIDE_DPI,
                              height: boxes.headingBox.h * SLIDE_DPI,
                            }}
                            className={cn(
                              "group/heading absolute flex cursor-text flex-col items-center justify-center gap-4 rounded-xl transition-shadow",
                              isEditingTitle && "ring-2 ring-violet-500/80 ring-dashed",
                            )}
                          >
                            {showBodyOnActiveSlide && (
                              <button
                                type="button"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setIsEditingTitle(false);
                                  removeHeadingFromActiveSlide();
                                }}
                                title="Ẩn tiêu đề trên slide này"
                                aria-label="Ẩn tiêu đề trên slide này"
                                className={cn(
                                  "absolute -top-3 -right-3 z-20 flex size-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-md transition hover:scale-110 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600",
                                  isEditingTitle ? "opacity-100" : "opacity-0 group-hover/heading:opacity-100",
                                )}
                              >
                                <X className="size-4 stroke-[2.5]" />
                              </button>
                            )}
                            <div className="relative w-full px-2">
                              <input
                                ref={headingInputRef}
                                value={activeHeadingValue}
                                onFocus={() => {
                                  setActiveTarget("title");
                                  setIsEditingTitle(true);
                                  setIsEditingBody(false);
                                }}
                                onBlur={() => setIsEditingTitle(false)}
                                onChange={(event) => {
                                  const val = event.target.value;
                                  const prevSlideHeading = activeEditableSlide?.heading ?? section.title;
                                  const nextSlides = editableSlides.map((item, idx) => {
                                    if (idx === safeSlideIdx) return { ...item, heading: val };
                                    if (
                                      idx > safeSlideIdx &&
                                      item.flowWithPrev &&
                                      (item.heading ?? section.title) === prevSlideHeading
                                    ) {
                                      return { ...item, heading: val };
                                    }
                                    return item;
                                  });
                                  const shouldSyncSectionTitle =
                                    safeSlideIdx === 0 &&
                                    (isDefaultTextSectionTitle(section.title) || section.title === prevSlideHeading);
                                  commitSlides(nextSlides, shouldSyncSectionTitle ? { title: val } : undefined);
                                }}
                                placeholder="BẤM ĐỂ NHẬP TIÊU ĐỀ..."
                                className={cn(
                                  "w-full bg-transparent font-bold uppercase outline-none placeholder:opacity-35",
                                  !titleColor && resolvedTheme.titleClass,
                                )}
                                style={{
                                  fontFamily: getSlideFontOption(titleFont).cssFont,
                                  fontSize: `${titleTypo.fontSizePt}pt`,
                                  lineHeight: `${titleTypo.lineSpacingPt}pt`,
                                  textAlign: titleAlign,
                                  ...(titleColor ? { color: titleColor } : {}),
                                }}
                              />

                              {!showBodyOnActiveSlide &&
                                !showSubheadingOnActiveSlide &&
                                (isEditingTitle || isEditingSubheading) && (
                                  <button
                                    type="button"
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      updateActiveSlide({ showSubheading: true });
                                      setTimeout(() => subheadingInputRef.current?.focus(), 0);
                                    }}
                                    title="Thêm tiêu đề phụ ở dưới tiêu đề chính"
                                    aria-label="Thêm tiêu đề phụ"
                                    className="absolute right-4 -bottom-11 z-10 inline-flex items-center gap-1.5 rounded-full border border-violet-300 bg-white/95 px-3.5 py-1 text-[18px] font-bold text-violet-700 shadow-md transition hover:scale-105 hover:border-violet-500 hover:bg-violet-50"
                                  >
                                    <Plus className="size-5 stroke-[2.5]" />
                                    <span>Tiêu đề phụ</span>
                                  </button>
                                )}
                            </div>

                            {!showBodyOnActiveSlide && showSubheadingOnActiveSlide && (
                              <div
                                onClick={(event) => {
                                  event.stopPropagation();
                                  subheadingInputRef.current?.focus();
                                }}
                                className={cn(
                                  "relative mt-2 w-[88%] rounded-2xl px-6 py-3 transition",
                                  isEditingSubheading || isEditingTitle
                                    ? "border-2 border-dashed border-violet-400/75 bg-black/5"
                                    : "border-2 border-transparent",
                                )}
                              >
                                {(isEditingSubheading || isEditingTitle) && (
                                  <button
                                    type="button"
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      setIsEditingSubheading(false);
                                      updateActiveSlide({ showSubheading: false, subheading: "" });
                                    }}
                                    title="Tắt tiêu đề phụ"
                                    aria-label="Tắt tiêu đề phụ"
                                    className="absolute -top-4 -right-4 z-10 flex size-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md transition hover:scale-110 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                                  >
                                    <X className="size-4 stroke-[2.5]" />
                                  </button>
                                )}

                                <input
                                  ref={subheadingInputRef}
                                  value={activeSubheadingValue}
                                  onFocus={() => {
                                    setActiveTarget("title");
                                    setIsEditingSubheading(true);
                                    setIsEditingBody(false);
                                  }}
                                  onBlur={() => setIsEditingSubheading(false)}
                                  onChange={(event) => updateActiveSlide({ subheading: event.target.value })}
                                  placeholder="Nhập tiêu đề phụ..."
                                  className={cn(
                                    "w-full bg-transparent font-bold outline-none placeholder:opacity-40",
                                    !bodyColor && resolvedTheme.bodyClass,
                                  )}
                                  style={{
                                    fontFamily: getSlideFontOption(titleFont).cssFont,
                                    fontSize: `${subheadingPt}pt`,
                                    lineHeight: `${subheadingLinePt}pt`,
                                    textAlign: titleAlign,
                                    ...(bodyColor ? { color: bodyColor } : {}),
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        )}

                        {showBodyOnActiveSlide && boxes.bodyBox && (
                          <div
                            onClick={(event) => {
                              setActiveTarget("body");
                              if (event.target === event.currentTarget) {
                                const el = bodyEditableRef.current;
                                if (el) {
                                  el.focus();
                                  setEditableCaret(el, activeBodyValue.length);
                                }
                                setIsEditingBody(true);
                              }
                            }}
                            style={{
                              left: boxes.bodyBox.x * SLIDE_DPI,
                              top: boxes.bodyBox.y * SLIDE_DPI,
                              width: boxes.bodyBox.w * SLIDE_DPI,
                              height: boxes.bodyBox.h * SLIDE_DPI,
                            }}
                            className={cn(
                              "absolute flex cursor-text justify-center overflow-hidden rounded-xl transition-shadow",
                              isBodyOverflowing ? "items-start ring-4 ring-amber-500/90 ring-dashed" : "items-center",
                              !isBodyOverflowing && isEditingBody && "ring-2 ring-violet-500/80 ring-dashed",
                            )}
                          >
                            <div
                              ref={bodyMirrorRef}
                              aria-hidden
                              className="pointer-events-none invisible absolute inset-x-0 top-0 break-words whitespace-pre-wrap font-bold"
                              style={{
                                fontFamily: getSlideFontOption(bodyFont).cssFont,
                                fontSize: `${bodyTypo.fontSizePt}pt`,
                                lineHeight: `${bodyTypo.lineSpacingPt}pt`,
                                textAlign: bodyAlign,
                              }}
                            >
                              {activeBodyPrefix ? `${activeBodyPrefix} ` : ""}
                              {activeBodyValue || " "}
                            </div>

                            {!activeBodyValue && !activeBodyPrefix && (
                              <p
                                className={cn(
                                  "pointer-events-none absolute inset-x-0 text-center opacity-45",
                                  resolvedTheme.mutedClass,
                                )}
                                style={{ fontSize: "28pt", lineHeight: "36pt" }}
                              >
                                {activeHeadingValue.trim() || activeBgImage?.url
                                  ? "Bấm vào đây để nhập nội dung slide..."
                                  : "Bấm vào đây để bắt đầu nhập nội dung..."}
                              </p>
                            )}
                            <div
                              ref={bodyEditableRef}
                              contentEditable
                              suppressContentEditableWarning
                              role="textbox"
                              aria-multiline="true"
                              aria-label="Nội dung slide"
                              spellCheck={false}
                              onFocus={() => {
                                setActiveTarget("body");
                                setIsEditingBody(true);
                              }}
                              onBlur={() => setIsEditingBody(false)}
                              onMouseUp={handleEditableBodyMouseUp}
                              onCompositionStart={() => {
                                isComposingRef.current = true;
                              }}
                              onCompositionEnd={() => {
                                isComposingRef.current = false;
                                handleEditableBodyInput();
                              }}
                              onKeyDown={handleEditableBodyKeyDown}
                              onPaste={handleEditableBodyPaste}
                              onInput={handleEditableBodyInput}
                              className={cn(
                                "w-full break-words whitespace-pre-wrap font-bold outline-none",
                                !bodyColor && resolvedTheme.bodyClass,
                              )}
                              style={{
                                fontFamily: getSlideFontOption(bodyFont).cssFont,
                                fontSize: `${bodyTypo.fontSizePt}pt`,
                                lineHeight: `${bodyTypo.lineSpacingPt}pt`,
                                textAlign: bodyAlign,
                                ...(bodyColor ? { color: bodyColor } : {}),
                              }}
                            />
                          </div>
                        )}
                      </>
                    ) : (
                      activeEditableSlide && renderStaticSlideContent(activeEditableSlide, safeSlideIdx, false)
                    )}
                    {!readOnly && activeEditableSlide && (
                      <SlideImageCanvasLayer
                        images={activeEditableSlide.images}
                        editable
                        onChange={updateActiveSlideImages}
                      />
                    )}
                  </SlideScaledFrame>
                </div>

                {editableSlides.length > 1 && (
                  <button
                    type="button"
                    disabled={safeSlideIdx >= editableSlides.length - 1}
                    onClick={() => selectSlide(safeSlideIdx + 1)}
                    aria-label="Slide tiếp theo"
                    title="Slide tiếp theo"
                    className="hidden size-9 shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 shadow-sm transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:pointer-events-none disabled:opacity-30 sm:flex"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                )}
                </div>
            )}

            {section.kind !== "image" && isBodyOverflowing && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                <AlertTriangle className="size-4 shrink-0 text-amber-600" />
                <span>Có từ quá dài vượt khỏi khung slide — hãy giảm nhẹ cỡ chữ để chữ nằm gọn trong khung.</span>
              </div>
            )}
          </div>

          {workspaceMode && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 shadow-2xs">
              <span className="text-slate-800">
                {section.kind === "image"
                  ? "Ảnh toàn màn"
                  : editableSlides.length === 0
                    ? "Chưa có slide"
                    : `Slide ${safeSlideIdx + 1}/${editableSlides.length}`}
              </span>
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCanvasZoom((z) => Math.max(60, z - 10))}
                  aria-label="Thu nhỏ canvas"
                  title="Thu nhỏ"
                  className="inline-flex size-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-violet-700"
                >
                  <ZoomOut className="size-3.5" />
                </button>
                <span className="w-10 text-center tabular-nums">{canvasZoom}%</span>
                <button
                  type="button"
                  onClick={() => setCanvasZoom((z) => Math.min(140, z + 10))}
                  aria-label="Phóng to canvas"
                  title="Phóng to"
                  className="inline-flex size-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-violet-700"
                >
                  <ZoomIn className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCanvasZoom(100)}
                  title="Vừa khung làm việc"
                  className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-slate-600 transition hover:bg-violet-50 hover:text-violet-700"
                >
                  <Maximize2 className="size-3" /> Fit
                </button>
              </div>
              {!focusMode && section.kind !== "image" && (
                <button
                  type="button"
                  onClick={() => setShowFilmstrip((v) => !v)}
                  className={cn(
                    "inline-flex h-7 items-center gap-1 rounded-lg px-2 transition",
                    showFilmstrip
                      ? "bg-violet-50 text-violet-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                  )}
                >
                    <Film className="size-3.5" /> {showFilmstrip ? "Ẩn dải slide" : "Dải slide"}
                </button>
              )}
              {!focusMode && onToggleInspector && (
                <button
                  type="button"
                  onClick={onToggleInspector}
                  title={hideInspector ? "Hiện bảng tùy chỉnh" : "Ẩn bảng tùy chỉnh"}
                  className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-slate-600 transition hover:bg-violet-50 hover:text-violet-700"
                >
                  <PanelRight className="size-3.5" /> {hideInspector ? "Hiện tùy chỉnh" : "Ẩn tùy chỉnh"}
                </button>
              )}
            </div>
          )}

          {/* Dải hình thu nhỏ (Thumbnail Filmstrip) — chỉ dùng ngoài Focus Mode (chỉnh sửa mẫu) */}
          {!focusMode && section.kind !== "image" && showFilmstrip && (
            <div className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
              <div className="mb-2.5 flex flex-col gap-2 px-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    {editableSlides.length === 0
                      ? "Chưa có slide nào"
                      : `Slide ${safeSlideIdx + 1} / ${editableSlides.length}`}
                  </span>
                  {!readOnly && hasMultiSelection ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-700">
                        Đang chọn {selectedOrderedIds.length} slide
                      </span>
                      <button
                        type="button"
                        onClick={duplicateSelectedSlides}
                        title="Nhân đôi các slide đang chọn"
                        className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-white px-2 py-0.5 text-[11px] font-bold text-violet-700 transition hover:bg-violet-50"
                      >
                        <Copy className="size-3" /> Nhân đôi
                      </button>
                      <button
                        type="button"
                        onClick={removeSelectedSlides}
                        title="Xóa các slide đang chọn"
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-bold text-rose-600 transition hover:bg-rose-50"
                      >
                        <Trash2 className="size-3" /> Xóa ({selectedOrderedIds.length})
                      </button>
                      <button
                        type="button"
                        onClick={clearMultiSelection}
                        title="Bỏ chọn nhiều slide (Esc)"
                        className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100"
                      >
                        <X className="size-3" /> Bỏ chọn
                      </button>
                    </div>
                  ) : !readOnly && editableSlides.length > 1 ? (
                    <span className="hidden text-[11px] text-slate-400 sm:inline">
                      Kéo chuột qua nhiều slide để chọn cùng lúc · Kéo biểu tượng ⠿ để đổi vị trí
                    </span>
                  ) : null}
                </div>

                {!readOnly && (
                  <div className="flex min-h-8 items-center justify-end gap-1.5">
                    <div className="flex w-[116px] shrink-0 justify-start">
                      {editableSlides.length > 0 && showBodyOnActiveSlide && (
                        showHeadingOnActiveSlide ? (
                          <button
                            type="button"
                            onClick={removeHeadingFromActiveSlide}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-600 transition hover:border-rose-300 hover:bg-rose-50"
                          >
                            <X aria-hidden="true" className="size-3" /> Xóa tiêu đề
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={addHeadingToActiveSlide}
                            className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-white px-2.5 py-1 text-[11px] font-bold text-violet-700 transition hover:border-violet-300 hover:bg-violet-50"
                          >
                            <Plus aria-hidden="true" className="size-3" /> Thêm tiêu đề
                          </button>
                        )
                      )}
                    </div>
                    {editableSlides.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowClearAllSlidesConfirm(true)}
                        title="Xóa toàn bộ slide trong mục này"
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/60 px-2.5 py-1 text-[11px] font-bold text-rose-600 transition hover:border-rose-300 hover:bg-rose-100/70"
                      >
                        <Trash2 className="size-3" /> Xóa tất cả
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={addBlankSlideAfterCurrent}
                      className="inline-flex items-center gap-1 rounded-lg border border-dashed border-violet-300 bg-violet-50/60 px-2.5 py-1 text-[11px] font-bold text-violet-700 transition hover:bg-violet-100/80"
                    >
                      <Plus className="size-3" /> Thêm slide
                    </button>
                  </div>
                )}
              </div>

              {editableSlides.length === 0 ? (
                <div className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-center text-xs text-slate-400">
                  {section.kind === "song"
                    ? "Chưa có slide nào — hãy chọn phần lời bên dưới hoặc bấm “+ Thêm slide”."
                    : "Chưa có slide nào — hãy bấm “+ Thêm slide” để bắt đầu."}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canScrollThumbLeft}
                    onClick={() => scrollThumbTrack(-1)}
                    aria-label="Trượt danh sách slide sang trái"
                    title="Trượt sang trái"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:pointer-events-none disabled:opacity-30"
                  >
                    <ChevronLeft className="size-4" />
                  </button>

                  <div className="relative min-w-0 flex-1 overflow-hidden">
                    <DndContext
                      sensors={thumbSensors}
                      collisionDetection={closestCenter}
                      onDragStart={handleThumbDragStart}
                      onDragEnd={handleThumbDragEnd}
                      onDragCancel={() => {
                        setDraggingSlideId(null);
                        setDraggingClusterIds([]);
                      }}
                    >
                      <SortableContext
                        items={editableSlides.map((s) => s.id)}
                        strategy={horizontalListSortingStrategy}
                      >
                        <div
                          ref={thumbTrackRef}
                          onPointerDown={handleThumbTrackPointerDown}
                          className="relative flex gap-2.5 overflow-x-auto px-0.5 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                        >
                          {editableSlides.map((slideItem, idx) => (
                            <SortableSlideThumbnail
                              key={slideItem.id}
                              slideId={slideItem.id}
                              index={idx}
                              totalSlides={editableSlides.length}
                              aspectRatio={aspectRatio}
                              isActive={idx === safeSlideIdx}
                              isSelected={selectedIdSet.has(slideItem.id)}
                              isMultiSelected={hasMultiSelection && selectedIdSet.has(slideItem.id)}
                              isInDraggedCluster={Boolean(draggingSlideId && draggingClusterSet.has(slideItem.id))}
                              canRemove={true}
                              readOnly={readOnly}
                              onRegisterEl={registerThumbEl}
                              onSelect={(event) => handleThumbnailClick(idx, event)}
                              onDuplicate={() => duplicateSlideAt(idx)}
                              onRemove={() => removeSlideAt(idx)}
                            >
                              <SlideScaledFrame
                                aspectRatio={aspectRatio}
                                dims={dims}
                                resolvedTheme={resolvedTheme}
                                backgroundImage={slideItem.backgroundImage}
                                initialWidthPx={aspectRatio === "4:3" ? 80 : 102}
                                className="rounded-[4px] border border-slate-200/80"
                              >
                                {renderStaticSlideContent(slideItem, idx)}
                              </SlideScaledFrame>
                            </SortableSlideThumbnail>
                          ))}
                        </div>
                      </SortableContext>

                      {marqueeBox && (
                        <div
                          aria-hidden
                          style={{
                            left: marqueeBox.left,
                            top: marqueeBox.top,
                            width: marqueeBox.width,
                            height: marqueeBox.height,
                          }}
                          className="pointer-events-none absolute z-30 rounded-[4px] border border-violet-500 bg-violet-500/15"
                        />
                      )}

                      {typeof document !== "undefined" &&
                        createPortal(
                          <DragOverlay dropAnimation={null}>
                            {draggingSlide && draggingSlideIdx >= 0 ? (
                              <div className="relative">
                                {draggingClusterIds.length > 2 && (
                                  <div
                                    aria-hidden
                                    className={cn(
                                      aspectRatio === "4:3" ? "w-[88px]" : "w-[112px]",
                                      "pointer-events-none absolute inset-0 translate-x-2 translate-y-2 rotate-2 rounded-[8px] border border-violet-300 bg-violet-50/90 shadow-md",
                                    )}
                                  />
                                )}
                                {draggingClusterIds.length > 1 && (
                                  <div
                                    aria-hidden
                                    className={cn(
                                      aspectRatio === "4:3" ? "w-[88px]" : "w-[112px]",
                                      "pointer-events-none absolute inset-0 translate-x-1 translate-y-1 rotate-1 rounded-[8px] border border-violet-400 bg-white shadow-md",
                                    )}
                                  />
                                )}
                                <div
                                  className={cn(
                                    aspectRatio === "4:3" ? "w-[88px]" : "w-[112px]",
                                    "relative rounded-[8px] border-2 border-violet-500 bg-white p-1 shadow-xl",
                                  )}
                                >
                                  <div className="mb-1 flex items-center justify-between gap-1 px-0.5">
                                    <div className="inline-flex items-center gap-0.5">
                                      <GripVertical className="size-3 text-violet-500" />
                                      <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-[4px] bg-violet-600 px-1 text-[10px] font-extrabold text-white">
                                        {draggingSlideIdx + 1}
                                      </span>
                                    </div>
                                    {draggingClusterIds.length > 1 && (
                                      <span className="inline-flex h-4 items-center rounded-full bg-violet-600 px-1.5 text-[9px] font-extrabold text-white shadow-xs">
                                        {draggingClusterIds.length} slide
                                      </span>
                                    )}
                                  </div>
                                  <SlideScaledFrame
                                    aspectRatio={aspectRatio}
                                    dims={dims}
                                    resolvedTheme={resolvedTheme}
                                    backgroundImage={draggingSlide.backgroundImage}
                                    initialWidthPx={aspectRatio === "4:3" ? 80 : 102}
                                    className="rounded-[4px] border border-slate-200/80"
                                  >
                                    {renderStaticSlideContent(draggingSlide, draggingSlideIdx)}
                                  </SlideScaledFrame>
                                </div>
                              </div>
                            ) : null}
                          </DragOverlay>,
                          document.body,
                        )}
                    </DndContext>
                  </div>

                  <button
                    type="button"
                    disabled={!canScrollThumbRight}
                    onClick={() => scrollThumbTrack(1)}
                    aria-label="Trượt danh sách slide sang phải"
                    title="Trượt sang phải"
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:pointer-events-none disabled:opacity-30"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              )}

              {/* Chèn thêm lời từ bài hát & Lặp Điệp khúc */}
              {section.kind === "song" && linkedSong && !readOnly && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-0.5 text-[11px] font-bold text-slate-400">Chèn thêm lời:</span>
                    {linkedSong.parts.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() => appendSongPartSlides(part.id)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition",
                          part.kind === "chorus"
                            ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700",
                        )}
                      >
                        <Plus className="size-3" /> {part.label}
                      </button>
                    ))}
                  </div>

                  {linkedSong.parts.length > 1 && (
                    <button
                      type="button"
                      onClick={applyRepeatChorusSlides}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700 transition hover:bg-violet-100"
                      title="Tự động chèn Điệp khúc xen kẽ sau mỗi Phiên khúc"
                    >
                      <Sparkles className="size-3" /> Lặp Điệp khúc
                    </button>
                  )}
                </div>
              )}

              {/* Chèn nội dung có sẵn (Kinh / Bài hát) vào mục Văn bản */}
              {(section.kind === "text" || section.kind === "prayer") && !readOnly && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
                  <span className="mr-0.5 text-[11px] font-bold text-slate-400">Chèn nội dung có sẵn:</span>
                  <button
                    type="button"
                    onClick={() => setShowInsertPrayerModal(true)}
                    title="Chọn kinh đọc hoặc lời nguyện từ thư viện để chèn vào mục này"
                    className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-700 transition hover:bg-teal-100"
                  >
                    <BookHeart className="size-3" /> + Chèn Kinh có sẵn
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInsertSongModal(true)}
                    title="Chọn bài hát từ thư viện để chèn lời thành các slide văn bản trong mục này"
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 transition hover:bg-rose-100"
                  >
                    <Music2 className="size-3" /> + Chèn lời Bài hát
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Hộp thoại xác nhận xóa toàn bộ slide trong mục */}
          {showClearAllSlidesConfirm && (
            <div
              className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
              role="dialog"
              aria-modal="true"
              aria-label="Xác nhận xóa toàn bộ slide"
              onClick={() => setShowClearAllSlidesConfirm(false)}
            >
              <div
                className="animate-modal-panel w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                      <Trash2 className="size-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">Xóa toàn bộ slide</h3>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Mục &ldquo;{section.title || "Chưa đặt tiêu đề"}&rdquo;
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowClearAllSlidesConfirm(false)}
                    aria-label="Đóng"
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <div className="space-y-4 p-5 text-xs">
                  <p className="leading-5 text-slate-600">
                    Bạn có chắc muốn xóa toàn bộ <strong>{editableSlides.length} slide</strong> trong mục này không?
                    Sau khi xóa, bạn vẫn có thể thêm lại slide mới bất cứ lúc nào.
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowClearAllSlidesConfirm(false)}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={clearAllSlidesInSection}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 font-bold text-white shadow-xs transition hover:bg-rose-700"
                    >
                      <Trash2 className="size-3.5" /> Xóa tất cả ({editableSlides.length})
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {showInsertPrayerModal && (
            <PrayerLibraryModal
              prayers={availablePrayers}
              readOnly={readOnly}
              onSelectPrayer={insertPresetPrayer}
              onClose={() => setShowInsertPrayerModal(false)}
            />
          )}

          {showInsertSongModal && (
            <SongLibraryModal
              songs={availableSongsForInsert}
              usingDemoSongs={effectiveUsingDemoSongs}
              currentUserId={currentUserId}
              readOnly={readOnly}
              onSelectSong={insertPresetSongAsText}
              onClose={() => setShowInsertSongModal(false)}
            />
          )}
        </div>
      </div>

      {/* Cột phải (Inspector) với thanh công cụ chuyển lên header sidebar để tiết kiệm diện tích */}
      {(focusMode || !(workspaceMode && hideInspector)) && (
      <div className={cn(focusMode ? "flex min-h-0 flex-col bg-white lg:h-full lg:overflow-hidden lg:border-l lg:border-slate-200" : "")}>
      {focusMode && (
        <nav aria-label="Công cụ tùy chỉnh slide" className="shrink-0 border-b border-slate-200/80 bg-slate-50/80 p-2">
          <div className={cn("grid gap-1 rounded-xl bg-slate-200/60 p-1", section.kind === "image" ? "grid-cols-2" : "grid-cols-3")}>
            {([
              { id: "content", label: "Nội dung", icon: Type },
              { id: "design", label: "Thiết kế", icon: Sparkles },
              { id: "images", label: "Hình ảnh", icon: ImageIcon },
            ] as const)
              .filter(({ id }) => section.kind !== "image" || id !== "design")
              .map(({ id, label, icon: ToolIcon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFocusTool(id)}
                  aria-pressed={focusTool === id}
                  title={label}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold transition",
                    focusTool === id
                      ? "bg-white text-violet-700 shadow-2xs"
                      : "text-slate-600 hover:bg-white/60 hover:text-slate-900",
                  )}
                >
                  <ToolIcon className="size-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
          </div>
        </nav>
      )}
      <SlideInspectorPanel
        section={section}
        savedSectionTitle={savedSectionTitle}
        onSavedSectionTitleChange={onSavedSectionTitleChange}
        readOnly={readOnly}
        workspaceMode={workspaceMode}
        focusCategory={focusMode ? focusTool : undefined}
        showHeadingOnActiveSlide={showHeadingOnActiveSlide}
        canToggleActiveSlideHeading={Boolean(activeEditableSlide && showBodyOnActiveSlide)}
        onToggleActiveSlideHeading={showHeadingOnActiveSlide ? removeHeadingFromActiveSlide : addHeadingToActiveSlide}
        effectiveTarget={effectiveTarget}
        effectiveThemeId={effectiveThemeId}
        effectiveCustomTheme={effectiveCustomTheme}
        activeBgImage={activeBgImage}
        activeSlideId={section.kind === "image" ? undefined : activeEditableSlide?.id}
        activeSlideImages={section.kind === "image" ? undefined : activeEditableSlide?.images}
        showBgUploader={showBgUploader}
        onToggleBgUploader={() => setShowBgUploader((prev) => !prev)}
        ribbonFont={ribbonFont}
        ribbonPt={ribbonPt}
        ribbonMinPt={ribbonMinPt}
        ribbonMaxPt={ribbonMaxPt}
        ribbonLinePt={ribbonLinePt}
        ribbonMinLinePt={ribbonMinLinePt}
        ribbonMaxLinePt={ribbonMaxLinePt}
        ribbonAlign={ribbonAlign}
        ribbonColor={ribbonColor}
        pickerColor={pickerColor}
        themeFeedback={themeFeedback}
        allSettingsFeedback={allSettingsFeedback}
        uploadError={uploadError}
        hasApplyThemeToAll={Boolean(onApplyThemeToAllSections)}
        imageInspectorSlot={imageInspectorSlot}
        imageFileInputRef={imageFileInputRef}
        bgFileInputRef={bgFileInputRef}
        inlineImageFileInputRef={inlineImageFileInputRef}
        onChangeSection={(nextSection) => {
          if (
            nextSection.kind !== "image" &&
            section.kind !== "image" &&
            nextSection.title !== section.title
          ) {
            const syncedSlides = editableSlides.map((s) =>
              s.heading === section.title ? { ...s, heading: undefined } : s,
            );
            onChange({ ...nextSection, slides: syncedSlides });
            return;
          }
          onChange(nextSection);
        }}
        onMainImageFile={handleMainImageUpload}
        onBgImageFile={handleBgImageUpload}
        onInlineImageFile={handleInlineImageUpload}
        onSelectTheme={selectSectionTheme}
        onUpdateCustomTheme={updateSectionCustomTheme}
        onUpdateActiveBg={updateActiveBg}
        onClearActiveBg={() => {
          setThemeFeedback(null);
          setAllSettingsFeedback(null);
          updateActiveSlide({ backgroundImage: undefined });
        }}
        onApplyThemeToCurrentSection={handleApplyThemeToCurrentSection}
        onApplyThemeToAll={handleApplyThemeToAll}
        onUpdateFont={updateRibbonFont}
        onUpdatePt={updateRibbonPt}
        onUpdateLinePt={updateRibbonLinePt}
        onUpdateAlign={updateRibbonAlign}
        onUpdateColor={updateRibbonColor}
        onApplyAllSettingsToAllSlides={handleApplyAllSettingsToAllSlides}
      />
      </div>
      )}
    </div>
  );
}

const SectionStudioEditor = memo(SectionStudioEditorInner);
export default SectionStudioEditor;

/** Mục slide trong cột Slide View dọc: hiển thị ảnh thu nhỏ gọn gàng, hỗ trợ quét chọn nhiều, kéo-thả sắp xếp và nhân bản/xóa trực tiếp. */
function FocusSlideNavigatorItem({
  id,
  index,
  active,
  selected,
  multiSelected,
  dragging,
  disabled,
  canRemove,
  children,
  onRegisterEl,
  onSelect,
  onDuplicate,
  onRemove,
}: {
  id: string;
  index: number;
  active: boolean;
  selected: boolean;
  multiSelected: boolean;
  dragging: boolean;
  disabled: boolean;
  canRemove: boolean;
  children?: ReactNode;
  onRegisterEl: (id: string, el: HTMLDivElement | null) => void;
  onSelect: (event: MouseEvent<HTMLElement>) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });

  return (
    <div
      ref={(node) => {
        setNodeRef(node);
        onRegisterEl(id, node);
      }}
      style={{ transform: CSS.Translate.toString(transform), transition: isDragging ? "none" : transition }}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      aria-label={`Slide ${index + 1}`}
      aria-current={active ? "true" : undefined}
      aria-pressed={multiSelected}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(event as unknown as MouseEvent<HTMLElement>);
        }
      }}
      className={cn(
        "group relative flex cursor-pointer flex-col gap-1 rounded-lg border p-1 transition-all duration-150",
        active
          ? "border-violet-400 bg-violet-50/80 shadow-xs ring-1 ring-violet-200/80"
          : selected
            ? "border-violet-300 bg-violet-50/50"
            : "border-slate-200/80 bg-white hover:border-violet-200",
        (dragging || isDragging) && "opacity-40",
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          {!disabled && (
            <button
              type="button"
              data-thumb-drag-handle="true"
              {...attributes}
              {...listeners}
              onClick={(event) => event.stopPropagation()}
              aria-label={`Kéo slide ${index + 1}`}
              className="flex size-5 shrink-0 touch-none items-center justify-center rounded text-slate-300 transition hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing"
            >
              <GripVertical className="size-3" />
            </button>
          )}
          <span
            className={cn(
              "flex h-4 min-w-4 items-center justify-center rounded px-1 text-[10px] font-extrabold",
              active ? "bg-violet-700 text-white" : selected ? "bg-violet-200 text-violet-800" : "bg-slate-100 text-slate-600",
            )}
          >
            {index + 1}
          </span>
        </div>
        {!disabled && (
          <div
            data-thumb-action="true"
            onClick={(event) => event.stopPropagation()}
            className="flex shrink-0 items-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100"
          >
            <button
              type="button"
              data-thumb-action="true"
              onClick={onDuplicate}
              title={`Nhân bản slide ${index + 1}`}
              aria-label={`Nhân bản slide ${index + 1}`}
              className="rounded p-0.5 text-slate-400 hover:bg-violet-50 hover:text-violet-700"
            >
              <Copy className="size-3" />
            </button>
            <button
              type="button"
              data-thumb-action="true"
              onClick={onRemove}
              disabled={!canRemove}
              title={`Xóa slide ${index + 1}`}
              aria-label={`Xóa slide ${index + 1}`}
              className="rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
            >
              <Trash2 className="size-3" />
            </button>
          </div>
        )}
      </div>
      {children && <div className="w-full overflow-hidden rounded-[4px]">{children}</div>}
    </div>
  );
}
