"use client";

import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { Image as ImageIcon, Sparkles, Trash2, Type, X } from "lucide-react";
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

import { readEditableBodyState, setEditableCaret, syncEditableBodyDom } from "@/components/editor/editable-dom";
import { ImageLibraryModal } from "@/components/editor/image-library-modal";
import { SlideFilmstrip } from "@/components/editor/slide-filmstrip";
import { SlideInspectorPanel } from "@/components/editor/slide-inspector-panel";
import { SlideStaticContent } from "@/components/editor/slide-static-renderer";
import { SongLibraryModal } from "@/components/editor/song-library-modal";
import { StudioCanvasViewport } from "@/components/editor/studio-canvas-viewport";
import { buildPresetSongTextSlides } from "@/components/editor/studio-song-insert";
import { StudioStageToolbar } from "@/components/editor/studio-stage-toolbar";
import { useStudioShortcuts } from "@/components/editor/use-studio-shortcuts";
import { songLibrary as demoSongs } from "@/lib/demo-data";
import { registerPendingImageFile, validateLocalImageFile } from "@/lib/pending-images";
import type {
  CustomSlideTheme,
  EditableSlideItem,
  MassSection,
  MassThemeId,
  SlideAspectRatio,
  SlideBackgroundImage,
  SlideFontFamily,
  SlideImageItem,
  SlidePadding,
  SlideTextAlign,
  SlideTransitionConfig,
  Song,
  SongPart,
} from "@/lib/pptmass-types";
import { normalizeSlideTransition } from "@/lib/slide-transitions";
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
  createEditableSlidesFromSongOrder,
  createEditableSlidesFromSongPart,
  getEffectiveEditableSlides,
  getSlideDimensions,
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
  type SlideEditOperation,
} from "@/lib/slide-utils";
import { normalizeSongLyrics } from "@/lib/text-normalizer";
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
  /** Áp dụng toàn bộ cài đặt định dạng chữ (phông, cỡ chữ, giãn dòng, căn lề, màu sắc) cho tất cả slide (trừ section Hình ảnh). */
  onApplyStyleToAllSlides?: (
    sourceSection: Exclude<MassSection, { kind: "image" }>,
  ) => void;
  /** Áp dụng hiệu ứng chuyển slide cho toàn bộ các mục và slide trong bài trình chiếu (bao gồm cả slide ảnh). */
  onApplyTransitionToAllSections?: (transition: SlideTransitionConfig | undefined) => void;
  /** Áp dụng đồng thời nền (cho mục văn bản/bài hát/kinh) và hiệu ứng chuyển slide (cho cả bài). */
  onApplyDesignAndTransitionToAll?: (
    nextThemeId: MassThemeId,
    nextCustomTheme: CustomSlideTheme | undefined,
    nextBgImage: SlideBackgroundImage | undefined,
    nextTransition: SlideTransitionConfig | undefined,
    includeTheme: boolean,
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
 * - Focus Mode: dải slide ngang đặt ngay phía dưới viewport (hỗ trợ xem trước thu nhỏ, quét chọn nhiều, kéo thả, Ctrl+C/Ctrl+V, chèn nội dung/lời hát) và thanh tab công cụ đặt ở header sidebar phải.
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
  usingDemoSongs,
  currentUserId,
  onChange,
  onThemeIdChange,
  onApplyThemeToAllSections,
  onApplyStyleToAllSlides,
  onApplyTransitionToAllSections,
  onApplyDesignAndTransitionToAll,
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
  const canvasStageRef = useRef<HTMLDivElement>(null);
  const thumbCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const bodyMirrorRef = useRef<HTMLDivElement>(null);
  const bodyEditableRef = useRef<HTMLDivElement>(null);
  const headingInputRef = useRef<HTMLTextAreaElement>(null);
  const subheadingInputRef = useRef<HTMLTextAreaElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const inlineImageFileInputRef = useRef<HTMLInputElement>(null);
  const pendingCursorRef = useRef<{ slideIdx: number; offset: number } | null>(null);
  const isComposingRef = useRef(false);

  const availableSongsForInsert = useMemo(() => (songs.length > 0 ? songs : demoSongs), [songs]);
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
  const [designAndTransitionFeedback, setDesignAndTransitionFeedback] = useState<string | null>(null);
  const [allSettingsFeedback, setAllSettingsFeedback] = useState<string | null>(null);
  const [showBgUploader, setShowBgUploader] = useState(false);
  const [isBodyOverflowing, setIsBodyOverflowing] = useState(false);
  const [canScrollThumbLeft, setCanScrollThumbLeft] = useState(false);
  const [canScrollThumbRight, setCanScrollThumbRight] = useState(false);
  const [showFilmstrip, setShowFilmstrip] = useState(() => focusMode);
  const [canvasZoom, setCanvasZoom] = useState(100);
  const [showEmptyImageLibrary, setShowEmptyImageLibrary] = useState(false);
  const [stageSize, setStageSize] = useState<{ width: number; height: number } | null>(null);
  const [isDraggingImageOnCanvas, setIsDraggingImageOnCanvas] = useState(false);
  const [focusTool, setFocusTool] = useState<"content" | "design" | "images">(
    section.kind === "image" ? "images" : "content",
  );
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showClearAllSlidesConfirm, setShowClearAllSlidesConfirm] = useState(false);
  const [showInsertSongModal, setShowInsertSongModal] = useState(false);
  const [clipboardFeedback, setClipboardFeedback] = useState<string | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<{ left: number; top: number; width: number; height: number } | null>(
    null,
  );
  const didMarqueeDragRef = useRef(false);

  const thumbSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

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
  const activeTransition =
    section.kind === "image" ? section.transition : activeEditableSlide?.transition;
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

  const effectiveTarget: "title" | "body" = activeTarget;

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

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    selectSlide(idx, false);
  }

  function clearMultiSelection() {
    const activeId = activeEditableSlide?.id ?? null;
    setSlideSelection({ sectionId: section.id, ids: activeId ? [activeId] : [], anchorId: activeId });
  }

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
      section.kind === "song"
        ? normalizeSongLyrics(rawNextBody.slice(0, start + pasted.length)).length
        : start + pasted.length;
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

  function handleHeadingChange(val: string) {
    if (section.kind === "image") return;
    const prevSlideHeading = activeEditableSlide?.heading ?? section.title;
    const nextSlides = editableSlides.map((item, idx) => {
      if (idx === safeSlideIdx) return { ...item, heading: val };
      if (idx > safeSlideIdx && item.flowWithPrev && (item.heading ?? section.title) === prevSlideHeading) {
        return { ...item, heading: val };
      }
      return item;
    });
    const shouldSyncSectionTitle =
      safeSlideIdx === 0 && (isDefaultTextSectionTitle(section.title) || section.title === prevSlideHeading);
    commitSlides(nextSlides, shouldSyncSectionTitle ? { title: val } : undefined);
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
    if (onApplyStyleToAllSlides) {
      onApplyStyleToAllSlides(section);
      setAllSettingsFeedback("Đã áp dụng font chữ cho toàn bộ bài trình chiếu.");
    } else {
      setAllSettingsFeedback(`Đã áp dụng font chữ cho cả ${editableSlides.length} slide trong mục này.`);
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

  const firstSlideVis =
    section.kind !== "image" && editableSlides.length >= 1
      ? resolveSlideVisibility(section, editableSlides[0], 0)
      : { showHeading: false, showBody: false };
  const hasDedicatedTitleSlide = firstSlideVis.showHeading && !firstSlideVis.showBody;
  const hasFirstSlideInlineTitle = firstSlideVis.showHeading && firstSlideVis.showBody;

  function toggleActiveSlideHeading() {
    if (readOnly || section.kind === "image" || editableSlides.length === 0 || !activeEditableSlide) return;

    const nextShowHeading = !showHeadingOnActiveSlide;
    const nextSlides = editableSlides.map((item, idx) =>
      idx === safeSlideIdx
        ? {
            ...item,
            showHeading: nextShowHeading,
            ...(nextShowHeading
              ? {
                  flowWithPrev: false,
                  joinSeparator: undefined,
                }
              : {}),
          }
        : item,
    );
    commitSlides(
      nextSlides,
      safeSlideIdx === 0 && section.kind === "text"
        ? ({ showTitle: nextShowHeading } as Partial<MassSection>)
        : undefined,
    );
    if (!nextShowHeading) {
      setIsEditingTitle(false);
    } else {
      setActiveTarget("title");
    }
  }

  function toggleActiveSlideBody() {
    if (readOnly || section.kind === "image" || editableSlides.length === 0 || !activeEditableSlide) return;

    const nextShowBody = !showBodyOnActiveSlide;
    const nextSlides = editableSlides.map((item, idx) =>
      idx === safeSlideIdx
        ? {
            ...item,
            showBody: nextShowBody,
          }
        : item,
    );
    commitSlides(
      nextSlides,
      safeSlideIdx === 0 && section.kind === "text"
        ? ({ showContent: nextShowBody } as Partial<MassSection>)
        : undefined,
    );
    if (!nextShowBody) {
      setIsEditingBody(false);
    } else {
      setActiveTarget("body");
    }
  }

  function toggleActiveSlideSubheading() {
    if (readOnly || section.kind === "image" || editableSlides.length === 0 || !activeEditableSlide) return;
    if (showBodyOnActiveSlide) return;

    const nextShowSubheading = !showSubheadingOnActiveSlide;
    updateActiveSlide({ showSubheading: nextShowSubheading });
    if (!nextShowSubheading) {
      setIsEditingSubheading(false);
    } else {
      setActiveTarget("title");
      setTimeout(() => subheadingInputRef.current?.focus(), 0);
    }
  }

  function handleUpdateActiveTransition(nextTransition: SlideTransitionConfig) {
    if (readOnly) return;
    setDesignAndTransitionFeedback(null);
    const normalized = normalizeSlideTransition(nextTransition);
    if (section.kind === "image") {
      onChange({ ...section, transition: normalized });
      return;
    }
    // Mặc định hiệu ứng chuyển slide áp dụng đồng bộ cho toàn bộ slide trong mục hiện tại
    const syncedSlides = editableSlides.map((slide) => ({
      ...slide,
      transition: normalized ? { ...normalized } : undefined,
    }));
    onChange({ ...section, slides: syncedSlides });
  }

  function handleApplyDesignAndTransitionToAll() {
    if (readOnly) return;
    const normalized = normalizeSlideTransition(activeTransition);
    if (onApplyDesignAndTransitionToAll) {
      onApplyDesignAndTransitionToAll(
        effectiveThemeId,
        effectiveThemeId === "custom" ? { ...effectiveCustomTheme } : undefined,
        activeBgImage ? { ...activeBgImage } : undefined,
        normalized ? { ...normalized } : undefined,
        section.kind !== "image",
      );
      setDesignAndTransitionFeedback(
        section.kind === "image"
          ? "Đã áp dụng hiệu ứng cho toàn bộ bài trình chiếu."
          : "Đã áp dụng nền và hiệu ứng cho toàn bộ bài trình chiếu.",
      );
      return;
    }
    if (onApplyTransitionToAllSections) {
      onApplyTransitionToAllSections(normalized ? { ...normalized } : undefined);
      setDesignAndTransitionFeedback("Đã áp dụng hiệu ứng cho toàn bộ bài trình chiếu.");
    }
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

  function insertPresetSongAsText(song: Song, orderedParts?: SongPart[]) {
    if (readOnly || (section.kind !== "text" && section.kind !== "prayer")) return;
    const songSlides = buildPresetSongTextSlides({
      section,
      song,
      orderedParts,
      aspectRatio,
      effectiveSlidePadding,
      activeBgImage,
    });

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

  const renderStaticSlide = (slideItem: EditableSlideItem, idx: number, includeImages = true) => {
    if (section.kind === "image") return null;
    return (
      <SlideStaticContent
        section={section}
        slideItem={slideItem}
        index={idx}
        aspectRatio={aspectRatio}
        effectiveSlidePadding={effectiveSlidePadding}
        resolvedTheme={resolvedTheme}
        titleFont={titleFont}
        titleTypo={titleTypo}
        rawCustomTitlePt={rawCustomTitlePt}
        rawCustomTitleLinePt={rawCustomTitleLinePt}
        titleAlign={titleAlign}
        titleColor={titleColor}
        bodyFont={bodyFont}
        bodyTypo={bodyTypo}
        bodyAlign={bodyAlign}
        bodyColor={bodyColor}
        showPartPrefix={showPartPrefix}
        includeImages={includeImages}
      />
    );
  };

  useEffect(() => {
    if (!clipboardFeedback) return;
    const timer = window.setTimeout(() => setClipboardFeedback(null), 2400);
    return () => window.clearTimeout(timer);
  }, [clipboardFeedback]);

  useStudioShortcuts({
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
    onSetActiveSlideIdx: setActiveSlideIdx,
    onSetSlideSelection: setSlideSelection,
    onSetClipboardFeedback: setClipboardFeedback,
    onPasteMainImage: handleMainImageUpload,
    onPasteInlineImage: handleInlineImageUpload,
  });

  useLayoutEffect(() => {
    if (!workspaceMode) return;
    const el = canvasStageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nextW = Math.round(rect.width);
        const nextH = Math.round(rect.height);
        setStageSize((prev) =>
          prev && Math.abs(prev.width - nextW) <= 2 && Math.abs(prev.height - nextH) <= 2
            ? prev
            : { width: nextW, height: nextH },
        );
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [workspaceMode, showFilmstrip, hideInspector]);

  const draggingSlideIdx = draggingSlideId ? editableSlides.findIndex((s) => s.id === draggingSlideId) : -1;
  const draggingSlide = draggingSlideIdx >= 0 ? editableSlides[draggingSlideIdx] : undefined;
  const canvasBaseWidth = aspectRatio === "4:3" ? 500 : 680;
  const computedFitWidth = useMemo(() => {
    if (!workspaceMode || !stageSize) return canvasBaseWidth;
    const slideRatio = aspectRatio === "4:3" ? 4 / 3 : 16 / 9;
    const isCompactViewport = stageSize.width < 640;
    const navReserve = isCompactViewport ? 12 : 104;
    const padReserve = isCompactViewport ? 12 : 40;
    const availW = Math.max(220, stageSize.width - navReserve - padReserve);
    const availH = Math.max(150, stageSize.height - 24);
    return Math.min(availW, availH * slideRatio);
  }, [workspaceMode, stageSize, canvasBaseWidth, aspectRatio]);
  const canvasMaxWidth = Math.max(200, Math.round((computedFitWidth * canvasZoom) / 100));

  return (
    <div
      className={cn(
        "min-w-0",
        workspaceMode
          ? cn(
              "flex min-h-0 flex-1 flex-col overflow-hidden lg:grid lg:h-full",
              hideInspector
                ? "lg:grid-cols-1"
                : focusMode
                  ? "lg:grid-cols-[minmax(0,1fr)_336px] xl:grid-cols-[minmax(0,1fr)_360px]"
                  : "lg:grid-cols-[minmax(0,1fr)_290px]",
            )
          : "grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_340px]",
      )}
    >
      {/* Cột chính (Giữa): Fixed Center Workspace gồm Header bar + Canvas auto-fit + Filmstrip ngang */}
      <div
        className={cn(
          "flex min-w-0 flex-col",
          workspaceMode
            ? "min-h-0 flex-1 overflow-hidden bg-slate-100/75 lg:h-full"
            : "",
        )}
      >
        <div
          className={cn(
            "flex w-full min-w-0 flex-1 flex-col",
            workspaceMode ? "min-h-0 overflow-hidden" : "mx-auto max-w-[880px] gap-3",
          )}
        >
          <StudioStageToolbar
            section={section}
            workspaceMode={workspaceMode}
            focusMode={focusMode}
            readOnly={readOnly}
            headerSlot={headerSlot}
            editableSlideCount={editableSlides.length}
            safeSlideIdx={safeSlideIdx}
            canvasZoom={canvasZoom}
            showFilmstrip={showFilmstrip}
            hideInspector={hideInspector}
            onOpenInsertSong={() => setShowInsertSongModal(true)}
            onZoomChange={setCanvasZoom}
            onResetZoom={() => setCanvasZoom(100)}
            onToggleFilmstrip={() => setShowFilmstrip((v) => !v)}
            onToggleInspector={onToggleInspector}
          />

          <StudioCanvasViewport
            section={section}
            workspaceMode={workspaceMode}
            readOnly={readOnly}
            aspectRatio={aspectRatio}
            dims={dims}
            resolvedTheme={resolvedTheme}
            effectiveSlidePadding={effectiveSlidePadding}
            boxes={boxes}
            canvasStageRef={canvasStageRef}
            headingInputRef={headingInputRef}
            subheadingInputRef={subheadingInputRef}
            bodyMirrorRef={bodyMirrorRef}
            bodyEditableRef={bodyEditableRef}
            imageFileInputRef={imageFileInputRef}
            isComposingRef={isComposingRef}
            canvasMaxWidth={canvasMaxWidth}
            canvasZoom={canvasZoom}
            isDraggingImageOnCanvas={isDraggingImageOnCanvas}
            onDraggingImageChange={setIsDraggingImageOnCanvas}
            editableSlidesCount={editableSlides.length}
            safeSlideIdx={safeSlideIdx}
            activeEditableSlide={activeEditableSlide}
            activeBgImage={activeBgImage}
            showHeadingOnActiveSlide={showHeadingOnActiveSlide}
            showBodyOnActiveSlide={showBodyOnActiveSlide}
            showSubheadingOnActiveSlide={showSubheadingOnActiveSlide}
            activeHeadingValue={activeHeadingValue}
            activeSubheadingValue={activeSubheadingValue}
            activeBodyValue={activeBodyValue}
            activeBodyPrefix={activeBodyPrefix}
            titleFont={titleFont}
            titleTypo={titleTypo}
            subheadingPt={subheadingPt}
            subheadingLinePt={subheadingLinePt}
            titleAlign={titleAlign}
            titleColor={titleColor}
            bodyFont={bodyFont}
            bodyTypo={bodyTypo}
            bodyAlign={bodyAlign}
            bodyColor={bodyColor}
            isEditingTitle={isEditingTitle}
            isEditingSubheading={isEditingSubheading}
            isEditingBody={isEditingBody}
            isBodyOverflowing={isBodyOverflowing}
            readOnlySlideContent={
              activeEditableSlide ? renderStaticSlide(activeEditableSlide, safeSlideIdx, false) : null
            }
            onSetActiveTarget={setActiveTarget}
            onSetEditingTitle={setIsEditingTitle}
            onSetEditingSubheading={setIsEditingSubheading}
            onSetEditingBody={setIsEditingBody}
            onSelectSlide={(idx) => selectSlide(idx)}
            onHeadingChange={handleHeadingChange}
            onUpdateActiveSlide={updateActiveSlide}
            onUpdateActiveSlideImages={updateActiveSlideImages}
            onEditableBodyInput={handleEditableBodyInput}
            onEditableBodyPaste={handleEditableBodyPaste}
            onEditableBodyKeyDown={handleEditableBodyKeyDown}
            onEditableBodyMouseUp={handleEditableBodyMouseUp}
            onOpenEmptyImageLibrary={() => setShowEmptyImageLibrary(true)}
            onDropMainImage={handleMainImageUpload}
            onDropInlineImages={(files) => {
              for (const file of files) {
                handleInlineImageUpload(file);
              }
            }}
          />

          {showFilmstrip && (
            <SlideFilmstrip
              section={section}
              workspaceMode={workspaceMode}
              readOnly={readOnly}
              aspectRatio={aspectRatio}
              dims={dims}
              resolvedTheme={resolvedTheme}
              editableSlides={editableSlides}
              safeSlideIdx={safeSlideIdx}
              selectedOrderedIds={selectedOrderedIds}
              selectedIdSet={selectedIdSet}
              hasMultiSelection={hasMultiSelection}
              clipboardFeedback={clipboardFeedback}
              canScrollThumbLeft={canScrollThumbLeft}
              canScrollThumbRight={canScrollThumbRight}
              thumbTrackRef={thumbTrackRef}
              thumbSensors={thumbSensors}
              draggingSlideId={draggingSlideId}
              draggingSlide={draggingSlide}
              draggingSlideIdx={draggingSlideIdx}
              draggingClusterIds={draggingClusterIds}
              draggingClusterSet={draggingClusterSet}
              marqueeBox={marqueeBox}
              linkedSong={linkedSong}
              renderSlideContent={(slideItem, idx) => renderStaticSlide(slideItem, idx)}
              onRegisterThumbEl={registerThumbEl}
              onScrollThumbTrack={scrollThumbTrack}
              onThumbTrackPointerDown={handleThumbTrackPointerDown}
              onThumbDragStart={handleThumbDragStart}
              onThumbDragEnd={handleThumbDragEnd}
              onThumbDragCancel={() => {
                setDraggingSlideId(null);
                setDraggingClusterIds([]);
              }}
              onThumbnailClick={handleThumbnailClick}
              onDuplicateSlideAt={duplicateSlideAt}
              onRemoveSlideAt={removeSlideAt}
              onDuplicateSelectedSlides={duplicateSelectedSlides}
              onRemoveSelectedSlides={removeSelectedSlides}
              onClearMultiSelection={clearMultiSelection}
              onAddBlankSlide={addBlankSlideAfterCurrent}
              onRequestClearAllSlides={() => setShowClearAllSlidesConfirm(true)}
              onAppendSongPartSlides={appendSongPartSlides}
              onApplyRepeatChorusSlides={applyRepeatChorusSlides}
            />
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

      {/* Thanh công cụ đáy cố định trên Mobile / Tablet (< lg) để mở nhanh Bottom Sheet Inspector */}
      {workspaceMode && focusMode && !(workspaceMode && hideInspector) && (
        <nav
          aria-label="Mở bảng tùy chỉnh slide trên di động"
          className="flex shrink-0 items-center gap-1.5 border-t border-slate-200 bg-white px-2.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
        >
          {([
            { id: "content", label: "Nội dung", icon: Type },
            { id: "design", label: "Thiết kế", icon: Sparkles },
            { id: "images", label: "Hình ảnh", icon: ImageIcon },
          ] as const).map(({ id, label, icon: ToolIcon }) => {
            const active = mobileInspectorOpen && focusTool === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setFocusTool(id);
                  setMobileInspectorOpen(true);
                }}
                aria-pressed={active}
                className={cn(
                  "flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition",
                  active
                    ? "border-violet-300 bg-violet-50 text-violet-700"
                    : "border-slate-200 bg-slate-50/80 text-slate-700 hover:border-violet-200 hover:bg-violet-50/50 hover:text-violet-700",
                )}
              >
                <ToolIcon className="size-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Cột phải (Inspector): cố định trên Desktop (lg+), Bottom Sheet trượt trên Mobile (< lg) */}
      {!(workspaceMode && hideInspector) && (
        <div
          onClick={(event) => {
            if (workspaceMode && focusMode && mobileInspectorOpen && event.target === event.currentTarget) {
              setMobileInspectorOpen(false);
            }
          }}
          className={cn(
            workspaceMode && focusMode
              ? mobileInspectorOpen
                ? "fixed inset-0 z-50 flex flex-col justify-end bg-slate-950/35 lg:static lg:z-auto lg:h-full lg:min-h-0 lg:justify-start lg:overflow-hidden lg:border-l lg:border-slate-200 lg:bg-white"
                : "hidden lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:overflow-hidden lg:border-l lg:border-slate-200 lg:bg-white"
              : focusMode
                ? "flex min-h-0 flex-col bg-white lg:h-full lg:overflow-hidden lg:border-l lg:border-slate-200"
                : "",
          )}
        >
          <div
            className={cn(
              "flex min-h-0 flex-col bg-white",
              workspaceMode && focusMode
                ? "max-h-[65dvh] rounded-t-2xl border-t border-slate-200 shadow-2xl lg:h-full lg:max-h-none lg:flex-1 lg:rounded-none lg:border-t-0 lg:shadow-none"
                : "flex-1",
            )}
          >
            {focusMode && (
              <nav aria-label="Công cụ tùy chỉnh slide" className="shrink-0 border-b border-slate-200/80 bg-slate-50/80 p-2">
                <div className="flex items-center gap-1.5">
                  <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl bg-slate-200/60 p-1">
                    {([
                      { id: "content", label: "Nội dung", icon: Type },
                      { id: "design", label: "Thiết kế", icon: Sparkles },
                      { id: "images", label: "Hình ảnh", icon: ImageIcon },
                    ] as const).map(({ id, label, icon: ToolIcon }) => (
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
                  {workspaceMode && (
                    <button
                      type="button"
                      onClick={() => setMobileInspectorOpen(false)}
                      aria-label="Đóng bảng tùy chỉnh"
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:hidden"
                    >
                      <X className="size-4" />
                    </button>
                  )}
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
            showBodyOnActiveSlide={showBodyOnActiveSlide}
            showSubheadingOnActiveSlide={showSubheadingOnActiveSlide}
            canToggleActiveSlideVisibility={Boolean(activeEditableSlide)}
            canToggleActiveSlideSubheading={Boolean(activeEditableSlide && !showBodyOnActiveSlide)}
            onToggleActiveSlideHeading={toggleActiveSlideHeading}
            onToggleActiveSlideBody={toggleActiveSlideBody}
            onToggleActiveSlideSubheading={toggleActiveSlideSubheading}
            effectiveTarget={effectiveTarget}
            onSelectFormatTarget={(target) => setActiveTarget(target)}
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
            activeTransition={activeTransition}
            designAndTransitionFeedback={designAndTransitionFeedback}
            hasApplyDesignAndTransitionToAll={Boolean(
              onApplyDesignAndTransitionToAll || onApplyTransitionToAllSections,
            )}
            onUpdateActiveTransition={handleUpdateActiveTransition}
            onApplyDesignAndTransitionToAll={handleApplyDesignAndTransitionToAll}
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
        </div>
      )}

      {showEmptyImageLibrary && section.kind === "image" && (
        <ImageLibraryModal
          currentImageUrl={section.imageUrl}
          onSelect={(url) => {
            onChange({ ...section, imageUrl: url });
            setShowEmptyImageLibrary(false);
          }}
          onClose={() => setShowEmptyImageLibrary(false)}
        />
      )}
    </div>
  );
}

const SectionStudioEditor = memo(SectionStudioEditorInner);
export default SectionStudioEditor;
