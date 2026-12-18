"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Image as ImageIcon,
  Layers,
  Plus,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import { SECTION_META } from "@/components/editor/section-meta";
import type { SavedSection } from "@/lib/pptmass-types";
import { PRESET_THEMES, getCustomThemeBackgroundStyle } from "@/lib/slide-utils";
import { cn } from "@/lib/utils";

type SequenceKindOption = "text" | "image" | "saved";

const DEFAULT_TITLES: Record<"text" | "image", string> = {
  text: "Nội dung mới",
  image: "Ảnh bìa lễ",
};

type AddSequenceModalProps = {
  savedSections: SavedSection[];
  onAddText: (title: string) => void;
  onAddImage: (title: string) => void;
  onAddSaved: (saved: SavedSection, title: string) => void;
  onClose: () => void;
};

/**
 * Modal "Thêm vào trình tự":
 * - Cho chọn 1 trong 3 loại: Bộ slide mới, Slide ảnh, Bộ slide đã lưu (Slide nhỏ đã lưu).
 * - Có khung xem trước (review) trực quan từng slide của bộ slide đã lưu đang chọn.
 * - Bắt buộc nhập tên trình tự (điền sẵn tên mặc định theo loại hoặc mẫu đã chọn).
 */
export function AddSequenceModal({
  savedSections,
  onAddText,
  onAddImage,
  onAddSaved,
  onClose,
}: AddSequenceModalProps) {
  const [kind, setKind] = useState<SequenceKindOption>("text");
  const [title, setTitle] = useState<string>(DEFAULT_TITLES.text);
  const [hasCustomTitle, setHasCustomTitle] = useState(false);
  const [selectedSavedId, setSelectedSavedId] = useState<string>(() => savedSections[0]?.id ?? "");
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);
  const [savedQuery, setSavedQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const filteredSavedSections = useMemo(() => {
    const needle = savedQuery.trim().toLocaleLowerCase("vi-VN");
    if (!needle) return savedSections;
    return savedSections.filter((item) =>
      [item.title, item.sectionData.title ?? ""].join(" ").toLocaleLowerCase("vi-VN").includes(needle),
    );
  }, [savedSections, savedQuery]);

  const selectedSaved = useMemo(
    () => savedSections.find((item) => item.id === selectedSavedId) ?? filteredSavedSections[0] ?? null,
    [savedSections, selectedSavedId, filteredSavedSections],
  );

  const previewSlides = useMemo(() => {
    if (!selectedSaved) return [];
    const data = selectedSaved.sectionData;
    if (data.kind === "image") return [];
    if (Array.isArray(data.slides) && data.slides.length > 0) {
      return data.slides;
    }
    const fallbackBody = "content" in data && typeof data.content === "string" ? data.content : "";
    return [
      {
        id: "preview-fallback",
        heading: data.title || selectedSaved.title,
        showHeading: true,
        body: fallbackBody,
        showBody: Boolean(fallbackBody),
      },
    ];
  }, [selectedSaved]);

  const safePreviewIdx = previewSlides.length > 0 ? Math.min(previewSlideIdx, previewSlides.length - 1) : 0;
  const activePreviewSlide = previewSlides[safePreviewIdx];

  const previewTheme = useMemo(() => {
    const data = selectedSaved?.sectionData;
    const defaultPreset = PRESET_THEMES["pure-white"];
    if (!data || data.kind === "image") {
      return {
        canvasClass: defaultPreset.canvasClass,
        titleClass: defaultPreset.titleClass,
        bodyClass: defaultPreset.bodyClass,
        backgroundStyle: undefined as React.CSSProperties | undefined,
        titleColor: undefined as string | undefined,
        bodyColor: undefined as string | undefined,
      };
    }
    if (data.themeId === "custom" && data.customTheme) {
      const isLightText = data.customTheme.textColor === "light";
      return {
        canvasClass: "border border-slate-200",
        titleClass: isLightText ? "text-amber-300" : "text-red-600",
        bodyClass: isLightText ? "text-white" : "text-slate-950",
        backgroundStyle: getCustomThemeBackgroundStyle(data.customTheme),
        titleColor: undefined as string | undefined,
        bodyColor: undefined as string | undefined,
      };
    }
    const preset =
      (data.themeId && data.themeId !== "custom" ? PRESET_THEMES[data.themeId] : undefined) ??
      defaultPreset;
    return {
      canvasClass: preset.canvasClass,
      titleClass: preset.titleClass,
      bodyClass: preset.bodyClass,
      backgroundStyle: undefined as React.CSSProperties | undefined,
      titleColor: undefined as string | undefined,
      bodyColor: undefined as string | undefined,
    };
  }, [selectedSaved]);

  function handleSelectKind(nextKind: SequenceKindOption) {
    setKind(nextKind);
    setError(null);
    setPreviewSlideIdx(0);
    if (!hasCustomTitle) {
      if (nextKind === "text") {
        setTitle(DEFAULT_TITLES.text);
      } else if (nextKind === "image") {
        setTitle(DEFAULT_TITLES.image);
      } else {
        const firstSaved = savedSections.find((s) => s.id === selectedSavedId) ?? savedSections[0];
        setTitle(firstSaved?.title?.trim() || "Slide nhỏ đã lưu");
      }
    }
  }

  function handleSelectSaved(saved: SavedSection) {
    setSelectedSavedId(saved.id);
    setPreviewSlideIdx(0);
    setError(null);
    if (!hasCustomTitle) {
      setTitle(saved.title.trim() || saved.sectionData.title?.trim() || "Slide nhỏ đã lưu");
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setError("Vui lòng nhập tên trình tự trước khi thêm.");
      return;
    }

    if (kind === "text") {
      onAddText(cleanedTitle);
      onClose();
      return;
    }

    if (kind === "image") {
      onAddImage(cleanedTitle);
      onClose();
      return;
    }

    if (!selectedSaved) {
      setError("Vui lòng chọn một slide nhỏ đã lưu.");
      return;
    }
    onAddSaved(selectedSaved, cleanedTitle);
    onClose();
  }

  const canSubmit = title.trim().length > 0 && (kind !== "saved" || Boolean(selectedSaved));

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-sequence-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className={cn(
          "animate-modal-panel flex max-h-[min(88vh,700px)] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl transition-[max-width] duration-150",
          kind === "saved" ? "max-w-3xl" : "max-w-lg",
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 id="add-sequence-modal-title" className="text-base font-extrabold text-slate-900">
              Thêm vào trình tự
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Chọn loại trình tự và đặt tên hiển thị cho mục mới.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {/* Chọn loại trình tự */}
          <div>
            <p className="mb-2 text-xs font-bold text-slate-700">Loại trình tự</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  {
                    id: "text",
                    label: "Bộ slide mới",
                    desc: "Soạn chữ, kinh, bài hát",
                    icon: FileText,
                    activeCls: "border-violet-500 bg-violet-50/80 text-violet-800 ring-1 ring-violet-500/20",
                    iconCls: "bg-violet-100 text-violet-700",
                  },
                  {
                    id: "image",
                    label: "Slide ảnh",
                    desc: "Ảnh bìa lễ, ảnh toàn màn",
                    icon: ImageIcon,
                    activeCls: "border-amber-500 bg-amber-50/80 text-amber-900 ring-1 ring-amber-500/20",
                    iconCls: "bg-amber-100 text-amber-700",
                  },
                  {
                    id: "saved",
                    label: "Bộ slide đã lưu",
                    desc: "Từ slide nhỏ đã lưu",
                    icon: Layers,
                    activeCls: "border-violet-500 bg-violet-50/80 text-violet-800 ring-1 ring-violet-500/20",
                    iconCls: "bg-violet-100 text-violet-700",
                  },
                ] as const
              ).map((option) => {
                const Icon = option.icon;
                const active = kind === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleSelectKind(option.id)}
                    className={cn(
                      "flex flex-col items-start rounded-xl border p-3 text-left transition",
                      active
                        ? option.activeCls
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/80",
                    )}
                  >
                    <span className={cn("flex size-8 items-center justify-center rounded-lg", option.iconCls)}>
                      <Icon className="size-4" />
                    </span>
                    <span className="mt-2 text-xs font-bold leading-tight">{option.label}</span>
                    <span className="mt-0.5 text-[10px] leading-3.5 text-slate-500">{option.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tên trình tự (bắt buộc, có mặc định) */}
          <div>
            <label htmlFor="new-sequence-title" className="block text-xs font-bold text-slate-700">
              Tên trình tự <span className="text-rose-500">*</span>
            </label>
            <input
              id="new-sequence-title"
              autoFocus
              required
              maxLength={120}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                setHasCustomTitle(true);
                if (error) setError(null);
              }}
              placeholder="Ví dụ: Ca nhập lễ, Kinh Vinh Danh, Ảnh bìa lễ..."
              className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            />
          </div>

          {/* Danh sách Bộ slide đã lưu + Xem trước (Review) */}
          {kind === "saved" && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-700">
                  Chọn slide nhỏ đã lưu ({savedSections.length})
                </p>
                <Link
                  href="/sections"
                  onClick={onClose}
                  className="text-[11px] font-semibold text-violet-700 hover:underline"
                >
                  Quản lý slide nhỏ đã lưu →
                </Link>
              </div>

              {savedSections.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center">
                  <p className="text-xs font-semibold text-slate-700">Bạn chưa lưu slide nhỏ nào</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Bấm biểu tượng lưu mẫu trên một trình tự hoặc tạo mới trong mục Slide nhỏ đã lưu.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                  {/* Danh sách chọn */}
                  <div className="flex flex-col gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        value={savedQuery}
                        onChange={(event) => setSavedQuery(event.target.value)}
                        placeholder="Tìm slide nhỏ đã lưu..."
                        className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-8 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-violet-400 focus:bg-white"
                      />
                    </div>
                    <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                      {filteredSavedSections.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
                          Không tìm thấy slide nhỏ phù hợp.
                        </p>
                      ) : (
                        filteredSavedSections.map((saved) => {
                          const SavedIcon = SECTION_META[saved.kind].icon;
                          const isSelected = selectedSaved?.id === saved.id;
                          const slideCount =
                            saved.sectionData.kind === "image"
                              ? 1
                              : Math.max(1, saved.sectionData.slides?.length ?? 1);
                          return (
                            <button
                              key={saved.id}
                              type="button"
                              onClick={() => handleSelectSaved(saved)}
                              className={cn(
                                "flex w-full items-center gap-2.5 rounded-xl border p-2.5 text-left transition",
                                isSelected
                                  ? "border-violet-500 bg-violet-50/70 ring-1 ring-violet-500/20"
                                  : "border-slate-200 bg-white hover:border-violet-300 hover:bg-slate-50/70",
                              )}
                            >
                              <span
                                className={cn(
                                  "flex size-8 shrink-0 items-center justify-center rounded-lg",
                                  SECTION_META[saved.kind].color,
                                )}
                              >
                                <SavedIcon className="size-4" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-bold text-slate-900">{saved.title}</p>
                                <p className="truncate text-[10px] text-slate-500">
                                  {SECTION_META[saved.kind].label} · {slideCount} slide
                                </p>
                              </div>
                              {isSelected && (
                                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white">
                                  <Check className="size-3" />
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Khung xem trước (Review) */}
                  <div className="flex flex-col rounded-xl border border-slate-200/90 bg-slate-50/80 p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                        <Eye className="size-3.5 text-violet-600" />
                        Xem trước
                      </span>
                      {selectedSaved && selectedSaved.sectionData.kind !== "image" && previewSlides.length > 1 && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={safePreviewIdx <= 0}
                            onClick={() => setPreviewSlideIdx((i) => Math.max(0, i - 1))}
                            aria-label="Slide trước"
                            className="inline-flex size-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
                          >
                            <ChevronLeft className="size-3.5" />
                          </button>
                          <span className="min-w-[44px] text-center text-[10px] font-bold tabular-nums text-slate-600">
                            {safePreviewIdx + 1} / {previewSlides.length}
                          </span>
                          <button
                            type="button"
                            disabled={safePreviewIdx >= previewSlides.length - 1}
                            onClick={() => setPreviewSlideIdx((i) => Math.min(previewSlides.length - 1, i + 1))}
                            aria-label="Slide tiếp theo"
                            className="inline-flex size-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
                          >
                            <ChevronRight className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {selectedSaved ? (
                      <>
                        <div
                          style={
                            selectedSaved.sectionData.kind === "image"
                              ? undefined
                              : previewTheme.backgroundStyle
                          }
                          className={cn(
                            "relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-lg p-4 text-center shadow-2xs",
                            selectedSaved.sectionData.kind === "image"
                              ? "border border-slate-200/90 bg-white"
                              : previewTheme.canvasClass,
                          )}
                        >
                          {selectedSaved.sectionData.kind === "image" ? (
                            selectedSaved.sectionData.imageUrl ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={selectedSaved.sectionData.imageUrl}
                                alt={selectedSaved.title}
                                className="absolute inset-0 size-full object-cover"
                              />
                            ) : (
                              <div className="flex flex-col items-center gap-1.5 text-slate-400">
                                <ImageIcon className="size-7" />
                                <span className="text-[11px] font-medium">Chưa có ảnh</span>
                              </div>
                            )
                          ) : (
                            <div className="flex max-h-full w-full flex-col items-center justify-center gap-1.5 overflow-hidden">
                              {activePreviewSlide?.showHeading !== false &&
                                (activePreviewSlide?.heading || selectedSaved.sectionData.title) && (
                                  <p
                                    style={previewTheme.titleColor ? { color: previewTheme.titleColor } : undefined}
                                    className={cn(
                                      "line-clamp-2 text-xs font-extrabold tracking-tight",
                                      previewTheme.titleClass,
                                    )}
                                  >
                                    {activePreviewSlide?.heading || selectedSaved.sectionData.title}
                                  </p>
                                )}
                              {activePreviewSlide?.showBody !== false && activePreviewSlide?.body && (
                                <p
                                  style={previewTheme.bodyColor ? { color: previewTheme.bodyColor } : undefined}
                                  className={cn(
                                    "line-clamp-5 whitespace-pre-line text-[11px] leading-relaxed font-medium",
                                    previewTheme.bodyClass,
                                  )}
                                >
                                  {activePreviewSlide.body}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                        <p className="mt-2 truncate text-[11px] font-semibold text-slate-700">
                          {selectedSaved.title}
                        </p>
                      </>
                    ) : (
                      <div className="flex aspect-video w-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-white text-xs text-slate-400">
                        Chọn một mục để xem trước
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-violet-800 disabled:opacity-50"
          >
            <Plus className="size-3.5" /> Thêm vào trình tự
          </button>
        </div>
      </form>
    </div>
  );
}
