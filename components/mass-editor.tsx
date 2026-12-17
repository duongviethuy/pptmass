"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Download,
  House,
  Info,
  Layers,
  Layers3,
  LayoutList,
  Loader2,
  Monitor,
  Music2,
  Pencil,
  Play,
  Plus,
  Presentation,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { saveMassSlide } from "@/app/editor/actions";
import { deleteSavedSection, saveNewSection, updateSavedSection } from "@/app/sections/actions";
import { ImageSectionUploader } from "@/components/editor/image-section-uploader";
import { SaveSectionModal } from "@/components/editor/save-section-modal";
import { DEFAULT_IMAGE_TITLES, IMAGE_CATEGORY_LABELS, SECTION_META } from "@/components/editor/section-meta";
import { SongLibraryModal } from "@/components/editor/song-library-modal";
import { SectionRowOverlay, SortableSectionRow } from "@/components/editor/sortable-section-row";
import { FullscreenPlayer } from "@/components/presentation/fullscreen-player";
import { PresentationLaunchModal } from "@/components/presentation/presentation-launch-modal";
import { openAudienceWindow } from "@/components/presentation/presentation-utils";
import { PresenterConsole } from "@/components/presentation/presenter-console";
import SectionStudioEditor from "@/components/section-studio-editor";
import type { CurrentUser } from "@/lib/auth";
import { demoPrayers, songLibrary as demoSongs } from "@/lib/demo-data";
import { extractFilenameFromDisposition, formatIsoDateVi, triggerBlobDownload } from "@/lib/format";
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
  Prayer,
  SavedSection,
  SectionKind,
  SlideBackgroundImage,
  Song,
} from "@/lib/pptmass-types";
import {
  DEFAULT_CUSTOM_THEME,
  DEFAULT_SLIDE_PADDING,
  buildSectionSlides,
  cloneSectionWithNewId,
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
      { id: "sec-image-1", kind: "image", title: "Ảnh bìa lễ", imageCategory: "cover", imageFit: "cover" },
    ],
  };
}

