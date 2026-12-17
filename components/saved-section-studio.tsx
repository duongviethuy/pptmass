"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Layers,
  Loader2,
  Lock,
  Monitor,
  Music2,
  Plus,
  Presentation,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";

import { deleteSavedSection, saveNewSection, updateSavedSection } from "@/app/sections/actions";
import { ImageSectionUploader } from "@/components/editor/image-section-uploader";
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
  SectionKind,
  SlideAspectRatio,
  SlidePadding,
  Song,
} from "@/lib/pptmass-types";
import {
  DEFAULT_SLIDE_PADDING,
  findSlidePaddingPreset,
  normalizeAspectRatio,
  normalizeSlidePadding,
} from "@/lib/slide-utils";
import { cn, generateUuid } from "@/lib/utils";

export type SavedSectionWithLabel = SavedSection & {
  updatedAtLabel: string;
};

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

function createBlankImageSection(): MassSection {
  return {
    id: `draft-image-${generateUuid()}`,
    kind: "image",
    title: "Ảnh bìa lễ",
    imageCategory: "cover",
    imageFit: "cover",
  };
}

function createSongDraftSection(song: Song): MassSection {
  return {
    id: `draft-song-${generateUuid()}`,
    kind: "song",
    title: song.title,
    songId: song.id,
    partOrder: [],
    slides: [],
    style: { fontSize: "xlarge", showTitleOnEverySlide: false },
  };
}

const DRAFT_KIND_SWITCH_ORDER: SectionKind[] = ["text", "image", "song"];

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

  function selectSaved(item: SavedSectionWithLabel) {
    setActiveSavedId(item.id);
    setSavedTitle(item.title);
    setDraftSection(item.sectionData);
    setFeedback(null);
    setIsEditorOpen(true);
  }

  function startDraftOfKind(kind: "text" | "image") {
    setActiveSavedId(null);
    setSavedTitle("");
    setDraftSection(kind === "image" ? createBlankImageSection() : createBlankTextSection());
    setShowNewKindModal(false);
    setFeedback(null);
    setIsEditorOpen(true);
  }

  function startDraftFromSong(song: Song) {
    setActiveSavedId(null);
    setSavedTitle("");
    setDraftSection(createSongDraftSection(song));
    setShowSongLibraryModal(false);
    setShowNewKindModal(false);
    setFeedback(null);
    setIsEditorOpen(true);
  }

  function handleQuickKindSelect(kind: SectionKind) {
    if (kind === "song") {
      setShowSongLibraryModal(true);
      return;
    }
    if (kind !== "text" && kind !== "image") return;
    if (!activeSavedId && draftSection.kind === kind) return;
    startDraftOfKind(kind);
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
            Xem các slide đã lưu, chọn một slide để chỉnh sửa hoặc tạo slide mới.
          </p>
        </div>

        <Link
          href="/editor"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-violet-700 sm:text-sm"
        >
          <Presentation className="size-4" /> Soạn mới slide
        </Link>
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
                  ? "Chưa có slide nào được lưu. Chọn loại slide, soạn nội dung rồi lưu để dùng lại."
                  : "Không tìm thấy slide phù hợp."}
              </div>
            ) : (
              filteredSections.map((item) => {
                const selected = item.id === activeSavedId;
                const itemMeta = SECTION_META[item.kind];
                const ItemIcon = itemMeta.icon;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "group flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors",
                      selected
                        ? "border-violet-300 bg-violet-50 shadow-2xs"
                        : "border-slate-200/70 bg-white hover:border-slate-300 hover:bg-slate-50",
                    )}
                  >
                    <button type="button" onClick={() => selectSaved(item)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                      <span
                        title={itemMeta.label}
                        className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", itemMeta.color)}
                      >
                        <ItemIcon className="size-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-slate-800">{item.title}</span>
                        {item.sectionData.title &&
                          item.sectionData.title.trim().toLowerCase() !== item.title.trim().toLowerCase() && (
                            <span className="block truncate text-[10px] text-slate-500">
                              Tiêu đề: {item.sectionData.title}
                            </span>
                          )}
                        <span className="block text-[10px] text-slate-400">
                          {itemMeta.label} · {item.updatedAtLabel}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDelete(item.id)}
                      title="Xóa slide đã lưu"
                      aria-label={`Xóa ${item.title}`}
                      className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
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
              className="animate-modal-panel flex max-h-[96vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl"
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

              <section className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto p-3 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs">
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
                  <span className="text-xs font-semibold text-slate-500">Loại mẫu mới:</span>
                  <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-0.5">
                    {DRAFT_KIND_SWITCH_ORDER.map((kind) => {
                      const meta = SECTION_META[kind];
                      const Icon = meta.icon;
                      const active = draftSection.kind === kind;
                      return (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => handleQuickKindSelect(kind)}
                          title={
                            kind === "song"
                              ? "Chọn bài hát từ thư viện để tạo mẫu"
                              : kind === "prayer"
                                ? "Chọn kinh từ thư viện để tạo mẫu"
                                : `Tạo mẫu ${meta.label}`
                          }
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition",
                            active
                              ? "bg-white text-violet-700 shadow-2xs"
                              : "text-slate-600 hover:bg-white/60 hover:text-slate-900",
                          )}
                        >
                          <Icon className="size-3" /> {meta.label}
                        </button>
                      );
                    })}
                  </div>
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
                "flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs font-semibold",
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

          <SectionStudioEditor
            key={activeSavedId ?? draftSection.id}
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
        </section>
            </div>
          </div>
        )}
      </div>

      {/* Modal chọn loại mẫu mới */}
      {showNewKindModal && (
        <div
          className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Chọn loại mẫu muốn tạo"
          onClick={() => setShowNewKindModal(false)}
        >
          <div
            className="animate-modal-panel transform-gpu w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Chọn loại mẫu mới</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Chọn loại mục bạn muốn soạn sẵn để dùng lại cho các bài trình chiếu
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewKindModal(false)}
                aria-label="Đóng hộp thoại chọn loại mẫu"
                className="rounded-xl p-1.5 text-slate-400 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 p-5 sm:grid-cols-3">
              {(["text", "image"] as const).map((kind) => {
                const Icon = SECTION_META[kind].icon;
                const isText = kind === "text";
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => startDraftOfKind(kind)}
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
                      <p className={cn("text-xs font-extrabold", isText ? "text-sky-900" : "text-amber-900")}>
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
                  setShowNewKindModal(false);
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
                    Chọn bài hát từ thư viện rồi soạn sẵn cách trình bày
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
