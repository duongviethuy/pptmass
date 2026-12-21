"use client";

import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { saveMassSlide } from "@/app/editor/actions";
import { deleteSavedSection, saveNewSection, updateSavedSection } from "@/app/sections/actions";
import { AddSequenceModal } from "@/components/editor/add-sequence-modal";
import { ImageSectionPicker } from "@/components/editor/image-section-picker";
import { MassEditorHeader } from "@/components/editor/mass-editor-header";
import { SavedSectionPickerModal, SavedSectionStudioModal } from "@/components/editor/mass-editor-modals";
import { MassSequenceSidebar } from "@/components/editor/mass-sequence-sidebar";
import { SaveSectionModal } from "@/components/editor/save-section-modal";
import { DEFAULT_IMAGE_TITLES, IMAGE_CATEGORY_LABELS, SECTION_META } from "@/components/editor/section-meta";
import { SongLibraryModal } from "@/components/editor/song-library-modal";
import { FullscreenPlayer } from "@/components/presentation/fullscreen-player";
import { PresentationLaunchModal } from "@/components/presentation/presentation-launch-modal";
import { openAudienceWindow } from "@/components/presentation/presentation-utils";
import { PresenterConsole } from "@/components/presentation/presenter-console";
import SectionStudioEditor from "@/components/section-studio-editor";
import type { CurrentUser } from "@/lib/auth";
import { songLibrary as demoSongs } from "@/lib/demo-data";
import { extractFilenameFromDisposition, triggerBlobDownload } from "@/lib/format";
import { buildExportPptxPayload, normalizeSectionForStorage } from "@/lib/payload-normalizer";
import {
  countPendingImagesInSections,
  inlinePendingImagesForExport,
  revokePendingImageUrl,
  rollbackUploadedImages,
  uploadPendingImagesForSections,
} from "@/lib/pending-images";
import {
  buildPresentationDeck,
  findGlobalSlideIndex,
  type PresentationDeck,
  type PresentationDisplayMode,
  type PresentationStartFrom,
} from "@/lib/presentation";
import type {
  CustomSlideTheme,
  Mass,
  MassSection,
  MassThemeId,
  SavedSection,
  SlideBackgroundImage,
  SlideTransitionConfig,
  Song,
} from "@/lib/pptmass-types";
import {
  DEFAULT_CUSTOM_THEME,
  DEFAULT_SLIDE_PADDING,
  buildSectionSlides,
  cloneSectionWithNewId,
  createUnifiedSectionFromSong,
  findSlidePaddingPreset,
  getEffectiveEditableSlides,
  normalizeSlidePadding,
  reflowEditableSlides,
  type SlidePreviewItem,
} from "@/lib/slide-utils";
import { cn, generateUuid } from "@/lib/utils";

function createInitialMass(currentUser?: CurrentUser | null, defaultDate = ""): Mass {
  return {
    id: "draft-mass-1",
    title: "Thánh Lễ Chúa Nhật",
    celebrationDate: defaultDate,
    aspectRatio: currentUser?.defaultAspectRatio ?? "16:9",
    slidePadding: currentUser?.defaultSlidePadding
      ? normalizeSlidePadding(currentUser.defaultSlidePadding)
      : { ...DEFAULT_SLIDE_PADDING },
    themeId: "pure-white",
    customTheme: DEFAULT_CUSTOM_THEME,
    isPublic: false,
    createdBy: currentUser?.id,
    createdByName: currentUser?.name ?? "Bạn",
    sections: [
      {
        id: "sec-text-1",
        kind: "text",
        title: "NỘI DUNG MỚI",
        content: "",
        slides: [
          {
            id: "sec-text-1-s-1",
            showHeading: true,
            body: "Nhập nội dung hiển thị trên slide.",
            showBody: true,
          },
        ],
        style: { fontSize: "xlarge", fontFamily: "Arial", showTitleOnEverySlide: false },
      },
    ],
  };
}

