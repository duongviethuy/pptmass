"use client";

import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Images,
  Music2,
  Plus,
  Type,
  Upload,
  X,
} from "lucide-react";
import type { ClipboardEvent, KeyboardEvent, ReactNode, RefObject } from "react";

import { setEditableCaret } from "@/components/editor/editable-dom";
import { SlideScaledFrame } from "@/components/editor/slide-canvas";
import { SlideImageCanvasLayer } from "@/components/editor/slide-image-canvas-layer";
import type {
  EditableSlideItem,
  MassSection,
  SlideAspectRatio,
  SlideBackgroundImage,
  SlideFontFamily,
  SlideImageItem,
  SlidePadding,
  SlideTextAlign,
} from "@/lib/pptmass-types";
import {
  SLIDE_DPI,
  getSlideFontOption,
  type getSlideDimensions,
  type getSlideLayoutBoxes,
  type resolveSlideTheme,
} from "@/lib/slide-utils";
import { cn } from "@/lib/utils";

type StudioCanvasViewportProps = {
  section: MassSection;
  workspaceMode: boolean;
  readOnly: boolean;
  aspectRatio: SlideAspectRatio;
  dims: ReturnType<typeof getSlideDimensions>;
  resolvedTheme: ReturnType<typeof resolveSlideTheme>;
  effectiveSlidePadding: SlidePadding;
  boxes: ReturnType<typeof getSlideLayoutBoxes>;
  canvasStageRef: RefObject<HTMLDivElement | null>;
  headingInputRef: RefObject<HTMLInputElement | null>;
  subheadingInputRef: RefObject<HTMLInputElement | null>;
  bodyMirrorRef: RefObject<HTMLDivElement | null>;
  bodyEditableRef: RefObject<HTMLDivElement | null>;
  imageFileInputRef: RefObject<HTMLInputElement | null>;
  isComposingRef: RefObject<boolean>;
  canvasMaxWidth: number;
  canvasZoom: number;
  isDraggingImageOnCanvas: boolean;
  onDraggingImageChange: (dragging: boolean) => void;
  editableSlidesCount: number;
  safeSlideIdx: number;
  activeEditableSlide?: EditableSlideItem;
  activeBgImage?: SlideBackgroundImage;
  showHeadingOnActiveSlide: boolean;
  showBodyOnActiveSlide: boolean;
  showSubheadingOnActiveSlide: boolean;
  activeHeadingValue: string;
  activeSubheadingValue: string;
  activeBodyValue: string;
  activeBodyPrefix?: string;
  titleFont: SlideFontFamily;
  titleTypo: { fontSizePt: number; lineSpacingPt: number };
  subheadingPt: number;
  subheadingLinePt: number;
  titleAlign: SlideTextAlign;
  titleColor?: string;
  bodyFont: SlideFontFamily;
  bodyTypo: { fontSizePt: number; lineSpacingPt: number };
  bodyAlign: SlideTextAlign;
  bodyColor?: string;
  isEditingTitle: boolean;
  isEditingSubheading: boolean;
  isEditingBody: boolean;
  isBodyOverflowing: boolean;
  readOnlySlideContent?: ReactNode;
  onSetActiveTarget: (target: "title" | "body") => void;
  onSetEditingTitle: (editing: boolean) => void;
  onSetEditingSubheading: (editing: boolean) => void;
  onSetEditingBody: (editing: boolean) => void;
  onSelectSlide: (idx: number) => void;
  onAddHeadingToActiveSlide: () => void;
  onRemoveHeadingFromActiveSlide: () => void;
  onHeadingChange: (value: string) => void;
  onUpdateActiveSlide: (patch: Partial<EditableSlideItem>) => void;
  onUpdateActiveSlideImages: (images: SlideImageItem[]) => void;
  onEditableBodyInput: () => void;
  onEditableBodyPaste: (event: ClipboardEvent<HTMLDivElement>) => void;
  onEditableBodyKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  onEditableBodyMouseUp: () => void;
  onOpenEmptyImageLibrary: () => void;
  onDropMainImage: (file: File) => void;
  onDropInlineImages: (files: File[]) => void;
};

