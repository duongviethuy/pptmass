"use client";

import { SlideImageCanvasLayer } from "@/components/editor/slide-image-canvas-layer";
import type {
  EditableSlideItem,
  MassSection,
  SlideAspectRatio,
  SlideFontFamily,
  SlidePadding,
  SlideTextAlign,
} from "@/lib/pptmass-types";
import {
  SLIDE_DPI,
  getSlideFontOption,
  getSlideLayoutBoxes,
  getTitleTypography,
  resolveSlideVisibility,
  type resolveSlideTheme,
} from "@/lib/slide-utils";
import { cn } from "@/lib/utils";

type ResolvedTheme = ReturnType<typeof resolveSlideTheme>;

export type SlideStaticContentProps = {
  section: Exclude<MassSection, { kind: "image" }>;
  slideItem: EditableSlideItem;
  index: number;
  aspectRatio: SlideAspectRatio;
  effectiveSlidePadding: SlidePadding;
  resolvedTheme: ResolvedTheme;
  titleFont: SlideFontFamily;
  titleTypo: { fontSizePt: number; lineSpacingPt: number };
  rawCustomTitlePt?: number;
  rawCustomTitleLinePt?: number;
  titleAlign: SlideTextAlign;
  titleColor?: string;
  bodyFont: SlideFontFamily;
  bodyTypo: { fontSizePt: number; lineSpacingPt: number };
  bodyAlign: SlideTextAlign;
  bodyColor?: string;
  showPartPrefix: boolean;
  includeImages?: boolean;
};

/** Render nội dung tĩnh của một slide (dùng cho thumbnail filmstrip, DragOverlay và chế độ chỉ đọc). */
export function SlideStaticContent({
  section,
  slideItem,
  index,
  aspectRatio,
  effectiveSlidePadding,
  resolvedTheme,
  titleFont,
  titleTypo,
  rawCustomTitlePt,
  rawCustomTitleLinePt,
  titleAlign,
  titleColor,
  bodyFont,
  bodyTypo,
  bodyAlign,
  bodyColor,
  showPartPrefix,
  includeImages = true,
}: SlideStaticContentProps) {
  const { showHeading, showBody } = resolveSlideVisibility(section, slideItem, index);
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
          className="absolute flex flex-col items-center justify-center gap-3 overflow-hidden"
        >
          <p
            className={cn(
              "w-full break-words whitespace-pre-wrap font-bold uppercase",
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
              className={cn("w-full break-words whitespace-pre-wrap font-bold", !bodyColor && resolvedTheme.bodyClass)}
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