export default function MassEditor({
  userMenu,
  initialMass = null,
  initialSongs = [],
  initialPrayers = [],
  initialSavedSections = [],
  currentUser,
  defaultDate = "",
}: {
  userMenu?: ReactNode;
  initialMass?: Mass | null;
  initialSongs?: Song[];
  initialPrayers?: Prayer[];
  initialSavedSections?: SavedSection[];
  currentUser?: CurrentUser | null;
  defaultDate?: string;
}) {
  const usingDemoSongs = initialSongs.length === 0;
  const availableSongs = useMemo(() => (initialSongs.length > 0 ? initialSongs : demoSongs), [initialSongs]);
  const availablePrayers = useMemo(() => (initialPrayers.length > 0 ? initialPrayers : demoPrayers), [initialPrayers]);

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
  const [showAddSectionModal, setShowAddSectionModal] = useState(false);
  const [pendingInsertIndex, setPendingInsertIndex] = useState<number | null>(null);
  const [pendingInsertLabel, setPendingInsertLabel] = useState<string>("");
  const dateInputRef = useRef<HTMLInputElement>(null);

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
    () => mass.sections.reduce((sum, section) => sum + (sectionSlidesMap.get(section.id)?.length ?? 0), 0),
    [mass.sections, sectionSlidesMap],
  );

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

  const applyStyleToAllNonImageSections = useCallback(
    (
      sourceSection: Exclude<MassSection, { kind: "image" }>,
      activeBgImage?: SlideBackgroundImage,
    ) => {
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

      setMass((current) => {
        const sharedThemeId = sourceSection.themeId ?? current.themeId;
        const sharedCustomTheme =
          sharedThemeId === "custom"
            ? sourceSection.customTheme
              ? { ...sourceSection.customTheme }
              : current.customTheme
                ? { ...current.customTheme }
                : undefined
            : undefined;
        return {
          ...current,
          themeId: sharedThemeId,
          customTheme: sharedCustomTheme ?? current.customTheme,
          sections: current.sections.map((sec) => {
            if (sec.kind === "image") return sec;
            const linked = sec.kind === "song" ? songLookup.get(sec.songId) : undefined;
            const baseSlides = getEffectiveEditableSlides(sec, linked, current.aspectRatio).map((s) => ({
              ...s,
              backgroundImage: activeBgImage ? { ...activeBgImage } : undefined,
            }));
            const nextSec: Exclude<MassSection, { kind: "image" }> =
              sec.kind === "text"
                ? {
                    ...sec,
                    themeId: sharedThemeId,
                    customTheme: sharedCustomTheme,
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
                    themeId: sharedThemeId,
                    customTheme: sharedCustomTheme,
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
        };
      });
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

  function openAddSectionModal(insertIndex: number, contextLabel?: string) {
    if (readOnly) return;
    setPendingInsertIndex(insertIndex);
    setPendingInsertLabel(
      contextLabel ?? `Thêm vào cuối trình tự Thánh lễ (vị trí số ${mass.sections.length + 1})`,
    );
    setShowAddSectionModal(true);
  }

  function addSong(song: Song) {
    if (readOnly) return;
    const id = `song-${generateUuid()}`;
    const defaultStyle = { fontSize: "xlarge" as const, showTitleOnEverySlide: false };
    // Section bài hát mới bắt đầu rỗng (0 slide); khi người dùng chèn lời mới bắt đầu xuất hiện slide
    const newSection: MassSection = {
      id,
      kind: "song",
      title: song.title,
      songId: song.id,
      partOrder: [],
      slides: [],
      style: defaultStyle,
    };
    setNotice(null);
    insertSectionAt(newSection, pendingInsertIndex);
    setPendingInsertIndex(null);
    setShowSongLibraryModal(false);
  }

  function addSection(kind: Exclude<SectionKind, "song" | "prayer">, targetIndex: number | null = pendingInsertIndex) {
    if (readOnly) return;
    const id = `${kind}-${generateUuid()}`;
    const section: MassSection =
      kind === "image"
        ? { id, kind, title: "Ảnh bìa lễ", imageCategory: "cover", imageFit: "cover" }
        : {
            id,
            kind: "text",
            title: "NỘI DUNG MỚI",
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
    setPendingInsertIndex(null);
    setShowAddSectionModal(false);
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

  function insertSavedSection(saved: SavedSection) {
    if (readOnly) return;
    const newId = `${saved.kind}-${generateUuid()}`;
    const cloned = cloneSectionWithNewId(saved.sectionData, newId, { overrideSavedSectionId: saved.id });
    setMass((current) => ({ ...current, sections: [...current.sections, cloned] }));
    setSelectedId(newId);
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
      // Gọi đồng bộ ngay trong sự kiện click để trình duyệt cấp quyền Fullscreen mượt mà
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
      setActivePresentation({
        mode: "fullscreen",
        deck: deckToPresent,
        initialIndex,
      });
      return;
    }

    // Chế độ Người trình bày (2 màn hình): mở đồng bộ cửa sổ trình chiếu mới ngay trong sự kiện click để không bị chặn popup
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
        setMass(result.slide);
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
      // Nếu còn ảnh cục bộ (chưa bấm Lưu slide), tự chuyển sang Data URL trong bộ nhớ để xuất .pptx ngay mà không đẩy rác lên Bunny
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold", meta.color)}>
            <SelectedIcon className="size-3.5" /> {meta.label}
          </span>
          <h2 className="text-base font-bold text-slate-900">{selectedSection.title || "Chưa đặt tiêu đề"}</h2>
        </div>
        <span className="rounded-full bg-slate-200/70 px-2.5 py-1 text-xs font-bold text-slate-600">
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
      <ImageSectionUploader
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
              title: shouldUpdateTitle ? IMAGE_CATEGORY_LABELS[imageCategory] : sec.title,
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
    <main className="min-h-screen bg-background text-foreground">
      {/* Thanh Header */}
      <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-card/90 px-3 py-2 backdrop-blur-xl sm:gap-3 sm:px-6 sm:py-0">
        <div className="flex min-w-0 items-center gap-3 lg:gap-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5" title="Về trang chủ">
            <span className="grid size-9 place-items-center rounded-lg bg-violet-700 text-white shadow-md shadow-violet-200/70">
              <Presentation className="size-[18px]" />
            </span>
            <span className="hidden text-lg font-extrabold tracking-[-0.04em] text-violet-950 sm:inline">pptmass</span>
          </Link>

          <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 lg:flex">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-violet-50/80 hover:text-violet-800"
            >
              <House className="size-3.5" /> Tổng quan
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-violet-100/90 px-2.5 py-1.5 text-xs font-bold text-violet-800">
              <Presentation className="size-3.5" /> Soạn bài
            </span>
            <Link
              href="/slides"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-violet-50/80 hover:text-violet-800"
            >
              Bài trình chiếu
            </Link>
            <Link
              href="/sections"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-violet-50/80 hover:text-violet-800"
            >
              <Layers3 className="size-3.5" /> Slide đã lưu
            </Link>
            <Link
              href="/songs"
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-violet-50/80 hover:text-violet-800"
            >
              <Music2 className="size-3.5" /> Thư viện bài hát
            </Link>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={totalSlides === 0}
            onClick={openPresentationModal}
            className="ui-touch ui-interactive inline-flex h-11 items-center gap-1.5 rounded-xl bg-violet-600 px-3 text-xs font-bold text-white shadow-sm shadow-violet-200 hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:px-3.5 sm:text-[13px]"
            title="Trình chiếu toàn màn hình hoặc chiếu ra máy chiếu (2 màn hình)"
          >
            <Play className="size-3.5 fill-current" /> Trình chiếu
          </button>
          <button
            type="button"
            disabled={isSavingSlide}
            onClick={() => void handleSaveSlide()}
            title={
              pendingImageCount > 0
                ? `Lưu bài và ${pendingImageCount} ảnh mới`
                : "Lưu bài trình chiếu"
            }
            className="ui-touch ui-interactive inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:border-violet-300 hover:bg-violet-50/40 disabled:cursor-not-allowed disabled:opacity-60 sm:h-9 sm:text-[13px]"
          >
            {isSavingSlide ? (
              <Loader2 className="size-4 animate-spin text-violet-600" />
            ) : (
              <Save className="size-4 text-violet-600" />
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
            onClick={handleExportPptx}
            title="Xuất tệp PowerPoint (.pptx)"
            aria-label="Xuất tệp PowerPoint"
            className="ui-touch ui-interactive inline-flex h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:h-9 sm:text-[13px] lg:px-3.5"
          >
            {isExporting ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            <span className="hidden lg:inline">{isExporting ? "Đang xuất..." : "Xuất PowerPoint"}</span>
          </button>
          {userMenu}
        </div>
      </header>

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

      {/* Thanh thông tin bài trình chiếu */}
      <section className="border-b border-slate-200 bg-white px-3 py-3 sm:px-6 sm:py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex min-w-0 flex-1 basis-full items-center gap-2 sm:min-w-[200px] sm:basis-auto">
            <span className="hidden shrink-0 text-[11px] font-bold text-slate-400 sm:inline">
              Tên bài trình chiếu:
            </span>
            <input
              value={mass.title}
              disabled={readOnly}
              onChange={(event) => updateMassField("title", event.target.value)}
              placeholder="Ví dụ: Chúa Nhật XIX Thường Niên - Năm A"
              className="w-full rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-1 text-xs font-bold text-slate-900 outline-none transition focus:border-violet-400 focus:bg-white disabled:cursor-not-allowed disabled:opacity-70"
            />
          </div>

          <div
            onClick={() => {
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
            }}
            className={cn(
              "relative flex w-32 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-1 text-[11px] font-semibold text-slate-800 transition focus-within:border-violet-400 focus-within:bg-white",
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
              onChange={(event) => updateMassField("celebrationDate", event.target.value)}
              aria-label="Ngày cử hành"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            />
          </div>

          <Link
            href="/account?tab=presentation"
            title="Tỉ lệ màn hình và lề màn hình được chỉnh trong Tài khoản → Cài đặt trình chiếu"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-[11px] font-bold text-slate-600 transition hover:border-violet-300 hover:bg-violet-50/50 hover:text-violet-700"
          >
            <Monitor className="size-3.5 text-violet-600" />
            <span>{mass.aspectRatio}</span>
            <span className="text-slate-300">·</span>
            <span>{activePaddingLabel}</span>
          </Link>

          <div className="ml-auto hidden items-center gap-2 text-[11px] text-slate-500 xl:flex">
            <span>
              <strong className="font-semibold text-slate-700">{mass.sections.length} mục</strong> ·{" "}
              <strong className="font-semibold text-slate-700">{totalSlides} slide</strong>
            </span>
          </div>
        </div>
      </section>

      {/* Bố cục 3 cột: Trái = Trình tự | Giữa = 1 Slide duy nhất + Hình thu nhỏ | Phải = Chỉnh sửa nội dung */}
      <div className="grid min-h-[calc(100vh-109px)] grid-cols-1 lg:grid-cols-[265px_minmax(0,1fr)] xl:grid-cols-[285px_minmax(0,1fr)]">
        <aside className="flex flex-col border-b border-slate-200 bg-white p-4 sm:p-5 lg:sticky lg:top-16 lg:h-[calc(100vh-64px)] lg:border-r lg:border-b-0">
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
                {totalSlides} slide
              </span>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-0.5 py-0.5">
              <DndContext
                id="mass-sections-dnd"
                sensors={sensors}
                collisionDetection={closestCenter}
                measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                onDragCancel={() => setActiveDragId(null)}
              >
                <SortableContext items={mass.sections.map((section) => section.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-1.5">
                    {mass.sections.map((section, index) => {
                      const isSaved = Boolean(
                        section.savedSectionId && savedSections.some((item) => item.id === section.savedSectionId),
                      );
                      const isLastSection = index === mass.sections.length - 1;
                      return (
                        <SortableSectionRow
                          key={section.id}
                          section={section}
                          slideCount={sectionSlidesMap.get(section.id)?.length ?? 0}
                          selected={section.id === selectedSection?.id}
                          readOnly={readOnly}
                          canDelete={!readOnly && mass.sections.length > 1}
                          isSaved={isSaved}
                          isSaving={savingSectionId === section.id}
                          anyDragging={Boolean(activeDragId)}
                          onSelect={() => {
                            setSelectedId(section.id);
                            setActiveSlideIdxInSection(0);
                          }}
                          onInsertAfter={
                            isLastSection
                              ? undefined
                              : () =>
                                  openAddSectionModal(
                                    index + 1,
                                    `Chèn ngay bên dưới "${section.title || "Mục"}" (vị trí số ${index + 2})`,
                                  )
                          }
                          onDuplicate={() => duplicateSection(section.id)}
                          onSave={() => openSaveSectionPrompt(section)}
                          onDelete={() => removeSection(section.id)}
                        />
                      );
                    })}
                  </div>
                </SortableContext>

                <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
                  {activeDragId
                    ? (() => {
                        const dragged = mass.sections.find((sec) => sec.id === activeDragId);
                        if (!dragged) return null;
                        return (
                          <SectionRowOverlay
                            section={dragged}
                            slideCount={sectionSlidesMap.get(dragged.id)?.length ?? 0}
                          />
                        );
                      })()
                    : null}
                </DragOverlay>
              </DndContext>
            </div>

            {!readOnly && (
              <div className="mt-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openAddSectionModal(mass.sections.length)}
                  title="Thêm mục mới vào cuối trình tự"
                  aria-label="Thêm mục mới vào cuối trình tự"
                  className="group flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 py-2 text-xs font-bold text-slate-600 transition hover:border-violet-400 hover:bg-violet-50/70 hover:text-violet-700 lg:py-2"
                >
                  <span className="flex size-6 items-center justify-center rounded-full bg-slate-200/80 text-slate-600 transition group-hover:bg-violet-600 group-hover:text-white">
                    <Plus className="size-3.5 stroke-[2.5]" />
                  </span>
                  Thêm mục mới
                </button>
              </div>
            )}
          </div>

          {/* Thư viện slide đã lưu cá nhân (tự co giãn theo chiều cao màn hình + có ô tìm kiếm) */}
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
                  onChange={(event) => setSavedSectionQuery(event.target.value)}
                  placeholder="Tìm slide đã lưu..."
                  aria-label="Tìm slide đã lưu"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/80 py-1.5 pr-7 pl-8 text-[11px] text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white"
                />
                {savedSectionQuery && (
                  <button
                    type="button"
                    onClick={() => setSavedSectionQuery("")}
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
                          onClick={() => insertSavedSection(saved)}
                          title="Chèn vào Trình tự Thánh lễ"
                          aria-label={`Thêm ${saved.title} vào Thánh lễ`}
                          className="rounded-md p-1 text-violet-600 transition hover:bg-violet-50"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openSavedSectionInModal(saved)}
                        title="Chỉnh sửa mẫu này"
                        aria-label={`Sửa ${saved.title}`}
                        className="rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-violet-700"
                      >
                        <Pencil className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSavedSection(saved)}
                        title="Xóa khỏi Mẫu đã lưu"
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
        </aside>

        {selectedSection && meta && SelectedIcon ? (
          <SectionStudioEditor
            key={selectedSection.id}
            workspaceMode
            section={selectedSection}
            aspectRatio={mass.aspectRatio}
            slidePadding={mass.slidePadding}
            themeId={mass.themeId}
            customTheme={customTheme}
            songs={availableSongs}
            prayers={availablePrayers}
            usingDemoSongs={usingDemoSongs}
            currentUserId={currentUser?.id}
            readOnly={readOnly}
            onChange={handleSelectedSectionChange}
            onActiveSlideIndexChange={setActiveSlideIdxInSection}
            onApplyThemeToAllSections={applyThemeToAllNonImageSections}
            onApplyStyleToAllSlides={applyStyleToAllNonImageSections}
            headerSlot={studioHeaderSlot}
            imageInspectorSlot={studioImageInspectorSlot}
          />
        ) : (
          <div className="flex items-center justify-center p-10 text-sm text-slate-400">
            Chọn hoặc thêm một mục để bắt đầu soạn nội dung.
          </div>
        )}
      </div>

      {/* Modal chọn loại Mục muốn thêm vào trình tự */}
      {showAddSectionModal && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Chọn loại mục muốn thêm"
          onClick={() => {
            setShowAddSectionModal(false);
            setPendingInsertIndex(null);
          }}
        >
          <div
            className="animate-modal-panel transform-gpu w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Thêm mục mới</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {pendingInsertLabel || `Thêm vào cuối trình tự Thánh lễ (vị trí số ${mass.sections.length + 1})`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddSectionModal(false);
                  setPendingInsertIndex(null);
                }}
                aria-label="Đóng hộp thoại thêm mục"
                className="rounded-xl p-1.5 text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {(["text", "image"] as const).map((kind) => {
                  const Icon = SECTION_META[kind].icon;
                  const isText = kind === "text";
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => addSection(kind, pendingInsertIndex)}
                      className={cn(
                        "group transform-gpu flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-[transform,background-color,border-color] duration-150 ease-out hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985]",
                        isText
                          ? "border-sky-200/80 bg-sky-50/40 hover:border-sky-400 hover:bg-sky-50"
                          : "border-amber-200/80 bg-amber-50/40 hover:border-amber-400 hover:bg-amber-50",
                      )}
                    >
                      <span
                        className={cn(
                          "transform-gpu flex size-9 items-center justify-center rounded-xl transition-transform duration-150 ease-out group-hover:scale-105",
                          SECTION_META[kind].color,
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <div>
                        <p
                          className={cn(
                            "text-xs font-extrabold",
                            isText ? "text-sky-900" : "text-amber-900",
                          )}
                        >
                          {SECTION_META[kind].label}
                        </p>
                        <p
                          className={cn(
                            "mt-0.5 text-[11px] leading-4",
                            isText ? "text-sky-700/85" : "text-amber-700/85",
                          )}
                        >
                          {isText
                            ? "Soạn kinh đọc, lời nguyện, lời dẫn hoặc chèn từ kho có sẵn"
                            : "Ảnh bìa lễ, ảnh bài đọc hoặc thông báo"}
                        </p>
                      </div>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setShowAddSectionModal(false);
                    setShowSongLibraryModal(true);
                  }}
                  className="group transform-gpu flex flex-col items-start gap-2 rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5 text-left transition-[transform,background-color,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-rose-400 hover:bg-rose-50 active:translate-y-0 active:scale-[0.985]"
                >
                  <span className="transform-gpu flex size-9 items-center justify-center rounded-xl bg-rose-100 text-rose-700 transition-transform duration-150 ease-out group-hover:scale-105">
                    <Music2 className="size-4" />
                  </span>
                  <div>
                    <p className="text-xs font-extrabold text-rose-800">Bài hát</p>
                    <p className="mt-0.5 text-[11px] leading-4 text-rose-600/85">
                      Chọn bài hát từ thư viện thánh ca
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-violet-200/80 bg-violet-50/60 px-3.5 py-2.5 text-[11px] leading-4.5 text-slate-600">
                <Info className="mt-0.5 size-4 shrink-0 text-violet-600" />
                <p>
                  <strong className="font-bold text-slate-800">Gợi ý:</strong>{" "}
                  Mọi chỉnh sửa trên <strong className="font-semibold text-slate-700">Bài hát</strong> hay nội dung chèn
                  từ thư viện chỉ áp dụng cho bài trình chiếu này, không làm thay đổi bản gốc trong thư viện. Sau khi soạn
                  ưng ý, bạn có thể bấm biểu tượng{" "}
                  <strong className="font-bold text-violet-700">Lưu mẫu</strong> (hình dấu trang) trên từng mục để dùng
                  lại cho các lần sau.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Thư viện bài hát */}
      {showSongLibraryModal && (
        <SongLibraryModal
          songs={availableSongs}
          usingDemoSongs={usingDemoSongs}
          currentUserId={currentUser?.id}
          readOnly={readOnly}
          onSelectSong={addSong}
          onClose={() => {
            setShowSongLibraryModal(false);
            setPendingInsertIndex(null);
          }}
        />
      )}

      {/* Modal chỉnh sửa Mẫu đã lưu trực tiếp */}
      {studioModal && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Chỉnh sửa mẫu đã lưu"
        >
          <div className="animate-modal-panel flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-border bg-background shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold", SECTION_META[studioModal.draft.kind].color)}>
                  {SECTION_META[studioModal.draft.kind].label}
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Chỉnh sửa mẫu đã lưu</h2>
                  <p className="text-[11px] text-slate-500">
                    Bấm thẳng vào Tiêu đề hoặc Nội dung trên slide để gõ, chỉnh phông chữ, cỡ chữ, màu sắc và căn lề.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStudioModal(null)}
                aria-label="Đóng cửa sổ chỉnh sửa"
                className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <SectionStudioEditor
                key={studioModal.savedId}
                section={studioModal.draft}
                savedSectionTitle={studioModal.savedTitle}
                onSavedSectionTitleChange={(nextSavedTitle) =>
                  setStudioModal((prev) => (prev ? { ...prev, savedTitle: nextSavedTitle } : null))
                }
                aspectRatio={mass.aspectRatio}
                slidePadding={mass.slidePadding}
                themeId={mass.themeId}
                customTheme={customTheme}
                songs={availableSongs}
                prayers={availablePrayers}
                usingDemoSongs={usingDemoSongs}
                currentUserId={currentUser?.id}
                onChange={(nextDraft) => setStudioModal((prev) => (prev ? { ...prev, draft: nextDraft } : null))}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-white px-5 py-3">
              <button
                type="button"
                onClick={() => setStudioModal(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                Hủy
              </button>

              <button
                type="button"
                disabled={isModalSaving}
                onClick={() => void handleSaveModalToLibrary()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-60"
              >
                {isModalSaving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                Cập nhật mẫu
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal hỏi đặt tên khi bấm Lưu cụm slide */}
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

      {/* Modal cài đặt trước khi trình chiếu (Điểm bắt đầu + Toàn màn hình / 2 màn hình) */}
      {launchDeck && (
        <PresentationLaunchModal
          deck={launchDeck}
          currentSlideIndex={findGlobalSlideIndex(launchDeck, selectedSection?.id, activeSlideIdxInSection)}
          onStart={handleStartPresentation}
          onClose={() => setLaunchDeck(null)}
        />
      )}

      {/* Chế độ trình chiếu Toàn màn hình hiện tại */}
      {activePresentation?.mode === "fullscreen" && (
        <FullscreenPlayer
          deck={activePresentation.deck}
          initialIndex={activePresentation.initialIndex}
          onExit={() => setActivePresentation(null)}
        />
      )}

      {/* Chế độ Người trình bày 2 màn hình (Bàn điều khiển + Cửa sổ trình chiếu riêng) */}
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