/** Khung viewport trung tâm của SectionStudioEditor: hiển thị & chỉnh sửa trực tiếp slide ảnh hoặc slide văn bản WYSIWYG. */
export function StudioCanvasViewport({
  section,
  workspaceMode,
  readOnly,
  aspectRatio,
  dims,
  resolvedTheme,
  effectiveSlidePadding,
  boxes,
  canvasStageRef,
  headingInputRef,
  subheadingInputRef,
  bodyMirrorRef,
  bodyEditableRef,
  imageFileInputRef,
  isComposingRef,
  canvasMaxWidth,
  canvasZoom,
  isDraggingImageOnCanvas,
  onDraggingImageChange,
  editableSlidesCount,
  safeSlideIdx,
  activeEditableSlide,
  activeBgImage,
  showHeadingOnActiveSlide,
  showBodyOnActiveSlide,
  showSubheadingOnActiveSlide,
  activeHeadingValue,
  activeSubheadingValue,
  activeBodyValue,
  activeBodyPrefix,
  titleFont,
  titleTypo,
  subheadingPt,
  subheadingLinePt,
  titleAlign,
  titleColor,
  bodyFont,
  bodyTypo,
  bodyAlign,
  bodyColor,
  isEditingTitle,
  isEditingSubheading,
  isEditingBody,
  isBodyOverflowing,
  readOnlySlideContent,
  onSetActiveTarget,
  onSetEditingTitle,
  onSetEditingSubheading,
  onSetEditingBody,
  onSelectSlide,
  onAddHeadingToActiveSlide,
  onRemoveHeadingFromActiveSlide,
  onHeadingChange,
  onUpdateActiveSlide,
  onUpdateActiveSlideImages,
  onEditableBodyInput,
  onEditableBodyPaste,
  onEditableBodyKeyDown,
  onEditableBodyMouseUp,
  onOpenEmptyImageLibrary,
  onDropMainImage,
  onDropInlineImages,
}: StudioCanvasViewportProps) {
  return (
    <div
      ref={canvasStageRef}
      onDragOver={(event) => {
        if (readOnly) return;
        if (Array.from(event.dataTransfer.types).includes("Files")) {
          event.preventDefault();
          if (!isDraggingImageOnCanvas) onDraggingImageChange(true);
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          onDraggingImageChange(false);
        }
      }}
      onDrop={(event) => {
        onDraggingImageChange(false);
        if (readOnly) return;
        const droppedFiles = Array.from(event.dataTransfer.files ?? []).filter((f) => f.type.startsWith("image/"));
        if (droppedFiles.length === 0) return;
        event.preventDefault();
        if (section.kind === "image") {
          onDropMainImage(droppedFiles[0]);
        } else {
          onDropInlineImages(droppedFiles);
        }
      }}
      className={cn(
        "relative flex flex-col items-center justify-center transition-colors",
        workspaceMode
          ? cn(
              "min-h-[260px] flex-1 p-3 sm:p-4 lg:min-h-0",
              canvasZoom > 100 ? "overflow-auto" : "overflow-hidden",
            )
          : "rounded-2xl border border-slate-200/80 bg-slate-100/90 p-3.5 sm:p-5",
        isDraggingImageOnCanvas && "bg-violet-50/70 ring-2 ring-inset ring-violet-400",
      )}
    >
      {section.kind === "image" ? (
        <div
          className="mx-auto shrink-0"
          style={{ width: canvasMaxWidth, maxWidth: canvasZoom > 100 ? undefined : "100%" }}
        >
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
                className="absolute flex select-none flex-col items-center justify-center rounded-3xl border-4 border-dashed border-slate-300/80 bg-white/80 px-12 text-center"
              >
                <ImageIcon className={cn("mb-5 size-24 opacity-45", resolvedTheme.mutedClass)} />
                <p className="font-bold text-slate-800" style={{ fontSize: "38pt", lineHeight: "48pt" }}>
                  Chưa có hình ảnh
                </p>
                <p
                  className={cn("mt-3 max-w-[78%]", resolvedTheme.mutedClass)}
                  style={{ fontSize: "22pt", lineHeight: "32pt" }}
                >
                  {readOnly ? "Slide ảnh này chưa có hình ảnh" : "Chọn ảnh từ Kho ảnh hoặc tải ảnh từ máy tính"}
                </p>
                {!readOnly && (
                  <div className="mt-8 flex items-center gap-5">
                    <button
                      type="button"
                      onClick={onOpenEmptyImageLibrary}
                      style={{ fontSize: "22pt", padding: "16px 32px", borderRadius: "18px" }}
                      className="inline-flex items-center gap-3 bg-violet-700 font-bold text-white shadow-md transition hover:bg-violet-800"
                    >
                      <Images className="size-8" /> Chọn từ Kho ảnh
                    </button>
                    <button
                      type="button"
                      onClick={() => imageFileInputRef.current?.click()}
                      style={{ fontSize: "22pt", padding: "16px 32px", borderRadius: "18px" }}
                      className="inline-flex items-center gap-3 border-2 border-slate-300 bg-white font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
                    >
                      <Upload className="size-8" /> Tải ảnh từ máy
                    </button>
                  </div>
                )}
              </div>
            )}
          </SlideScaledFrame>
        </div>
      ) : (
        <div className="relative flex w-full items-center justify-center gap-2 sm:gap-3">
          {editableSlidesCount > 1 && (
            <button
              type="button"
              disabled={safeSlideIdx <= 0}
              onClick={() => onSelectSlide(safeSlideIdx - 1)}
              aria-label="Slide trước"
              title="Slide trước"
              className="hidden size-9 shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 shadow-sm transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 disabled:pointer-events-none disabled:opacity-30 sm:flex"
            >
              <ChevronLeft className="size-4" />
            </button>
          )}

          <div
            className="shrink-0"
            style={{ width: canvasMaxWidth, maxWidth: canvasZoom > 100 ? undefined : "100%" }}
          >
            <SlideScaledFrame
              aspectRatio={aspectRatio}
              dims={dims}
              resolvedTheme={resolvedTheme}
              backgroundImage={activeBgImage}
              initialWidthPx={aspectRatio === "4:3" ? 500 : 680}
              className="rounded-[14px] border border-slate-200/80 shadow-xl shadow-slate-300/60"
            >
              {editableSlidesCount === 0 ? (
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
                        onAddHeadingToActiveSlide();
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
                        onSetActiveTarget("title");
                        onSetEditingBody(false);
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
                            onSetEditingTitle(false);
                            onRemoveHeadingFromActiveSlide();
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
                            onSetActiveTarget("title");
                            onSetEditingTitle(true);
                            onSetEditingBody(false);
                          }}
                          onBlur={() => onSetEditingTitle(false)}
                          onChange={(event) => onHeadingChange(event.target.value)}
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
                                onUpdateActiveSlide({ showSubheading: true });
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
                                onSetEditingSubheading(false);
                                onUpdateActiveSlide({ showSubheading: false, subheading: "" });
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
                              onSetActiveTarget("title");
                              onSetEditingSubheading(true);
                              onSetEditingBody(false);
                            }}
                            onBlur={() => onSetEditingSubheading(false)}
                            onChange={(event) => onUpdateActiveSlide({ subheading: event.target.value })}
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
                        onSetActiveTarget("body");
                        if (event.target === event.currentTarget) {
                          const el = bodyEditableRef.current;
                          if (el) {
                            el.focus();
                            setEditableCaret(el, activeBodyValue.length);
                          }
                          onSetEditingBody(true);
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
                          onSetActiveTarget("body");
                          onSetEditingBody(true);
                        }}
                        onBlur={() => onSetEditingBody(false)}
                        onMouseUp={onEditableBodyMouseUp}
                        onCompositionStart={() => {
                          isComposingRef.current = true;
                        }}
                        onCompositionEnd={() => {
                          isComposingRef.current = false;
                          onEditableBodyInput();
                        }}
                        onKeyDown={onEditableBodyKeyDown}
                        onPaste={onEditableBodyPaste}
                        onInput={onEditableBodyInput}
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
                readOnlySlideContent
              )}
              {!readOnly && activeEditableSlide && (
                <SlideImageCanvasLayer
                  images={activeEditableSlide.images}
                  editable
                  onChange={onUpdateActiveSlideImages}
                />
              )}
            </SlideScaledFrame>
          </div>

          {editableSlidesCount > 1 && (
            <button
              type="button"
              disabled={safeSlideIdx >= editableSlidesCount - 1}
              onClick={() => onSelectSlide(safeSlideIdx + 1)}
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
        <div className="mt-2.5 flex shrink-0 items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900">
          <AlertTriangle className="size-4 shrink-0 text-amber-600" />
          <span>Có từ quá dài vượt khỏi khung slide — hãy giảm nhẹ cỡ chữ để chữ nằm gọn trong khung.</span>
        </div>
      )}
    </div>
  );
}