/** Trình soạn thảo bài trình chiếu Thánh lễ toàn trang (trình tự mục, lịch sử undo/redo, lưu, trình chiếu và xuất PPTX). */
export default function MassEditor({
  userMenu,
  initialMass = null,
  initialSongs = [],
  initialSavedSections = [],
  currentUser,
  defaultDate = "",
}: {
  userMenu?: ReactNode;
  initialMass?: Mass | null;
  initialSongs?: Song[];
  initialSavedSections?: SavedSection[];
  currentUser?: CurrentUser | null;
  defaultDate?: string;
}) {
  const usingDemoSongs = initialSongs.length === 0;
  const availableSongs = useMemo(() => (initialSongs.length > 0 ? initialSongs : demoSongs), [initialSongs]);

  const [mass, setMass] = useState<Mass>(() => {
    if (!initialMass) return createInitialMass(currentUser, defaultDate);
    if (!currentUser) return initialMass;
    return {
      ...initialMass,
      aspectRatio: currentUser.defaultAspectRatio,
      slidePadding: normalizeSlidePadding(currentUser.defaultSlidePadding),
    };
  });
  const [persistedSlideId, setPersistedSlideId] = useState<string | null>(() => initialMass?.id ?? null);
  const [isSavingSlide, setIsSavingSlide] = useState(false);
  const [savingSlideStage, setSavingSlideStage] = useState<"uploading" | "saving" | null>(null);
  const [selectedId, setSelectedId] = useState<string>(() => (initialMass ?? mass).sections[0]?.id ?? "");
  const [activeSlideIdxInSection, setActiveSlideIdxInSection] = useState(0);
  const [showAddSequenceModal, setShowAddSequenceModal] = useState(false);
  const focusMode = true;
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [historyAvailability, setHistoryAvailability] = useState({ canUndo: false, canRedo: false });
  const skipNextHistoryRef = useRef(false);
  const historyRef = useRef<{ past: Mass[]; future: Mass[]; last: Mass; applying: boolean }>({
    past: [],
    future: [],
    last: mass,
    applying: false,
  });

  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [savedSections, setSavedSections] = useState<SavedSection[]>(initialSavedSections);
  const [savedSectionQuery, setSavedSectionQuery] = useState("");
  const [savingSectionId, setSavingSectionId] = useState<string | null>(null);
  const [sectionToPromptSave, setSectionToPromptSave] = useState<MassSection | null>(null);
  const [studioModal, setStudioModal] = useState<{ savedId: string; savedTitle: string; draft: MassSection } | null>(
    null,
  );
  const [isModalSaving, setIsModalSaving] = useState(false);

  const [showSongLibraryModal, setShowSongLibraryModal] = useState(false);
  const [showSavedSectionPicker, setShowSavedSectionPicker] = useState(false);
  const [savedPickerQuery, setSavedPickerQuery] = useState("");
  const [mobileSectionsOpen, setMobileSectionsOpen] = useState(false);

  const activePaddingLabel = useMemo(
    () => findSlidePaddingPreset(mass.slidePadding)?.label ?? "Mặc định",
    [mass.slidePadding],
  );

  // Chế độ trình chiếu (Modal chọn tùy chọn -> Toàn màn hình hoặc 2 màn hình kiểu MS PowerPoint)
  const [launchDeck, setLaunchDeck] = useState<PresentationDeck | null>(null);
  const [activePresentation, setActivePresentation] = useState<
    | { mode: "fullscreen"; deck: PresentationDeck; initialIndex: number }
    | {
        mode: "presenter";
        sessionId: string;
        deck: PresentationDeck;
        initialIndex: number;
        audienceWindow: Window | null;
      }
    | null
  >(null);

  const [notice, setNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const showSuccess = (message: string) => setNotice({ type: "success", message });
  const showError = (message: string) => setNotice({ type: "error", message });

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const history = historyRef.current;
    if (skipNextHistoryRef.current) {
      skipNextHistoryRef.current = false;
      history.last = mass;
      setHasUnsavedChanges(false);
      return;
    }
    if (history.applying) {
      history.applying = false;
      history.last = mass;
      return;
    }
    if (history.last !== mass) {
      history.past = [...history.past.slice(-39), history.last];
      history.future = [];
      history.last = mass;
      setHistoryAvailability({ canUndo: history.past.length > 0, canRedo: false });
      setHasUnsavedChanges(true);
    }
  }, [mass]);

  function undoMassChange() {
    const history = historyRef.current;
    const previous = history.past.pop();
    if (!previous) return;
    history.future.unshift(history.last);
    history.applying = true;
    setMass(previous);
    setHasUnsavedChanges(true);
    setActiveSlideIdxInSection(0);
    setHistoryAvailability({ canUndo: history.past.length > 0, canRedo: history.future.length > 0 });
    const selectedStillExists = previous.sections.some((section) => section.id === selectedId);
    if (!selectedStillExists) {
      setSelectedId(previous.sections[0]?.id ?? "");
      setActiveSlideIdxInSection(0);
    }
  }

  function redoMassChange() {
    const history = historyRef.current;
    const next = history.future.shift();
    if (!next) return;
    history.past.push(history.last);
    history.applying = true;
    setMass(next);
    setHasUnsavedChanges(true);
    setActiveSlideIdxInSection(0);
    setHistoryAvailability({ canUndo: history.past.length > 0, canRedo: history.future.length > 0 });
    const selectedStillExists = next.sections.some((section) => section.id === selectedId);
    if (!selectedStillExists) {
      setSelectedId(next.sections[0]?.id ?? "");
      setActiveSlideIdxInSection(0);
    }
  }

  const readOnly = false;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const songLookup = useMemo(() => {
    const map = new Map<string, Song>();
    for (const item of demoSongs) map.set(item.id, item);
    for (const item of availableSongs) map.set(item.id, item);
    return map;
  }, [availableSongs]);

  const selectedSection = useMemo(
    () => mass.sections.find((section) => section.id === selectedId) ?? mass.sections[0],
    [mass.sections, selectedId],
  );

  const sectionSlidesMap = useMemo(() => {
    const map = new Map<string, SlidePreviewItem[]>();
    for (const section of mass.sections) {
      const linkedSong = section.kind === "song" ? songLookup.get(section.songId) : undefined;
      map.set(section.id, buildSectionSlides(section, linkedSong, mass.aspectRatio, mass.slidePadding));
    }
    return map;
  }, [mass.sections, mass.aspectRatio, mass.slidePadding, songLookup]);

  const totalSlides = useMemo(
    () =>
      mass.sections.reduce(
        (sum, section) =>
          sum + (section.kind === "image" ? 0 : (sectionSlidesMap.get(section.id)?.length ?? 0)),
        0,
      ),
    [mass.sections, sectionSlidesMap],
  );
  const totalDeckItems = useMemo(
    () => mass.sections.reduce((sum, section) => sum + (sectionSlidesMap.get(section.id)?.length ?? 0), 0),
    [mass.sections, sectionSlidesMap],
  );
  const imageInsertCount = totalDeckItems - totalSlides;

  const activeSlides = selectedSection ? (sectionSlidesMap.get(selectedSection.id) ?? []) : [];
  const customTheme = mass.customTheme ?? DEFAULT_CUSTOM_THEME;
  const pendingImageCount = useMemo(() => countPendingImagesInSections(mass.sections), [mass.sections]);

  const filteredSavedSections = useMemo(() => {
    const q = savedSectionQuery.trim().toLocaleLowerCase("vi-VN");
    if (!q) return savedSections;
    return savedSections.filter(
      (item) =>
        item.title.toLocaleLowerCase("vi-VN").includes(q) ||
        (item.sectionData.title ?? "").toLocaleLowerCase("vi-VN").includes(q),
    );
  }, [savedSections, savedSectionQuery]);

  const filteredSavedPickerSections = useMemo(() => {
    const q = savedPickerQuery.trim().toLocaleLowerCase("vi-VN");
    if (!q) return savedSections;
    return savedSections.filter(
      (item) =>
        item.title.toLocaleLowerCase("vi-VN").includes(q) ||
        (item.sectionData.title ?? "").toLocaleLowerCase("vi-VN").includes(q),
    );
  }, [savedSections, savedPickerQuery]);

  function updateMassField<K extends keyof Mass>(key: K, value: Mass[K]) {
    if (readOnly) return;
    setNotice(null);
    setMass((current) => ({ ...current, [key]: value }));
  }

  const applyThemeToAllNonImageSections = useCallback(
    (
      nextThemeId: MassThemeId,
      nextCustomTheme?: CustomSlideTheme,
      nextBgImage?: SlideBackgroundImage,
    ) => {
      if (readOnly) return;
      setNotice(null);
      setMass((current) => ({
        ...current,
        themeId: nextThemeId,
        customTheme: nextThemeId === "custom" && nextCustomTheme ? { ...nextCustomTheme } : current.customTheme,
        sections: current.sections.map((sec) => {
          if (sec.kind === "image") return sec;
          const linked = sec.kind === "song" ? songLookup.get(sec.songId) : undefined;
          const baseSlides = getEffectiveEditableSlides(sec, linked, current.aspectRatio);
          const syncedSlides = baseSlides.map((s) => ({
            ...s,
            backgroundImage: nextBgImage ? { ...nextBgImage } : undefined,
          }));
          return {
            ...sec,
            themeId: nextThemeId,
            customTheme: nextThemeId === "custom" && nextCustomTheme ? { ...nextCustomTheme } : undefined,
            slides: syncedSlides,
          };
        }),
      }));
    },
    [readOnly, songLookup],
  );

  const applyTransitionToAllSections = useCallback(
    (nextTransition: SlideTransitionConfig | undefined) => {
      if (readOnly) return;
      setNotice(null);
      setMass((current) => ({
        ...current,
        sections: current.sections.map((sec) => {
          if (sec.kind === "image") {
            return {
              ...sec,
              transition: nextTransition ? { ...nextTransition } : undefined,
            };
          }
          const linked = sec.kind === "song" ? songLookup.get(sec.songId) : undefined;
          const baseSlides = getEffectiveEditableSlides(sec, linked, current.aspectRatio);
          return {
            ...sec,
            slides: baseSlides.map((s) => ({
              ...s,
              transition: nextTransition ? { ...nextTransition } : undefined,
            })),
          };
        }),
      }));
    },
    [readOnly, songLookup],
  );

  const applyDesignAndTransitionToAllSections = useCallback(
    (
      nextThemeId: MassThemeId,
      nextCustomTheme: CustomSlideTheme | undefined,
      nextBgImage: SlideBackgroundImage | undefined,
      nextTransition: SlideTransitionConfig | undefined,
      includeTheme: boolean,
    ) => {
      if (readOnly) return;
      setNotice(null);
      setMass((current) => ({
        ...current,
        ...(includeTheme
          ? {
              themeId: nextThemeId,
              customTheme: nextThemeId === "custom" && nextCustomTheme ? { ...nextCustomTheme } : current.customTheme,
            }
          : {}),
        sections: current.sections.map((sec) => {
          if (sec.kind === "image") {
            return {
              ...sec,
              transition: nextTransition ? { ...nextTransition } : undefined,
            };
          }
          const linked = sec.kind === "song" ? songLookup.get(sec.songId) : undefined;
          const baseSlides = getEffectiveEditableSlides(sec, linked, current.aspectRatio);
          return {
            ...sec,
            ...(includeTheme
              ? {
                  themeId: nextThemeId,
                  customTheme: nextThemeId === "custom" && nextCustomTheme ? { ...nextCustomTheme } : undefined,
                }
              : {}),
            slides: baseSlides.map((s) => ({
              ...s,
              ...(includeTheme ? { backgroundImage: nextBgImage ? { ...nextBgImage } : undefined } : {}),
              transition: nextTransition ? { ...nextTransition } : undefined,
            })),
          };
        }),
      }));
    },
    [readOnly, songLookup],
  );

  const applyStyleToAllNonImageSections = useCallback(
    (sourceSection: Exclude<MassSection, { kind: "image" }>) => {
      if (readOnly) return;
      setNotice(null);
      const sharedStyle = {
        ...sourceSection.style,
        ...(sourceSection.kind === "text"
          ? {
              titleFontFamily: sourceSection.style.titleFontFamily ?? sourceSection.titleFontFamily,
              titleFontSizePt: sourceSection.style.titleFontSizePt ?? sourceSection.titleFontSizePt,
              titleLineSpacingPt: sourceSection.style.titleLineSpacingPt ?? sourceSection.titleLineSpacingPt,
              titleAlign: sourceSection.style.titleAlign ?? sourceSection.titleAlign,
              titleColor: sourceSection.style.titleColor ?? sourceSection.titleColor,
              contentColor: sourceSection.style.contentColor ?? sourceSection.contentColor,
            }
          : {}),
      };

      setMass((current) => ({
        ...current,
        sections: current.sections.map((sec) => {
          if (sec.kind === "image") return sec;
          const linked = sec.kind === "song" ? songLookup.get(sec.songId) : undefined;
          const baseSlides = getEffectiveEditableSlides(sec, linked, current.aspectRatio);
          const nextSec: Exclude<MassSection, { kind: "image" }> =
            sec.kind === "text"
              ? {
                  ...sec,
                  style: { ...sec.style, ...sharedStyle },
                  titleFontFamily: sharedStyle.titleFontFamily ?? sec.titleFontFamily,
                  titleFontSizePt: sharedStyle.titleFontSizePt ?? sec.titleFontSizePt,
                  titleLineSpacingPt: sharedStyle.titleLineSpacingPt ?? sec.titleLineSpacingPt,
                  titleAlign: sharedStyle.titleAlign ?? sec.titleAlign,
                  titleColor: sharedStyle.titleColor ?? sec.titleColor,
                  contentColor: sharedStyle.contentColor ?? sec.contentColor,
                }
              : {
                  ...sec,
                  style: { ...sec.style, ...sharedStyle },
                };
          const { slides: reflowedSlides } = reflowEditableSlides(
            baseSlides,
            nextSec,
            current.aspectRatio,
            undefined,
            undefined,
            undefined,
            current.slidePadding,
          );
          if (nextSec.kind === "text") {
            return {
              ...nextSec,
              slides: reflowedSlides,
              content: reflowedSlides[0]?.body ?? nextSec.content,
            };
          }
          return {
            ...nextSec,
            slides: reflowedSlides,
          };
        }),
      }));
    },
    [readOnly, songLookup],
  );

  const updateSection = useCallback(
    (id: string, updater: (section: MassSection) => MassSection) => {
      if (readOnly) return;
      setNotice(null);
      setMass((current) => ({
        ...current,
        sections: current.sections.map((section) => (section.id === id ? updater(section) : section)),
      }));
    },
    [readOnly],
  );

  const selectedSectionId = selectedSection?.id;
  const handleSelectedSectionChange = useCallback(
    (nextSection: MassSection) => {
      if (!selectedSectionId) return;
      updateSection(selectedSectionId, () => nextSection);
    },
    [selectedSectionId, updateSection],
  );

  function insertSectionAt(newSection: MassSection, targetIndex: number | null) {
    setMass((current) => {
      if (targetIndex === null || targetIndex < 0 || targetIndex >= current.sections.length) {
        return { ...current, sections: [...current.sections, newSection] };
      }
      const nextSections = [...current.sections];
      nextSections.splice(targetIndex, 0, newSection);
      return { ...current, sections: nextSections };
    });
    setSelectedId(newSection.id);
    setActiveSlideIdxInSection(0);
  }

  function addSong(song: Song) {
    if (readOnly) return;
    const id = `song-${generateUuid()}`;
    const newSection = createUnifiedSectionFromSong(song, id, mass.aspectRatio);
    setNotice(null);
    insertSectionAt(newSection, mass.sections.length);
    setShowSongLibraryModal(false);
  }

  function addSection(
    kind: "text" | "image",
    targetIndex: number | null = mass.sections.length,
    customTitle?: string,
  ) {
    if (readOnly) return;
    const id = `${kind}-${generateUuid()}`;
    const cleanedTitle = customTitle?.trim();
    const section: MassSection =
      kind === "image"
        ? { id, kind, title: cleanedTitle || "ẢNH BÌA LỄ", imageCategory: "cover", imageFit: "cover" }
        : {
            id,
            kind: "text",
            title: cleanedTitle || "NỘI DUNG MỚI",
            content: "Nhập nội dung hiển thị trên slide.",
            slides: [
              {
                id: `${id}-s-1`,
                showHeading: true,
                body: "Nhập nội dung hiển thị trên slide.",
                showBody: true,
              },
            ],
            showTitle: true,
            showContent: true,
            titleFontFamily: "Arial",
            titleFontSize: "large",
            style: { fontSize: "xlarge", fontFamily: "Arial", showTitleOnEverySlide: false },
          };
    setNotice(null);
    insertSectionAt(section, targetIndex);
  }

  function renameSection(id: string, nextTitle: string) {
    if (readOnly) return;
    const trimmed = nextTitle.trim();
    if (!trimmed) return;
    setNotice(null);
    setMass((current) => ({
      ...current,
      sections: current.sections.map((section) => {
        if (section.id !== id) return section;
        if (section.kind === "image") {
          return { ...section, title: trimmed };
        }
        const syncedSlides = section.slides?.map((slide) =>
          slide.heading === section.title ? { ...slide, heading: undefined } : slide,
        );
        return {
          ...section,
          title: trimmed,
          ...(syncedSlides ? { slides: syncedSlides } : {}),
        };
      }),
    }));
  }

  function removeSection(id: string) {
    if (readOnly || mass.sections.length <= 1) return;
    setNotice(null);
    setMass((current) => {
      const nextSections = current.sections.filter((section) => section.id !== id);
      if (selectedId === id && nextSections[0]) {
        setSelectedId(nextSections[0].id);
      }
      return { ...current, sections: nextSections };
    });
  }

  function duplicateSection(id: string) {
    if (readOnly) return;
    const sourceIndex = mass.sections.findIndex((section) => section.id === id);
    if (sourceIndex === -1) return;
    const source = mass.sections[sourceIndex];
    const newId = `${source.kind}-${generateUuid()}`;
    const cloned = cloneSectionWithNewId(source, newId, { keepSavedSectionId: true });

    setMass((current) => {
      const nextSections = [...current.sections];
      nextSections.splice(sourceIndex + 1, 0, cloned);
      return { ...current, sections: nextSections };
    });
    setSelectedId(newId);
  }

  function openSaveSectionPrompt(section: MassSection) {
    if (readOnly || savingSectionId) return;
    if (!currentUser) {
      showError("Vui lòng đăng nhập để lưu mục này thành mẫu dùng lại.");
      return;
    }
    setSectionToPromptSave(section);
  }

  async function handleConfirmSaveSectionRow(
    section: MassSection,
    savedName: string,
    mode: "update" | "new",
  ) {
    if (readOnly || savingSectionId) return;
    if (!currentUser) {
      showError("Vui lòng đăng nhập để lưu mục này thành mẫu dùng lại.");
      return;
    }

    setSavingSectionId(section.id);
    let uploadedObjectPaths: string[] = [];
    let replacedBlobUrls: string[] = [];
    try {
      const existingSaved =
        mode === "update" && section.savedSectionId
          ? savedSections.find((item) => item.id === section.savedSectionId)
          : undefined;
      const targetSavedId = existingSaved?.id ?? generateUuid();

      const uploaded = await uploadPendingImagesForSections([section], {
        slideId: targetSavedId,
        scope: "section",
      });
      uploadedObjectPaths = uploaded.uploadedObjectPaths;
      replacedBlobUrls = uploaded.replacedBlobUrls;
      const sectionWithImages = uploaded.sections[0] ?? section;

      // Giữ nguyên `section.title` (tiêu đề cụm slide) hoàn toàn độc lập với `savedName` (tên cụm slide đã lưu)
      const cleanSection = normalizeSectionForStorage(sectionWithImages);

      const result = existingSaved
        ? await updateSavedSection({ id: existingSaved.id, title: savedName, section: cleanSection })
        : await saveNewSection({ id: targetSavedId, title: savedName, section: cleanSection });

      if (result.status === "success") {
        replacedBlobUrls.forEach((blobUrl) => revokePendingImageUrl(blobUrl));
        const saved = result.savedSection;
        setSavedSections((prev) => {
          const exists = prev.some((item) => item.id === saved.id);
          return exists ? prev.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...prev];
        });
        setMass((current) => ({
          ...current,
          sections: current.sections.map((item) =>
            item.id === section.id ? { ...sectionWithImages, savedSectionId: saved.id } : item,
          ),
        }));
        setSectionToPromptSave(null);
        showSuccess(
          existingSaved
            ? `Đã cập nhật mẫu "${saved.title}".`
            : `Đã lưu mẫu "${saved.title}" để dùng lại cho các Thánh lễ sau.`,
        );
      } else {
        await rollbackUploadedImages(uploadedObjectPaths);
        if (result.status === "table_missing" || result.status === "error") {
          showError(result.message);
        }
      }
    } catch (error) {
      await rollbackUploadedImages(uploadedObjectPaths);
      showError(error instanceof Error ? error.message : "Không thể lưu mẫu. Vui lòng thử lại.");
    } finally {
      setSavingSectionId(null);
    }
  }

  function insertSavedSection(saved: SavedSection, customTitle?: string) {
    if (readOnly) return;
    const newId = `${saved.kind}-${generateUuid()}`;
    const cloned = cloneSectionWithNewId(saved.sectionData, newId, { overrideSavedSectionId: saved.id });
    const cleanedTitle = customTitle?.trim();
    if (cleanedTitle) {
      cloned.title = cleanedTitle;
    }
    setMass((current) => ({ ...current, sections: [...current.sections, cloned] }));
    setSelectedId(newId);
    setActiveSlideIdxInSection(0);
    setShowSavedSectionPicker(false);
    setSavedPickerQuery("");
  }

  async function handleDeleteSavedSection(saved: SavedSection) {
    if (typeof window !== "undefined" && !window.confirm(`Xóa mẫu "${saved.title}"? Hành động này không thể hoàn tác.`)) {
      return;
    }
    const result = await deleteSavedSection(saved.id);
    if (result.status === "deleted") {
      setSavedSections((prev) => prev.filter((item) => item.id !== saved.id));
      setMass((current) => ({
        ...current,
        sections: current.sections.map((sec) =>
          sec.savedSectionId === saved.id ? { ...sec, savedSectionId: undefined } : sec,
        ),
      }));
      showSuccess(`Đã xóa mẫu "${saved.title}".`);
    } else if (result.status === "error" || result.status === "table_missing") {
      showError(result.message);
    }
  }

  function openSavedSectionInModal(saved: SavedSection) {
    setStudioModal({
      savedId: saved.id,
      savedTitle: saved.title,
      draft: cloneSectionWithNewId(saved.sectionData, saved.sectionData.id, { overrideSavedSectionId: saved.id }),
    });
  }

  async function handleSaveModalToLibrary() {
    if (!studioModal || isModalSaving) return;
    if (!currentUser) {
      showError("Vui lòng đăng nhập để lưu mẫu của bạn.");
      return;
    }

    const trimmedSavedTitle = studioModal.savedTitle.trim();
    if (!trimmedSavedTitle) {
      showError("Vui lòng đặt tên cho mẫu này.");
      return;
    }

    setIsModalSaving(true);
    let uploadedObjectPaths: string[] = [];
    let replacedBlobUrls: string[] = [];
    try {
      const uploaded = await uploadPendingImagesForSections([studioModal.draft], {
        slideId: studioModal.savedId,
        scope: "section",
      });
      uploadedObjectPaths = uploaded.uploadedObjectPaths;
      replacedBlobUrls = uploaded.replacedBlobUrls;
      const draftWithImages = uploaded.sections[0] ?? studioModal.draft;

      const cleanSection = normalizeSectionForStorage(draftWithImages);
      const result = await updateSavedSection({
        id: studioModal.savedId,
        title: trimmedSavedTitle,
        section: cleanSection,
      });

      if (result.status === "success") {
        replacedBlobUrls.forEach((blobUrl) => revokePendingImageUrl(blobUrl));
        const saved = result.savedSection;
        setSavedSections((prev) => {
          const exists = prev.some((item) => item.id === saved.id);
          return exists ? prev.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...prev];
        });

        setMass((current) => ({
          ...current,
          sections: current.sections.map((sec) =>
            sec.savedSectionId === saved.id
              ? cloneSectionWithNewId(saved.sectionData, sec.id, { overrideSavedSectionId: saved.id })
              : sec,
          ),
        }));

        showSuccess(`Đã cập nhật mẫu "${saved.title}".`);
        setStudioModal(null);
      } else {
        await rollbackUploadedImages(uploadedObjectPaths);
        if (result.status === "table_missing" || result.status === "error") {
          showError(result.message);
        }
      }
    } catch (error) {
      await rollbackUploadedImages(uploadedObjectPaths);
      showError(error instanceof Error ? error.message : "Không thể cập nhật mẫu. Vui lòng thử lại.");
    } finally {
      setIsModalSaving(false);
    }
  }

  function handleDragStart({ active }: DragStartEvent) {
    setActiveDragId(String(active.id));
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setActiveDragId(null);
    if (readOnly || !over || active.id === over.id) return;
    setNotice(null);
    setMass((current) => {
      const oldIndex = current.sections.findIndex((section) => section.id === active.id);
      const newIndex = current.sections.findIndex((section) => section.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return current;
      return { ...current, sections: arrayMove(current.sections, oldIndex, newIndex) };
    });
  }

  function openPresentationModal() {
    const compiledDeck = buildPresentationDeck(mass, songLookup);
    if (compiledDeck.slides.length === 0) {
      showError("Chưa có slide nào để trình chiếu.");
      return;
    }
    setNotice(null);
    setLaunchDeck(compiledDeck);
  }

  function handleStartPresentation(startFrom: PresentationStartFrom, displayMode: PresentationDisplayMode) {
    if (!launchDeck) return;
    const initialIndex =
      startFrom === "current"
        ? findGlobalSlideIndex(launchDeck, selectedSection?.id, activeSlideIdxInSection)
        : 0;
    const deckToPresent = launchDeck;
    setLaunchDeck(null);

    if (displayMode === "fullscreen") {
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
      setActivePresentation({
        mode: "fullscreen",
        deck: deckToPresent,
        initialIndex,
      });
      return;
    }

    const sessionId = generateUuid().slice(0, 12);
    const audienceWindow = openAudienceWindow(sessionId);
    setActivePresentation({
      mode: "presenter",
      sessionId,
      deck: deckToPresent,
      initialIndex,
      audienceWindow,
    });
  }

  async function handleSaveSlide() {
    if (isSavingSlide) return;
    if (!currentUser) {
      showError("Vui lòng đăng nhập để lưu bài trình chiếu.");
      return;
    }
    if (!mass.title.trim()) {
      showError("Vui lòng nhập tên bài trình chiếu trước khi lưu.");
      return;
    }

    setIsSavingSlide(true);
    setNotice(null);

    const targetSlideId = persistedSlideId ?? generateUuid();
    const isExisting = Boolean(persistedSlideId);
    let uploadedObjectPaths: string[] = [];
    let replacedBlobUrls: string[] = [];

    try {
      setSavingSlideStage("uploading");
      const uploaded = await uploadPendingImagesForSections(mass.sections, {
        slideId: targetSlideId,
        scope: "slide",
      });
      uploadedObjectPaths = uploaded.uploadedObjectPaths;
      replacedBlobUrls = uploaded.replacedBlobUrls;

      setSavingSlideStage("saving");
      const massToSave: Mass = {
        ...mass,
        id: targetSlideId,
        sections: uploaded.sections,
      };
      const result = await saveMassSlide({
        id: targetSlideId,
        isExisting,
        mass: massToSave,
      });

      if (result.status === "success") {
        replacedBlobUrls.forEach((blobUrl) => revokePendingImageUrl(blobUrl));
        skipNextHistoryRef.current = true;
        historyRef.current.last = result.slide;
        setMass(result.slide);
        historyRef.current.past = [];
        historyRef.current.future = [];
        setHistoryAvailability({ canUndo: false, canRedo: false });
        setHasUnsavedChanges(false);
        setPersistedSlideId(result.slide.id);
        if (typeof window !== "undefined") {
          window.history.replaceState(null, "", `/editor?id=${encodeURIComponent(result.slide.id)}`);
        }

        showSuccess(`${isExisting ? "Đã lưu thay đổi cho" : "Đã lưu"} bài trình chiếu "${result.slide.title}".`);
      } else {
        await rollbackUploadedImages(uploadedObjectPaths);
        if (result.status === "table_missing" || result.status === "error") {
          showError(result.message);
        }
      }
    } catch (error) {
      await rollbackUploadedImages(uploadedObjectPaths);
      showError(error instanceof Error ? error.message : "Không thể lưu bài trình chiếu. Vui lòng thử lại.");
    } finally {
      setIsSavingSlide(false);
      setSavingSlideStage(null);
    }
  }

  async function handleExportPptx() {
    if (isExporting) return;
    setIsExporting(true);
    setNotice(null);

    try {
      const exportableMass = await inlinePendingImagesForExport(mass);
      const payload = buildExportPptxPayload(exportableMass, songLookup);
      const response = await fetch("/api/export-pptx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errData = (await response.json().catch(() => null)) as { error?: string } | null;
        showError(errData?.error ?? "Không thể xuất tệp PowerPoint. Vui lòng thử lại.");
        return;
      }

      const disposition = response.headers.get("Content-Disposition") ?? "";
      const fileName = extractFilenameFromDisposition(disposition, "thanh-le.pptx");

      const blob = await response.blob();
      triggerBlobDownload(blob, fileName);

      showSuccess(`Đã xuất tệp PowerPoint "${fileName}" (${totalSlides} slide · tỉ lệ ${mass.aspectRatio}).`);
    } catch {
      showError("Không thể tải tệp PowerPoint. Vui lòng thử lại.");
    } finally {
      setIsExporting(false);
    }
  }

  const meta = selectedSection ? SECTION_META[selectedSection.kind] : null;
  const SelectedIcon = meta?.icon;

  const studioHeaderSlot = useMemo(() => {
    if (!selectedSection || !meta || !SelectedIcon) return null;
    return (
      <div className="flex min-w-0 flex-nowrap items-center gap-1.5 sm:gap-2">
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap sm:px-2.5",
            meta.color,
          )}
        >
          <SelectedIcon className="size-3 shrink-0 sm:size-3.5" />
          <span className="hidden sm:inline">{meta.label}</span>
        </span>
        <h2
          className="min-w-0 flex-1 truncate text-xs font-bold text-slate-900 sm:text-sm"
          title={selectedSection.title || "Chưa đặt tiêu đề"}
        >
          {selectedSection.title || "Chưa đặt tiêu đề"}
        </h2>
        <span className="shrink-0 rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-slate-600 sm:text-[11px]">
          {activeSlides.length} slide
        </span>
      </div>
    );
  }, [selectedSection, meta, SelectedIcon, activeSlides.length]);

  const studioImageInspectorSlot = useMemo(() => {
    if (!selectedSection || selectedSection.kind !== "image") return undefined;
    const coverSections = mass.sections.filter(
      (sec) => sec.kind === "image" && (sec.imageCategory ?? "cover") === "cover",
    );
    const otherCoverWithImage = coverSections.find(
      (sec) => sec.kind === "image" && sec.id !== selectedSection.id && Boolean(sec.imageUrl),
    );
    const existingCoverImage =
      otherCoverWithImage && otherCoverWithImage.kind === "image" && otherCoverWithImage.imageUrl
        ? { imageUrl: otherCoverWithImage.imageUrl, imageFit: otherCoverWithImage.imageFit ?? "cover" }
        : undefined;

    return (
      <ImageSectionPicker
        key={selectedSection.id}
        imageCategory={selectedSection.imageCategory ?? "cover"}
        imageUrl={selectedSection.imageUrl}
        imageFit={selectedSection.imageFit ?? "cover"}
        coverSectionCount={coverSections.length}
        existingCoverImage={existingCoverImage}
        readOnly={readOnly}
        onChangeCategory={(imageCategory) =>
          updateSection(selectedSection.id, (sec) => {
            if (sec.kind !== "image") return sec;
            const shouldUpdateTitle = !sec.title.trim() || DEFAULT_IMAGE_TITLES.has(sec.title.trim());
            return {
              ...sec,
              imageCategory,
              title:
                imageCategory === "cover"
                  ? "ẢNH BÌA LỄ"
                  : shouldUpdateTitle
                    ? IMAGE_CATEGORY_LABELS[imageCategory]
                    : sec.title,
            };
          })
        }
        onChangeImage={(imageUrl) =>
          updateSection(selectedSection.id, (sec) => (sec.kind === "image" ? { ...sec, imageUrl } : sec))
        }
        onChangeFit={(imageFit) =>
          updateSection(selectedSection.id, (sec) => (sec.kind === "image" ? { ...sec, imageFit } : sec))
        }
        onApplyToAllCovers={() => {
          if (readOnly || !selectedSection.imageUrl) return;
          const targetUrl = selectedSection.imageUrl;
          const targetFit = selectedSection.imageFit ?? "cover";
          setMass((current) => ({
            ...current,
            sections: current.sections.map((sec) =>
              sec.kind === "image" && (sec.imageCategory ?? "cover") === "cover"
                ? { ...sec, imageUrl: targetUrl, imageFit: targetFit }
                : sec,
            ),
          }));
          setNotice({
            type: "success",
            message: `Đã áp dụng ảnh bìa lễ cho cả ${coverSections.length} mục Ảnh bìa lễ.`,
          });
        }}
      />
    );
  }, [selectedSection, mass.sections, readOnly, updateSection]);

  return (
    <main
      className={cn(
        "flex w-full flex-col overflow-x-clip bg-background text-foreground",
        focusMode ? "h-[100dvh] overflow-hidden" : "min-h-screen",
      )}
    >
      <MassEditorHeader
        focusMode={focusMode}
        mass={mass}
        readOnly={readOnly}
        userMenu={userMenu}
        persistedSlideId={persistedSlideId}
        isSavingSlide={isSavingSlide}
        savingSlideStage={savingSlideStage}
        hasUnsavedChanges={hasUnsavedChanges}
        canUndo={historyAvailability.canUndo}
        canRedo={historyAvailability.canRedo}
        totalSlides={totalSlides}
        totalDeckItems={totalDeckItems}
        imageInsertCount={imageInsertCount}
        pendingImageCount={pendingImageCount}
        activePaddingLabel={activePaddingLabel}
        isExporting={isExporting}
        sectionsCount={mass.sections.length}
        onOpenMobileSections={() => setMobileSectionsOpen(true)}
        onUpdateField={updateMassField}
        onUndo={undoMassChange}
        onRedo={redoMassChange}
        onOpenPresentation={openPresentationModal}
        onSaveSlide={() => void handleSaveSlide()}
        onExportPptx={() => void handleExportPptx()}
      />

      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={cn(
            "animate-in fade-in slide-in-from-bottom-2 duration-150 fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 flex max-w-sm items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold shadow-lg sm:right-4 sm:inset-x-auto",
            notice.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-900",
          )}
        >
          {notice.type === "error" ? (
            <AlertCircle className="size-4 shrink-0 text-rose-600" />
          ) : (
            <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
          )}
          <span className="leading-4">{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Đóng thông báo"
            className={cn(
              "ml-1 shrink-0 rounded-md p-0.5 transition hover:bg-black/5",
              notice.type === "error" ? "text-rose-700" : "text-emerald-700",
            )}
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Bố cục Fixed Workspace 100dvh: Trái = Trình tự (Drawer trên mobile) | Giữa = Canvas + Filmstrip | Phải = Inspector */}
      <div
        className={cn(
          "flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden lg:grid",
          focusMode
            ? "focus-workspace lg:grid-cols-[224px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)]"
            : "lg:h-[calc(100vh-110px)] lg:grid-cols-[220px_minmax(0,1fr)]",
        )}
      >
        <div className="hidden min-h-0 lg:flex lg:h-full lg:flex-col">
          <MassSequenceSidebar
            focusMode={focusMode}
            sections={mass.sections}
            selectedSection={selectedSection}
            sectionSlidesMap={sectionSlidesMap}
            totalSlides={totalSlides}
            totalDeckItems={totalDeckItems}
            imageInsertCount={imageInsertCount}
            readOnly={readOnly}
            sensors={sensors}
            activeDragId={activeDragId}
            savedSections={savedSections}
            filteredSavedSections={filteredSavedSections}
            savedSectionQuery={savedSectionQuery}
            savingSectionId={savingSectionId}
            onSavedSectionQueryChange={setSavedSectionQuery}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveDragId(null)}
            onSelectSection={(id) => {
              setSelectedId(id);
              setActiveSlideIdxInSection(0);
            }}
            onRenameSection={renameSection}
            onDuplicateSection={duplicateSection}
            onSaveSectionPrompt={openSaveSectionPrompt}
            onRemoveSection={removeSection}
            onOpenAddSequenceModal={() => setShowAddSequenceModal(true)}
            onAddSection={addSection}
            onOpenSongLibraryModal={() => setShowSongLibraryModal(true)}
            onOpenSavedSectionPicker={() => {
              setSavedPickerQuery("");
              setShowSavedSectionPicker(true);
            }}
            onInsertSavedSection={(saved) => insertSavedSection(saved)}
            onEditSavedSection={openSavedSectionInModal}
            onDeleteSavedSection={(saved) => void handleDeleteSavedSection(saved)}
          />
        </div>

        {/* Mobile / Tablet Slide-over Drawer cho Danh sách mục (< lg) */}
        {mobileSectionsOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Danh sách mục bài trình chiếu"
            className="animate-modal-backdrop fixed inset-0 z-50 flex bg-slate-950/45 backdrop-blur-2xs lg:hidden"
            onClick={(event) => {
              if (event.target === event.currentTarget) setMobileSectionsOpen(false);
            }}
          >
            <div className="flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
                <span className="text-xs font-extrabold text-slate-900">Danh sách mục ({mass.sections.length})</span>
                <button
                  type="button"
                  onClick={() => setMobileSectionsOpen(false)}
                  aria-label="Đóng danh sách mục"
                  className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <MassSequenceSidebar
                  focusMode={focusMode}
                  sections={mass.sections}
                  selectedSection={selectedSection}
                  sectionSlidesMap={sectionSlidesMap}
                  totalSlides={totalSlides}
                  totalDeckItems={totalDeckItems}
                  imageInsertCount={imageInsertCount}
                  readOnly={readOnly}
                  sensors={sensors}
                  activeDragId={activeDragId}
                  savedSections={savedSections}
                  filteredSavedSections={filteredSavedSections}
                  savedSectionQuery={savedSectionQuery}
                  savingSectionId={savingSectionId}
                  onSavedSectionQueryChange={setSavedSectionQuery}
                  onDragStart={handleDragStart}
                  onDragEnd={handleDragEnd}
                  onDragCancel={() => setActiveDragId(null)}
                  onSelectSection={(id) => {
                    setSelectedId(id);
                    setActiveSlideIdxInSection(0);
                    setMobileSectionsOpen(false);
                  }}
                  onRenameSection={renameSection}
                  onDuplicateSection={duplicateSection}
                  onSaveSectionPrompt={openSaveSectionPrompt}
                  onRemoveSection={removeSection}
                  onOpenAddSequenceModal={() => {
                    setMobileSectionsOpen(false);
                    setShowAddSequenceModal(true);
                  }}
                  onAddSection={addSection}
                  onOpenSongLibraryModal={() => {
                    setMobileSectionsOpen(false);
                    setShowSongLibraryModal(true);
                  }}
                  onOpenSavedSectionPicker={() => {
                    setMobileSectionsOpen(false);
                    setSavedPickerQuery("");
                    setShowSavedSectionPicker(true);
                  }}
                  onInsertSavedSection={(saved) => {
                    insertSavedSection(saved);
                    setMobileSectionsOpen(false);
                  }}
                  onEditSavedSection={(saved) => {
                    setMobileSectionsOpen(false);
                    openSavedSectionInModal(saved);
                  }}
                  onDeleteSavedSection={(saved) => void handleDeleteSavedSection(saved)}
                />
              </div>
            </div>
          </div>
        )}

        {selectedSection && meta && SelectedIcon ? (
          <SectionStudioEditor
            key={selectedSection.id}
            workspaceMode
            focusMode={focusMode}
            section={selectedSection}
            aspectRatio={mass.aspectRatio}
            slidePadding={mass.slidePadding}
            themeId={mass.themeId}
            customTheme={customTheme}
            songs={availableSongs}
            usingDemoSongs={usingDemoSongs}
            currentUserId={currentUser?.id}
            readOnly={readOnly}
            onChange={handleSelectedSectionChange}
            onActiveSlideIndexChange={setActiveSlideIdxInSection}
            initialActiveSlideIndex={activeSlideIdxInSection}
            onApplyThemeToAllSections={applyThemeToAllNonImageSections}
            onApplyStyleToAllSlides={applyStyleToAllNonImageSections}
            onApplyTransitionToAllSections={applyTransitionToAllSections}
            onApplyDesignAndTransitionToAll={applyDesignAndTransitionToAllSections}
            headerSlot={studioHeaderSlot}
            imageInspectorSlot={studioImageInspectorSlot}
          />
        ) : (
          <div className="flex items-center justify-center p-10 text-sm text-slate-400">
            Chọn hoặc thêm một mục để bắt đầu soạn nội dung.
          </div>
        )}
      </div>

      {showAddSequenceModal && (
        <AddSequenceModal
          savedSections={savedSections}
          aspectRatio={mass.aspectRatio}
          slidePadding={mass.slidePadding}
          songs={availableSongs}
          onAddText={(title) => addSection("text", mass.sections.length, title)}
          onAddImage={(title) => addSection("image", mass.sections.length, title)}
          onAddSaved={(saved, title) => insertSavedSection(saved, title)}
          onClose={() => setShowAddSequenceModal(false)}
        />
      )}

      {showSavedSectionPicker && (
        <SavedSectionPickerModal
          savedSections={savedSections}
          filteredSavedSections={filteredSavedPickerSections}
          query={savedPickerQuery}
          onQueryChange={setSavedPickerQuery}
          onSelect={(saved) => insertSavedSection(saved)}
          onClose={() => setShowSavedSectionPicker(false)}
        />
      )}

      {showSongLibraryModal && (
        <SongLibraryModal
          songs={availableSongs}
          usingDemoSongs={usingDemoSongs}
          currentUserId={currentUser?.id}
          readOnly={readOnly}
          onSelectSong={addSong}
          onClose={() => setShowSongLibraryModal(false)}
        />
      )}

      {studioModal && (
        <SavedSectionStudioModal
          savedId={studioModal.savedId}
          savedTitle={studioModal.savedTitle}
          draft={studioModal.draft}
          aspectRatio={mass.aspectRatio}
          slidePadding={mass.slidePadding}
          themeId={mass.themeId}
          customTheme={customTheme}
          songs={availableSongs}
          usingDemoSongs={usingDemoSongs}
          currentUserId={currentUser?.id}
          isSaving={isModalSaving}
          onSavedTitleChange={(nextSavedTitle) =>
            setStudioModal((prev) => (prev ? { ...prev, savedTitle: nextSavedTitle } : null))
          }
          onDraftChange={(nextDraft) => setStudioModal((prev) => (prev ? { ...prev, draft: nextDraft } : null))}
          onSave={() => void handleSaveModalToLibrary()}
          onClose={() => setStudioModal(null)}
        />
      )}

      {sectionToPromptSave && (
        <SaveSectionModal
          section={sectionToPromptSave}
          initialName={
            (sectionToPromptSave.savedSectionId
              ? savedSections.find((item) => item.id === sectionToPromptSave.savedSectionId)?.title
              : undefined) ?? sectionToPromptSave.title
          }
          slideHeading={sectionToPromptSave.kind === "image" ? undefined : sectionToPromptSave.title}
          isExistingSaved={Boolean(
            sectionToPromptSave.savedSectionId &&
              savedSections.some((item) => item.id === sectionToPromptSave.savedSectionId),
          )}
          isSaving={savingSectionId === sectionToPromptSave.id}
          onConfirm={(savedName, mode) => void handleConfirmSaveSectionRow(sectionToPromptSave, savedName, mode)}
          onClose={() => {
            if (!savingSectionId) setSectionToPromptSave(null);
          }}
        />
      )}

      {launchDeck && (
        <PresentationLaunchModal
          deck={launchDeck}
          currentSlideIndex={findGlobalSlideIndex(launchDeck, selectedSection?.id, activeSlideIdxInSection)}
          onStart={handleStartPresentation}
          onClose={() => setLaunchDeck(null)}
        />
      )}

      {activePresentation?.mode === "fullscreen" && (
        <FullscreenPlayer
          deck={activePresentation.deck}
          initialIndex={activePresentation.initialIndex}
          onExit={() => setActivePresentation(null)}
        />
      )}

      {activePresentation?.mode === "presenter" && (
        <PresenterConsole
          sessionId={activePresentation.sessionId}
          deck={activePresentation.deck}
          initialIndex={activePresentation.initialIndex}
          initialAudienceWindow={activePresentation.audienceWindow}
          onExit={() => setActivePresentation(null)}
        />
      )}
    </main>
  );
}
