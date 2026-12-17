"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Layers,
  Loader2,
  Lock,
  Monitor,
  Music2,
  Plus,
  Pencil,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";

import { deleteSavedSection, duplicateSavedSection, saveNewSection, updateSavedSection } from "@/app/sections/actions";
import { ImageSectionUploader } from "@/components/editor/image-section-uploader";
import { PresentationSlideStage } from "@/components/presentation/presentation-slide-stage";
import { SaveSectionModal } from "@/components/editor/save-section-modal";
import { DEFAULT_IMAGE_TITLES, IMAGE_CATEGORY_LABELS, SECTION_META } from "@/components/editor/section-meta";
import { SongLibraryModal } from "@/components/editor/song-library-modal";
import SectionStudioEditor from "@/components/section-studio-editor";
import { demoPrayers, songLibrary as demoSongs } from "@/lib/demo-data";
import { normalizeSectionForStorage } from "@/lib/payload-normalizer";
import {
  revokePendingImageUrl,
  rollbackUploadedImages,
  uploadPendingImagesForSections,
} from "@/lib/pending-images";
import type {
  MassSection,
  MassThemeId,
  Prayer,
  SavedSection,
  SlideAspectRatio,
  SlidePadding,
  Song,
} from "@/lib/pptmass-types";
import {
  buildSectionSlides,
  createUnifiedSectionFromSong,
  DEFAULT_SLIDE_PADDING,
  findSlidePaddingPreset,
  normalizeAspectRatio,
  normalizeSlidePadding,
  resolveEffectiveSectionTheme,
} from "@/lib/slide-utils";
import type { PresentationSlide } from "@/lib/presentation";
import { cn, generateUuid } from "@/lib/utils";

export type SavedSectionWithLabel = SavedSection & {
  updatedAtLabel: string;
};

function createSavedSectionPreview(
  item: SavedSectionWithLabel,
  song: Song | undefined,
  aspectRatio: SlideAspectRatio,
  slidePadding: SlidePadding,
): PresentationSlide | undefined {
  const sectionSlides = buildSectionSlides(item.sectionData, song, aspectRatio, slidePadding);
  const preview = sectionSlides[0];
  if (!preview) return undefined;

  const { themeId, customTheme } = resolveEffectiveSectionTheme(item.sectionData, "pure-white");
  return {
    globalIndex: 0,
    id: `${item.id}::${preview.id}`,
    sectionId: item.id,
    sectionTitle: item.sectionData.title || item.title,
    sectionKind: item.kind,
    slideIndexInSection: 0,
    sectionSlideCount: sectionSlides.length,
    themeId,
    customTheme,
    preview,
  };
}

function createBlankTextSection(): MassSection {
  const id = `draft-text-${generateUuid()}`;
  return {
    id,
    kind: "text",
    title: "TIÊU ĐỀ SLIDE",
    content: "Bấm vào đây để nhập nội dung slide...",
    showTitle: true,
    showContent: true,
    titleFontFamily: "Arial",
    titleFontSize: "large",
    slides: [
      {
        id: `${id}-s-1`,
        showHeading: true,
        body: "Bấm vào đây để nhập nội dung slide...",
        showBody: true,
      },
    ],
    style: { fontSize: "xlarge", fontFamily: "Arial", showTitleOnEverySlide: false },
  };
}

export default function SavedSectionStudio({
  initialSections,
  songs,
  prayers = [],
  currentUserId,
  isLoggedIn,
  tableMissing,
  defaultAspectRatio = "16:9",
  defaultSlidePadding,
}: {
  initialSections: SavedSectionWithLabel[];
  songs: Song[];
  prayers?: Prayer[];
  currentUserId?: string;
  isLoggedIn: boolean;
  tableMissing: boolean;
  defaultAspectRatio?: SlideAspectRatio;
  defaultSlidePadding?: SlidePadding;
}) {
  const usingDemoSongs = songs.length === 0;
  const availableSongs = songs.length > 0 ? songs : demoSongs;
  const availablePrayers = prayers.length > 0 ? prayers : demoPrayers;

  const [savedList, setSavedList] = useState<SavedSectionWithLabel[]>(initialSections);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [savedTitle, setSavedTitle] = useState("");
  const [draftSection, setDraftSection] = useState<MassSection>(createBlankTextSection);
  const [searchQuery, setSearchQuery] = useState("");
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const aspectRatio: SlideAspectRatio = normalizeAspectRatio(defaultAspectRatio);
  const currentSlidePadding: SlidePadding = normalizeSlidePadding(defaultSlidePadding ?? DEFAULT_SLIDE_PADDING);
  const [themeId, setThemeId] = useState<MassThemeId>("pure-white");
  const [showSavePromptModal, setShowSavePromptModal] = useState(false);
  const [showNewKindModal, setShowNewKindModal] = useState(false);
  const [showSongLibraryModal, setShowSongLibraryModal] = useState(false);

  const activePaddingLabel = findSlidePaddingPreset(currentSlidePadding)?.label ?? "Mặc định";

  const [feedback, setFeedback] = useState<{ type: "success" | "error" | "warn"; message: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!showNewKindModal && !isEditorOpen && !showSongLibraryModal && !showSavePromptModal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (showSavePromptModal) {
        setShowSavePromptModal(false);
      } else if (showSongLibraryModal) {
        setShowSongLibraryModal(false);
      } else if (showNewKindModal) {
        setShowNewKindModal(false);
      } else if (isEditorOpen && !isPending) {
        setIsEditorOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isEditorOpen, isPending, showNewKindModal, showSavePromptModal, showSongLibraryModal]);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("vi-VN");
    if (!q) return savedList;
    return savedList.filter(
      (item) =>
        item.title.toLocaleLowerCase("vi-VN").includes(q) ||
        (item.sectionData.title ?? "").toLocaleLowerCase("vi-VN").includes(q) ||
        SECTION_META[item.kind].label.toLocaleLowerCase("vi-VN").includes(q),
    );
  }, [savedList, searchQuery]);

  const previewSongLookup = useMemo(() => new Map(availableSongs.map((song) => [song.id, song])), [availableSongs]);

  function selectSaved(item: SavedSectionWithLabel) {
    setActiveSavedId(item.id);
    setSavedTitle(item.title);
    setDraftSection(item.sectionData);
    setFeedback(null);
    setIsEditorOpen(true);
  }

  function startBlankDraft() {
    setActiveSavedId(null);
    setSavedTitle("");
    setDraftSection(createBlankTextSection());
    setShowNewKindModal(false);
    setFeedback(null);
    setIsEditorOpen(true);
  }

  function startDraftFromSong(song: Song) {
    setActiveSavedId(null);
    setSavedTitle("");
    setDraftSection(createUnifiedSectionFromSong(song, `draft-song-${generateUuid()}`, aspectRatio));
    setShowSongLibraryModal(false);
    setShowNewKindModal(false);
    setFeedback(null);
    setIsEditorOpen(true);
  }

  function openSavePrompt() {
    if (!isLoggedIn) {
      setFeedback({ type: "error", message: "Vui lòng đăng nhập để lưu mẫu của bạn." });
      return;
    }
    setShowSavePromptModal(true);
  }

  function performSave(targetSavedName: string, mode: "update" | "new") {
    if (!isLoggedIn) {
      setFeedback({ type: "error", message: "Vui lòng đăng nhập để lưu mẫu của bạn." });
      return;
    }

    const trimmedName = targetSavedName.trim();
    if (!trimmedName) {
      setFeedback({ type: "error", message: "Vui lòng đặt tên cho mẫu này." });
      return;
    }

    setFeedback(null);
    startTransition(async () => {
      const isUpdatingExisting = mode === "update" && Boolean(activeSavedId);
      const targetId = isUpdatingExisting && activeSavedId ? activeSavedId : generateUuid();
      let uploadedPaths: string[] = [];
      let replacedBlobs: string[] = [];
      let sectionWithUploadedImages = draftSection;

      try {
        const uploaded = await uploadPendingImagesForSections([draftSection], {
          slideId: targetId,
          scope: "section",
        });
        sectionWithUploadedImages = uploaded.sections[0] ?? draftSection;
        uploadedPaths = uploaded.uploadedObjectPaths;
        replacedBlobs = uploaded.replacedBlobUrls;
      } catch (err) {
        setFeedback({
          type: "error",
          message: err instanceof Error ? err.message : "Không thể tải ảnh lên. Vui lòng thử lại.",
        });
        return;
      }

      // Giữ nguyên tiêu đề cụm slide (`section.title`) hoàn toàn độc lập với tên lưu (`trimmedName`)
      const normalizedSection = normalizeSectionForStorage(sectionWithUploadedImages);
      const result =
        isUpdatingExisting && activeSavedId
          ? await updateSavedSection({ id: activeSavedId, title: trimmedName, section: normalizedSection })
          : await saveNewSection({ id: targetId, title: trimmedName, section: normalizedSection });

      if (result.status === "success") {
        replacedBlobs.forEach((blobUrl) => revokePendingImageUrl(blobUrl));
        const mapped: SavedSectionWithLabel = {
          ...result.savedSection,
          updatedAtLabel: result.updatedAtLabel,
        };
        setSavedList((prev) => {
          const exists = prev.some((item) => item.id === mapped.id);
          return exists ? prev.map((item) => (item.id === mapped.id ? mapped : item)) : [mapped, ...prev];
        });
        setActiveSavedId(mapped.id);
        setSavedTitle(mapped.title);
        setDraftSection(mapped.sectionData);
        setShowSavePromptModal(false);
        setFeedback({
          type: "success",
          message: isUpdatingExisting
            ? `Đã cập nhật mẫu "${mapped.title}".`
            : `Đã lưu mẫu "${mapped.title}" để dùng lại cho các Thánh lễ sau.`,
        });
      } else {
        await rollbackUploadedImages(uploadedPaths);
        if (result.status === "table_missing") {
          setFeedback({ type: "warn", message: result.message });
        } else if (result.status === "error") {
          setFeedback({ type: "error", message: result.message });
        }
      }
    });
  }

  function handleDelete(id: string) {
    const target = savedList.find((item) => item.id === id);
    if (typeof window !== "undefined" && !window.confirm(`Xóa mẫu "${target?.title ?? ""}"? Hành động này không thể hoàn tác.`)) {
      return;
    }
    setFeedback(null);
    startTransition(async () => {
      const result = await deleteSavedSection(id);
      if (result.status === "deleted") {
        const remaining = savedList.filter((item) => item.id !== id);
        setSavedList(remaining);
        if (activeSavedId === id) {
          setActiveSavedId(null);
          setSavedTitle("");
          setIsEditorOpen(false);
        }
        setFeedback({ type: "success", message: "Đã xóa mẫu khỏi danh sách." });
      } else if (result.status === "error" || result.status === "table_missing") {
        setFeedback({ type: "error", message: result.message });
      }
    });
  }

  /** Tạo tên bản sao chưa dùng trong danh sách hiện tại rồi cập nhật thẻ sau khi server lưu thành công. */
  function handleDuplicate(item: SavedSectionWithLabel) {
    const existingTitles = new Set(savedList.map((saved) => saved.title.trim().toLocaleLowerCase("vi")));
    let copyNumber = 1;
    let title = "";
    do {
      const suffix = copyNumber === 1 ? " (bản sao)" : ` (bản sao ${copyNumber})`;
      title = `${item.title.slice(0, 160 - suffix.length).trimEnd()}${suffix}`;
      copyNumber += 1;
    } while (existingTitles.has(title.toLocaleLowerCase("vi")));

    setFeedback(null);
    startTransition(async () => {
      const result = await duplicateSavedSection({ id: item.id, title });
      if (result.status === "success") {
        const mapped: SavedSectionWithLabel = {
          ...result.savedSection,
          updatedAtLabel: result.updatedAtLabel,
        };
        setSavedList((prev) => [mapped, ...prev]);
        setFeedback({ type: "success", message: `Đã nhân bản slide “${mapped.title}”.` });
      } else if (result.status === "table_missing") {
        setFeedback({ type: "warn", message: result.message });
      } else if (result.status === "error") {
        setFeedback({ type: "error", message: result.message });
      }
    });
  }

  const draftMeta = SECTION_META[draftSection.kind];
  const DraftIcon = draftMeta.icon;

  const imageInspectorSlot = useMemo(() => {
    if (draftSection.kind !== "image") return undefined;
    return (
      <ImageSectionUploader
        key={draftSection.id}
        imageCategory={draftSection.imageCategory ?? "cover"}
        imageUrl={draftSection.imageUrl}
        imageFit={draftSection.imageFit ?? "cover"}
        coverSectionCount={1}
        readOnly={false}
        hideApplyToAllCovers
        saveActionHint="lưu mẫu"
        onChangeCategory={(imageCategory) =>
          setDraftSection((sec) => {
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
          setDraftSection((sec) => (sec.kind === "image" ? { ...sec, imageUrl } : sec))
        }
        onChangeFit={(imageFit) =>
          setDraftSection((sec) => (sec.kind === "image" ? { ...sec, imageFit } : sec))
        }
        onApplyToAllCovers={() => {}}
      />
    );
  }, [draftSection]);

  return (
    <div className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header tiêu đề trang đồng bộ */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-violet-700"
          >
            <ArrowLeft className="size-3.5" /> Quay lại trang chủ
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <Layers className="size-5" />
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Slide đã lưu</h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
              <Lock className="size-3" /> Riêng tư
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-500">
            Chọn một slide đã lưu để xem trước hoặc chỉnh sửa. Bài trình chiếu có thể gồm nhiều slide.
          </p>
        </div>

      </div>

      {tableMissing && (
        <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <p>Không thể tải danh sách slide đã lưu. Vui lòng thử lại sau.</p>
        </div>
      )}

      <div className="space-y-4">
        <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900">Slide đã lưu ({savedList.length})</h2>
            <button
              type="button"
              onClick={() => setShowNewKindModal(true)}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-dashed border-violet-300 bg-violet-50/50 px-4 text-xs font-bold text-violet-700 transition hover:bg-violet-50"
            >
              <Plus className="size-4" /> Tạo slide mới
            </button>
          </div>

          <div className="relative mb-4 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Tìm slide đã lưu..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-800 outline-none focus:border-violet-400 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {filteredSections.length === 0 ? (
              <div className="col-span-full rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-8 text-center text-xs text-slate-400">
                {savedList.length === 0
                  ? "Chưa có slide nào được lưu. Tạo slide, soạn nội dung rồi lưu để dùng lại."
                  : "Không tìm thấy slide phù hợp."}
              </div>
            ) : (
              filteredSections.map((item) => {
                const itemMeta = SECTION_META[item.kind];
                const ItemIcon = itemMeta.icon;
                const preview = createSavedSectionPreview(
                  item,
                  item.sectionData.kind === "song" ? previewSongLookup.get(item.sectionData.songId) : undefined,
                  aspectRatio,
                  currentSlidePadding,
                );
                return (
                  <div
                    key={item.id}
                    className="group overflow-hidden rounded-xl border border-slate-200/70 bg-white transition-colors hover:border-violet-300 hover:shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => selectSaved(item)}
                      aria-label={`Xem trước và sửa slide ${item.title}`}
                      className="block w-full text-left"
                    >
                      <div className="p-2.5">
                        <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                          {preview ? (
                            <PresentationSlideStage
                              slide={preview}
                              aspectRatio={aspectRatio}
                              slidePadding={currentSlidePadding}
                            />
                          ) : (
                            <div className="flex aspect-video items-center justify-center text-xs text-slate-400">
                              Slide trống
                            </div>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex min-w-0 items-center justify-between gap-2 border-t border-slate-100 px-2.5 py-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span title={itemMeta.label} className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", itemMeta.color)}>
                          <ItemIcon className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-slate-800" title={item.title}>{item.title}</p>
                          <p className="truncate text-[10px] text-slate-400">{itemMeta.label} · {item.updatedAtLabel}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => selectSaved(item)}
                          title={`Sửa ${item.title}`}
                          aria-label={`Sửa ${item.title}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-slate-600 transition hover:bg-violet-50 hover:text-violet-700 disabled:opacity-50"
                        >
                          <Pencil className="size-3.5" /> Sửa
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDuplicate(item)}
                          title={`Nhân bản ${item.title}`}
                          aria-label={`Nhân bản ${item.title}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-slate-600 transition hover:bg-violet-50 hover:text-violet-700 disabled:opacity-50"
                        >
                          <Copy className="size-3.5" /> Nhân bản
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleDelete(item.id)}
                          title={`Xóa ${item.title}`}
                          aria-label={`Xóa ${item.title}`}
                          className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {isEditorOpen && (
          <div
            className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-2 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={activeSavedId ? `Chỉnh sửa slide ${savedTitle}` : "Soạn slide mới"}
            onClick={() => {
              if (!isPending) setIsEditorOpen(false);
            }}
          >
            <div
              className="animate-modal-panel flex h-[92vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-extrabold text-slate-900">
                    {activeSavedId ? `Chỉnh sửa slide: ${savedTitle}` : "Soạn slide mới"}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-500">{draftMeta.label}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!isPending) setIsEditorOpen(false);
                  }}
                  disabled={isPending}
                  aria-label="Đóng trình chỉnh sửa slide"
                  className="shrink-0 rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
                >
                  <X className="size-4" />
                </button>
              </div>

              <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-4 py-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {activeSavedId ? (
                <>
                  <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold", draftMeta.color)}>
                    <DraftIcon className="size-3" /> {draftMeta.label}
                  </span>
                  <span className="truncate text-xs font-semibold text-slate-600">
                    Đang chỉnh sửa mẫu đã lưu
                  </span>
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-500">Loại slide:</span>
                  <span className="inline-flex items-center gap-1 rounded-xl border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-bold text-violet-700">
                    {(() => {
                      const UnifiedIcon = SECTION_META.text.icon;
                      return <UnifiedIcon className="size-3" />;
                    })()}
                    Slide nội dung
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSongLibraryModal(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Music2 className="size-3" /> Từ bài hát
                  </button>
                </div>
              )}

              <Link
                href="/account?tab=presentation"
                title="Tỉ lệ màn hình và lề màn hình được chỉnh trong Tài khoản → Cài đặt trình chiếu"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1 text-[11px] font-bold text-slate-600 transition hover:border-violet-300 hover:bg-violet-50/50 hover:text-violet-700"
              >
                <Monitor className="size-3.5 text-violet-600" />
                <span>{aspectRatio}</span>
                <span className="text-slate-300">·</span>
                <span>{activePaddingLabel}</span>
              </Link>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {activeSavedId && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={openSavePrompt}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  Lưu thành mẫu mới
                </button>
              )}

              <button
                type="button"
                disabled={isPending}
                onClick={() => {
                  if (activeSavedId) {
                    performSave(savedTitle, "update");
                  } else {
                    openSavePrompt();
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-violet-700 disabled:opacity-60"
              >
                {isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                {activeSavedId ? "Lưu thay đổi" : "Lưu mẫu"}
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={cn(
                "mx-4 mt-2.5 flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold",
                feedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : feedback.type === "warn"
                    ? "border-amber-200 bg-amber-50 text-amber-900"
                    : "border-rose-200 bg-rose-50 text-rose-700",
              )}
            >
              {feedback.type === "success" ? <CheckCircle2 className="size-4 shrink-0" /> : <AlertTriangle className="size-4 shrink-0" />}
              <span>{feedback.message}</span>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-hidden">
          <SectionStudioEditor
            key={activeSavedId ?? draftSection.id}
            workspaceMode
            focusMode
            section={draftSection}
            savedSectionTitle={activeSavedId ? savedTitle : undefined}
            onSavedSectionTitleChange={activeSavedId ? setSavedTitle : undefined}
            aspectRatio={aspectRatio}
            slidePadding={currentSlidePadding}
            themeId={themeId}
            songs={availableSongs}
            prayers={availablePrayers}
            usingDemoSongs={usingDemoSongs}
            currentUserId={currentUserId}
            imageInspectorSlot={imageInspectorSlot}
            onChange={setDraftSection}
            onThemeIdChange={setThemeId}
          />
          </div>
        </section>
            </div>
          </div>
        )}
      </div>

      {/* Hộp thoại tạo slide mới */}
      {showNewKindModal && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tạo slide mới"
          onClick={() => setShowNewKindModal(false)}
        >
          <div
            className="animate-modal-panel transform-gpu w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Tạo slide mới</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Chọn cách bắt đầu; mọi slide nội dung đều dùng chung một kiểu dữ liệu
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewKindModal(false)}
                aria-label="Đóng hộp thoại tạo slide mới"
                className="rounded-xl p-1.5 text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 p-5 sm:grid-cols-2">
              <button
                type="button"
                onClick={startBlankDraft}
                className="group transform-gpu flex flex-col items-start gap-2 rounded-xl border border-sky-200/80 bg-sky-50/40 p-3.5 text-left transition-[transform,background-color,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-sky-400 hover:bg-sky-50 active:translate-y-0 active:scale-[0.985]"
              >
                <span className={cn("transform-gpu flex size-9 items-center justify-center rounded-xl transition-transform duration-150 ease-out group-hover:scale-105", SECTION_META.text.color)}>
                  <SECTION_META.text.icon className="size-4" />
                </span>
                <div>
                  <p className="text-xs font-extrabold text-sky-900">Slide nội dung</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-sky-700/85">
                    Một loại slide duy nhất: soạn chữ, chèn ảnh và lưu lại để dùng lại
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowNewKindModal(false);
                  setShowSongLibraryModal(true);
                }}
                className="group transform-gpu flex flex-col items-start gap-2 rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5 text-left transition-[transform,background-color,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-rose-400 hover:bg-rose-50 active:translate-y-0 active:scale-[0.985]"
              >
                <span className="transform-gpu flex size-9 items-center justify-center rounded-xl bg-rose-100 text-rose-700 transition-transform duration-150 ease-out group-hover:scale-105">
                  <Music2 className="size-4" />
                </span>
                <div>
                  <p className="text-xs font-extrabold text-rose-800">Từ bài hát</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-rose-600/85">
                    Chọn bài hát để tạo slide nội dung có sẵn lời bài hát
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {showSongLibraryModal && (
        <SongLibraryModal
          songs={availableSongs}
          usingDemoSongs={usingDemoSongs}
          currentUserId={currentUserId}
          readOnly={false}
          onSelectSong={startDraftFromSong}
          onClose={() => setShowSongLibraryModal(false)}
        />
      )}

      {showSavePromptModal && (
        <SaveSectionModal
          section={draftSection}
          initialName={activeSavedId ? savedTitle : draftSection.title}
          slideHeading={draftSection.kind === "image" ? undefined : draftSection.title}
          isExistingSaved={false}
          isSaving={isPending}
          onConfirm={(savedName) => performSave(savedName, "new")}
          onClose={() => {
            if (!isPending) setShowSavePromptModal(false);
          }}
        />
      )}
    </div>
  );
}
