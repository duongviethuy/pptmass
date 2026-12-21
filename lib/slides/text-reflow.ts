import type {
  EditableSlideItem,
  MassSection,
  SlideAspectRatio,
  SlideFontFamily,
  SlidePadding,
  TextStyle,
} from "@/lib/pptmass-types";
import {
  getSlideFontOption,
  getSlideLayoutBoxes,
  getSlideTypography,
  resolveSectionSlidePadding,
} from "@/lib/slides/layout-and-theme";

/** Bề rộng khả dụng thực tế (tính bằng pt) của khung nội dung, dùng thống nhất 1 nguồn giữa chia slide ban đầu và reflow 2 chiều. */
function getUsableBodyWidthPt(
  aspectRatio: SlideAspectRatio,
  fontFamily?: SlideFontFamily,
  padding?: Partial<SlidePadding> | null,
): number {
  const { bodyBox } = getSlideLayoutBoxes(aspectRatio, false, true, padding);
  const fontScale = getSlideFontOption(fontFamily).widthScale;
  // Chừa 2% dự phòng subpixel/kerning giữa trình duyệt (Windows/macOS) và PowerPoint để không bao giờ bị cắt dòng
  return ((bodyBox?.w ?? 12.833) * 72 * 0.98) / fontScale;
}

/** Tính sức chứa số dòng hiển thị tối đa của bodyBox dựa trên chiều cao thực tế (pt) và lineSpacingPt. */
function getNaturalSlideLineCapacity(
  fontSize: TextStyle["fontSize"],
  aspectRatio: SlideAspectRatio,
  hasHeading: boolean,
  customFontSizePt?: number,
  customLineSpacingPt?: number,
  padding?: Partial<SlidePadding> | null,
): number {
  const { lineSpacingPt } = getSlideTypography(fontSize, customFontSizePt, customLineSpacingPt);
  const { bodyBox } = getSlideLayoutBoxes(aspectRatio, hasHeading, true, padding);
  // Dung sai +0.005 dòng chỉ để chống sai số dấu phẩy động, tuyệt đối không nhận dư dòng gây cắt khung dọc
  const usableHeightPt = (bodyBox?.h ?? 5.7) * 72;
  return Math.max(1, Math.floor((usableHeightPt + lineSpacingPt * 0.005) / lineSpacingPt));
}

/** Tỉ lệ bề rộng thực tế của từng ký tự theo bảng metrics TrueType Arial Bold chuẩn (arialbd.ttf, unitsPerEm = 2048). */
function estimateArialBoldCharFactor(char: string): number {
  // Bỏ qua dấu tổ hợp NFD (không chiếm độ rộng ngang riêng)
  if (char >= "\u0300" && char <= "\u036f") return 0;
  if (char === " ") return 0.278;
  if (".,'|".includes(char)) return 0.278;
  if (":;!()-/\\\"".includes(char)) return 0.333;
  if ("–“”".includes(char)) return 0.556;
  if ("‘’".includes(char)) return 0.278;
  if (char === "—" || char === "…") return 1.0;
  if (char === "?") return 0.611;
  if (char === "%") return 0.889;
  if (char === "@") return 0.975;
  if (char === "&") return 0.722;
  if ("0123456789".includes(char)) return 0.556;

  // Chuẩn hóa NFD: tách riêng dấu móc (U+031B) của ơ/ư/Ơ/Ư (cả 5 thanh điệu) trước khi bỏ các dấu thanh khác
  const nfd = char.normalize("NFD");
  const hasHorn = nfd.includes("\u031b");
  const base = nfd.replace(/[\u0300-\u036f]/g, "");
  if (hasHorn) {
    if (base === "O") return 0.853;
    if (base === "U") return 0.83;
    if (base === "o") return 0.711;
    if (base === "u") return 0.724;
  }
  if (base === "W") return 0.944;
  if (base === "M") return 0.833;
  if (base === "G" || base === "O" || base === "Q") return 0.778;
  if (base === "J") return 0.556;
  if (base === "F" || base === "L" || base === "T" || base === "Z") return 0.611;
  if ("EPSVXY".includes(base)) return 0.667;
  if (base === "Đ" || (base >= "A" && base <= "Z")) return 0.722;
  if (base === "m") return 0.889;
  if (base === "w") return 0.778;
  if ("ijlI".includes(base)) return 0.278;
  if ("ft".includes(base)) return 0.333;
  if (base === "r") return 0.389;
  if (base === "z") return 0.5;
  if ("aceksvxy".includes(base)) return 0.556;
  const cp = char.codePointAt(0) ?? 0;
  // Ký tự rộng (emoji, biểu tượng toán học, chữ CJK...) chiếm bề rộng lớn hơn chữ Latin
  if (cp >= 0x2600) return 1.15;
  return 0.611;
}

function estimateArialBoldWidthPt(text: string, fontSizePt: number): number {
  let factorSum = 0;
  for (const ch of text) {
    factorSum += estimateArialBoldCharFactor(ch);
  }
  return factorSum * fontSizePt;
}

/**
 * Đếm chính xác số dòng hiển thị của một đoạn văn.
 * Khi gặp 1 từ không dấu cách dài vượt 1 dòng, ngắt từng ký tự rời rạc (discrete glyph wrapping)
 * khớp 1:1 với cơ chế `overflow-wrap: break-word` của trình duyệt và PowerPoint.
 */
function countWrappedLinesForParagraph(paragraph: string, maxWidthPt: number, fontSizePt: number): number {
  const words = paragraph.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;

  let lineCount = 1;
  let currentLineWidth = 0;
  const spaceWidth = estimateArialBoldCharFactor(" ") * fontSizePt;

  const placeLongWord = (word: string) => {
    currentLineWidth = 0;
    for (const ch of word) {
      const chWidth = estimateArialBoldCharFactor(ch) * fontSizePt;
      if (currentLineWidth > 0 && currentLineWidth + chWidth > maxWidthPt) {
        lineCount += 1;
        currentLineWidth = chWidth;
      } else {
        currentLineWidth += chWidth;
      }
    }
  };

  for (const word of words) {
    const wordWidth = estimateArialBoldWidthPt(word, fontSizePt);
    if (currentLineWidth === 0) {
      if (wordWidth <= maxWidthPt) {
        currentLineWidth = wordWidth;
      } else {
        placeLongWord(word);
      }
      continue;
    }

    if (currentLineWidth + spaceWidth + wordWidth <= maxWidthPt) {
      currentLineWidth += spaceWidth + wordWidth;
    } else {
      lineCount += 1;
      if (wordWidth <= maxWidthPt) {
        currentLineWidth = wordWidth;
      } else {
        placeLongWord(word);
      }
    }
  }
  return lineCount;
}

/** Đếm tổng số dòng hiển thị của chuỗi văn bản (có thể gồm nhiều đoạn cách nhau bởi \n). */
function measureVisualLineCount(text: string, maxWidthPt: number, fontSizePt: number): number {
  const paragraphs = text.split("\n");
  let total = 0;
  for (const para of paragraphs) {
    total += countWrappedLinesForParagraph(para, maxWidthPt, fontSizePt);
  }
  return total;
}

/** Xác định trạng thái ẩn/hiện Tiêu đề & Nội dung cho từng slide (thống nhất dùng chung giữa Editor, Reflow & Export PPTX). */
export function resolveSlideVisibility(
  section: Exclude<MassSection, { kind: "image" }>,
  slideItem: EditableSlideItem | undefined,
  slideIndex: number,
): { showHeading: boolean; showBody: boolean } {
  const showHeading =
    slideItem?.showHeading !== undefined
      ? slideItem.showHeading
      : section.kind === "text"
        ? section.showTitle !== false && (slideIndex === 0 || section.style.showTitleOnEverySlide)
        : slideIndex === 0 || Boolean(section.style.showTitleOnEverySlide);

  const showBody =
    slideItem?.showBody !== undefined
      ? slideItem.showBody
      : section.kind === "text"
        ? section.showContent !== false
        : true;

  return { showHeading, showBody };
}

export type ReflowedChunk = {
  body: string;
  /** Ký tự ngăn cách gốc giữa slide trước và slide này trong luồng văn bản ("", " " hoặc "\n"). */
  joinSeparator?: "" | " " | "\n";
  /** Vị trí bắt đầu (inclusive) của chunk này trong `fullText`. */
  startOffset: number;
  /** Vị trí kết thúc (exclusive) của chunk này trong `fullText`. */
  endOffset: number;
};

type TextSegment = {
  kind: "newline" | "space" | "word";
  text: string;
  start: number;
  end: number;
};

function tokenizePreserveAll(text: string): TextSegment[] {
  const segments: TextSegment[] = [];
  const regex = /(\n)|([ \t]+)|([^\s]+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const segText = match[0];
    const start = match.index;
    const end = start + segText.length;
    if (match[1]) {
      segments.push({ kind: "newline", text: segText, start, end });
    } else if (match[2]) {
      segments.push({ kind: "space", text: segText, start, end });
    } else {
      segments.push({ kind: "word", text: segText, start, end });
    }
  }
  return segments;
}

/** Bước nhảy code-point an toàn (không bao giờ cắt đôi surrogate pair UTF-16). */
function getCodePointBoundaries(text: string, start: number, end: number): number[] {
  const boundaries: number[] = [];
  let idx = start;
  while (idx < end) {
    const cp = text.codePointAt(idx);
    idx += cp !== undefined && cp > 0xffff ? 2 : 1;
    boundaries.push(idx);
  }
  return boundaries;
}

/**
 * Chia lại (reflow) một luồng văn bản liên tục thành các slide vừa khít viewport,
 * bảo toàn 100% vị trí ký tự (startOffset..endOffset) để đồng bộ con trỏ và chảy chữ 2 chiều (tràn qua & kéo về).
 */
export function reflowTextToChunks(
  rawFullText: string,
  options: {
    fontSize: TextStyle["fontSize"];
    customFontSizePt?: number;
    customLineSpacingPt?: number;
    fontFamily?: SlideFontFamily;
    aspectRatio: SlideAspectRatio;
    firstSlideHasHeading: boolean;
    nextSlidesHaveHeading: boolean;
    leadingPrefix?: string;
    /** Nếu con trỏ đang đứng ngay sau khoảng trắng ở điểm ngắt slide, giữ lại khoảng trắng đó trên slide trước. */
    preserveTrailingSpaceAtCursor?: number;
    slidePadding?: Partial<SlidePadding> | null;
  },
): ReflowedChunk[] {
  const fullText = rawFullText.replace(/\r\n/g, "\n");
  if (!fullText) {
    return [{ body: "", startOffset: 0, endOffset: 0 }];
  }

  const { fontSizePt } = getSlideTypography(options.fontSize, options.customFontSizePt, options.customLineSpacingPt);
  const firstMaxLines = getNaturalSlideLineCapacity(
    options.fontSize,
    options.aspectRatio,
    options.firstSlideHasHeading,
    options.customFontSizePt,
    options.customLineSpacingPt,
    options.slidePadding,
  );
  const nextMaxLines = getNaturalSlideLineCapacity(
    options.fontSize,
    options.aspectRatio,
    options.nextSlidesHaveHeading,
    options.customFontSizePt,
    options.customLineSpacingPt,
    options.slidePadding,
  );
  const usableWidthPt = getUsableBodyWidthPt(options.aspectRatio, options.fontFamily, options.slidePadding);
  const leadingPrefix = options.leadingPrefix?.trim() || undefined;
  const preserveSpaceCursor = options.preserveTrailingSpaceAtCursor;

  const countLines = (text: string, prefix?: string) => {
    const measured = prefix ? `${prefix} ${text}` : text;
    return measureVisualLineCount(measured, usableWidthPt, fontSizePt);
  };

  if (countLines(fullText, leadingPrefix) <= firstMaxLines) {
    return [{ body: fullText, startOffset: 0, endOffset: fullText.length }];
  }

  const segments = tokenizePreserveAll(fullText);
  const chunks: ReflowedChunk[] = [];
  let chunkStart = 0;
  let chunkEnd = 0;
  let currentJoinSep: "" | " " | "\n" | undefined;

  const activeLimit = () => (chunks.length === 0 ? firstMaxLines : nextMaxLines);
  const activePrefix = () => (chunks.length === 0 ? leadingPrefix : undefined);
  const fitsActive = (candidate: string) => countLines(candidate, activePrefix()) <= activeLimit();

  for (const seg of segments) {
    if (seg.kind === "space") {
      // Khoảng trắng ngang không tự tạo dòng mới -> giữ nguyên để không nuốt phím Space
      chunkEnd = seg.end;
      continue;
    }

    if (seg.kind === "newline") {
      const candidate = fullText.slice(chunkStart, seg.end);
      if (fitsActive(candidate)) {
        chunkEnd = seg.end;
      } else {
        chunks.push({
          body: fullText.slice(chunkStart, chunkEnd),
          joinSeparator: currentJoinSep,
          startOffset: chunkStart,
          endOffset: chunkEnd,
        });
        chunkStart = seg.end;
        chunkEnd = seg.end;
        currentJoinSep = "\n";
      }
      continue;
    }

    // seg.kind === "word"
    const candidate = fullText.slice(chunkStart, seg.end);
    if (fitsActive(candidate)) {
      chunkEnd = seg.end;
      continue;
    }

    // Nếu slide hiện tại đã có chữ -> ngắt slide trước từ này (tôn trọng biên từ)
    if (chunkEnd > chunkStart) {
      let trimmedEnd = chunkEnd;
      while (trimmedEnd > chunkStart && (fullText[trimmedEnd - 1] === " " || fullText[trimmedEnd - 1] === "\t")) {
        trimmedEnd -= 1;
      }
      const keepEnd =
        preserveSpaceCursor !== undefined && preserveSpaceCursor > trimmedEnd && preserveSpaceCursor <= chunkEnd
          ? preserveSpaceCursor
          : trimmedEnd;

      chunks.push({
        body: fullText.slice(chunkStart, keepEnd),
        joinSeparator: currentJoinSep,
        startOffset: chunkStart,
        endOffset: keepEnd,
      });

      chunkStart = seg.start;
      chunkEnd = seg.start;
      currentJoinSep = " ";
    }

    // Kiểm tra xem bản thân từ đơn có vừa 1 slide mới không
    if (fitsActive(fullText.slice(chunkStart, seg.end))) {
      chunkEnd = seg.end;
      continue;
    }

    // Trường hợp hiếm: 1 chuỗi không có dấu cách dài vượt cả chiều cao slide -> tách theo ký tự bằng tìm kiếm nhị phân
    let pos = seg.start;
    while (pos < seg.end) {
      const boundaries = getCodePointBoundaries(fullText, pos, seg.end);
      if (boundaries.length === 0) break;

      let low = 0;
      let high = boundaries.length - 1;
      let best = 0; // luôn tiến ít nhất 1 code-point để không bao giờ lặp vô hạn
      while (low <= high) {
        const mid = (low + high) >> 1;
        if (fitsActive(fullText.slice(pos, boundaries[mid]))) {
          best = mid;
          low = mid + 1;
        } else {
          high = mid - 1;
        }
      }

      const splitEnd = boundaries[best];
      if (splitEnd < seg.end) {
        chunks.push({
          body: fullText.slice(pos, splitEnd),
          joinSeparator: currentJoinSep,
          startOffset: pos,
          endOffset: splitEnd,
        });
        pos = splitEnd;
        chunkStart = pos;
        chunkEnd = pos;
        currentJoinSep = "";
      } else {
        chunkEnd = seg.end;
        break;
      }
    }
  }

  chunks.push({
    body: fullText.slice(chunkStart, chunkEnd),
    joinSeparator: currentJoinSep,
    startOffset: chunkStart,
    endOffset: chunkEnd,
  });

  return chunks;
}

/**
 * Chia văn bản thành các slide vừa khít hộp chữ (bodyBox) thông qua cùng động cơ `reflowTextToChunks`:
 * - Dòng trống (\n\n) luôn chủ động ngắt sang slide mới.
 * - Dùng chung 100% logic đo chữ với trình chỉnh sửa trực tiếp nên không bao giờ lệch khi tạo section mới.
 */
export function splitTextIntoSlideChunks(
  text: string,
  fontSize: TextStyle["fontSize"] = "xlarge",
  aspectRatio: SlideAspectRatio = "16:9",
  firstSlideHasHeading = false,
  nextSlidesHaveHeading?: boolean,
  customFontSizePt?: number,
  options?: {
    leadingPrefix?: string;
    preserveLineBreaks?: boolean;
    fontFamily?: SlideFontFamily;
    customLineSpacingPt?: number;
    slidePadding?: Partial<SlidePadding> | null;
  },
): string[] {
  const leadingPrefix = options?.leadingPrefix?.trim() || undefined;
  const preserveLineBreaks = options?.preserveLineBreaks ?? false;
  const effectiveNextHeading = nextSlidesHaveHeading ?? firstSlideHasHeading;

  const blocks = text
    .split(/\r?\n\s*\r?\n/)
    .map((block) =>
      block
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    )
    .filter((lines) => lines.length > 0);

  const slides: string[] = [];

  for (const blockLines of blocks) {
    const isFirstBlock = slides.length === 0;
    const blockText = preserveLineBreaks ? blockLines.join("\n") : blockLines.join(" ");
    const chunks = reflowTextToChunks(blockText, {
      fontSize,
      customFontSizePt,
      customLineSpacingPt: options?.customLineSpacingPt,
      fontFamily: options?.fontFamily,
      aspectRatio,
      firstSlideHasHeading: isFirstBlock ? firstSlideHasHeading : effectiveNextHeading,
      nextSlidesHaveHeading: effectiveNextHeading,
      leadingPrefix: isFirstBlock ? leadingPrefix : undefined,
      slidePadding: options?.slidePadding,
    });
    for (const chunk of chunks) {
      const cleaned = chunk.body.trim();
      if (cleaned) slides.push(cleaned);
    }
  }

  return slides;
}

/** Ánh xạ vị trí con trỏ toàn cục trong luồng văn bản về chỉ số slide và offset cục bộ. */
export function mapGlobalCursorToChunk(
  chunks: ReflowedChunk[],
  globalCursor: number,
  preferStayOnPrev = false,
): { chunkIdx: number; localOffset: number } {
  for (let i = 0; i < chunks.length; i += 1) {
    const c = chunks[i];
    if (globalCursor >= c.startOffset && globalCursor <= c.endOffset) {
      return { chunkIdx: i, localOffset: globalCursor - c.startOffset };
    }
    if (i + 1 < chunks.length && globalCursor > c.endOffset && globalCursor < chunks[i + 1].startOffset) {
      if (preferStayOnPrev) {
        return { chunkIdx: i, localOffset: c.body.length };
      }
      return { chunkIdx: i + 1, localOffset: 0 };
    }
  }
  const lastIdx = Math.max(0, chunks.length - 1);
  return { chunkIdx: lastIdx, localOffset: chunks[lastIdx]?.body.length ?? 0 };
}

export type SlideEditOperation =
  | { kind: "replaceBody"; slideIndex: number; nextBody: string; cursorOffset: number | null }
  | { kind: "forwardDeleteAtEnd"; slideIndex: number }
  | { kind: "backspaceAtStart"; slideIndex: number };

export type ReflowSlidesResult = {
  slides: EditableSlideItem[];
  targetSlideIndex: number;
  targetCursorOffset: number | null;
  didSplit: boolean;
  didMerge: boolean;
};

/** Nhận diện slide tràn cũ (lưu trước khi có cờ `flowWithPrev`) để tự tương thích chảy chữ 2 chiều. */
function isSlideFlowingFromPrev(slide: EditableSlideItem, prevSlide: EditableSlideItem | undefined): boolean {
  if (!prevSlide) return false;
  if (prevSlide.showBody === false || slide.showBody === false) return false;
  if (slide.showHeading === true && !prevSlide.showHeading) return false;
  if (slide.showHeading === true && (slide.heading ?? "") !== (prevSlide.heading ?? "")) return false;
  if (slide.flowWithPrev === true) return true;
  if (slide.flowWithPrev === false) return false;
  return /-p\d+$/.test(slide.id) && !slide.bodyPrefix && slide.partLabel === prevSlide.partLabel;
}

/**
 * Động cơ chảy chữ 2 chiều (bidirectional reflow) chuẩn PowerPoint/Word cho danh sách slide của section:
 * - Các slide cùng luồng (`flowWithPrev: true`) tự động chảy tràn sang slide mới khi gõ quá dòng/tăng cỡ chữ,
 *   VÀ tự động kéo chữ từ slide sau quay về slide trước (xóa slide thừa) khi xóa chữ/giảm cỡ chữ.
 * - Bấm `Delete` ở cuối slide trước hoặc `Backspace` ở đầu slide sau sẽ trực tiếp gỡ ranh giới và nối 2 slide lại.
 */
export function reflowEditableSlides(
  inputSlides: EditableSlideItem[],
  section: Exclude<MassSection, { kind: "image" }>,
  aspectRatio: SlideAspectRatio,
  editOp?: SlideEditOperation,
  activeSlideIndex?: number,
  preserveTrailingSpaceSlideIndex?: number,
  slidePadding?: Partial<SlidePadding> | null,
): ReflowSlidesResult {
  if (inputSlides.length === 0) {
    return { slides: [], targetSlideIndex: 0, targetCursorOffset: 0, didSplit: false, didMerge: false };
  }

  // Bước 1: Nếu người dùng chủ động nhấn Delete ở cuối slide i hoặc Backspace ở đầu slide i,
  // nối slide liền kề vào cùng 1 luồng văn bản trước khi reflow.
  const workingSlides = inputSlides.map((s) => ({ ...s }));
  let mergeDirection: "forwardDelete" | "backspace" | null = null;
  const opSlideIndex = editOp?.slideIndex ?? activeSlideIndex ?? 0;

  if (editOp?.kind === "forwardDeleteAtEnd") {
    if (editOp.slideIndex < 0 || editOp.slideIndex >= workingSlides.length - 1) {
      return {
        slides: workingSlides,
        targetSlideIndex: Math.min(Math.max(0, editOp.slideIndex), workingSlides.length - 1),
        targetCursorOffset: workingSlides[editOp.slideIndex]?.body.length ?? 0,
        didSplit: false,
        didMerge: false,
      };
    }
    const prevSlide = workingSlides[editOp.slideIndex];
    const nextSlide = workingSlides[editOp.slideIndex + 1];
    if (prevSlide.showBody === false || nextSlide.showBody === false) {
      return {
        slides: workingSlides,
        targetSlideIndex: editOp.slideIndex,
        targetCursorOffset: prevSlide.body.length,
        didSplit: false,
        didMerge: false,
      };
    }
    const alreadyFlowing = isSlideFlowingFromPrev(nextSlide, prevSlide);
    workingSlides[editOp.slideIndex + 1] = {
      ...nextSlide,
      flowWithPrev: true,
      joinSeparator: alreadyFlowing ? (nextSlide.joinSeparator ?? " ") : "\n",
    };
    mergeDirection = "forwardDelete";
  } else if (editOp?.kind === "backspaceAtStart") {
    if (editOp.slideIndex <= 0 || editOp.slideIndex >= workingSlides.length) {
      return {
        slides: workingSlides,
        targetSlideIndex: 0,
        targetCursorOffset: 0,
        didSplit: false,
        didMerge: false,
      };
    }
    const prevSlide = workingSlides[editOp.slideIndex - 1];
    const curSlide = workingSlides[editOp.slideIndex];
    if (prevSlide.showBody === false || curSlide.showBody === false) {
      return {
        slides: workingSlides,
        targetSlideIndex: editOp.slideIndex,
        targetCursorOffset: 0,
        didSplit: false,
        didMerge: false,
      };
    }
    const alreadyFlowing = isSlideFlowingFromPrev(curSlide, prevSlide);
    workingSlides[editOp.slideIndex] = {
      ...curSlide,
      flowWithPrev: true,
      joinSeparator: alreadyFlowing ? (curSlide.joinSeparator ?? " ") : "\n",
    };
    mergeDirection = "backspace";
  }

  // Bước 2: Phân tách `workingSlides` thành các nhóm luồng liên tục (flow groups) theo cờ `flowWithPrev`
  type FlowGroup = { startIndex: number; slides: EditableSlideItem[] };
  const groups: FlowGroup[] = [];
  for (let i = 0; i < workingSlides.length; i += 1) {
    const slide = workingSlides[i];
    if (i > 0 && isSlideFlowingFromPrev(slide, workingSlides[i - 1]) && groups.length > 0) {
      groups[groups.length - 1].slides.push(slide);
    } else {
      groups.push({ startIndex: i, slides: [slide] });
    }
  }

  const showPartPrefix = section.kind === "song";
  const nextSlidesHaveHeading =
    section.kind === "text"
      ? section.showTitle !== false && Boolean(section.style.showTitleOnEverySlide)
      : Boolean(section.style.showTitleOnEverySlide);

  const usedIds = new Set<string>(workingSlides.map((s) => s.id));
  const nextUniqueSlideId = (baseId: string, suffix: number) => {
    let candidate = `${baseId}-p${suffix}`;
    let counter = suffix;
    while (usedIds.has(candidate)) {
      counter += 1;
      candidate = `${baseId}-p${counter}`;
    }
    usedIds.add(candidate);
    return candidate;
  };

  const finalSlides: EditableSlideItem[] = [];
  let targetSlideIndex = Math.min(opSlideIndex, workingSlides.length - 1);
  let targetCursorOffset: number | null = editOp?.kind === "replaceBody" ? editOp.cursorOffset : null;
  let didSplit = false;
  let didMerge = false;

  for (const group of groups) {
    const groupEndIndex = group.startIndex + group.slides.length - 1;
    const isActiveGroup = editOp !== undefined && opSlideIndex >= group.startIndex && opSlideIndex <= groupEndIndex;
    const headSlide = group.slides[0];

    const headShowBody =
      headSlide.showBody !== undefined
        ? headSlide.showBody
        : section.kind === "text"
          ? section.showContent !== false
          : true;

    // Nếu cả nhóm đang ẩn nội dung (VD: Slide tiêu đề riêng) -> giữ nguyên
    if (!headShowBody) {
      finalSlides.push(...group.slides);
      continue;
    }

    // Ghép toàn bộ luồng văn bản của nhóm kèm bảng vị trí bắt đầu từng slide
    let fullText = "";
    const slideStarts: number[] = [];
    for (let i = 0; i < group.slides.length; i += 1) {
      if (i > 0) {
        const sep = group.slides[i].joinSeparator ?? " ";
        if (sep === "\n") {
          fullText += "\n";
        } else if (
          sep === " " &&
          fullText.length > 0 &&
          !/\s$/.test(fullText) &&
          group.slides[i].body.length > 0 &&
          !/^\s/.test(group.slides[i].body)
        ) {
          fullText += " ";
        }
      }
      slideStarts.push(fullText.length);
      fullText += group.slides[i].body;
    }

    let nextFullText = fullText;
    let nextGlobalCursor: number | null = null;
    let preserveTrailingSpaceAtCursor: number | undefined;
    let preferStayOnPrev = false;

    if (
      !editOp &&
      preserveTrailingSpaceSlideIndex !== undefined &&
      preserveTrailingSpaceSlideIndex >= group.startIndex &&
      preserveTrailingSpaceSlideIndex <= groupEndIndex
    ) {
      const pLocalIdx = preserveTrailingSpaceSlideIndex - group.startIndex;
      const pBody = group.slides[pLocalIdx]?.body ?? "";
      if (pBody.length > 0 && (pBody.endsWith(" ") || pBody.endsWith("\t"))) {
        preserveTrailingSpaceAtCursor = slideStarts[pLocalIdx] + pBody.length;
      }
    }

    if (isActiveGroup && editOp) {
      const localIdx = opSlideIndex - group.startIndex;
      const oldBody = group.slides[localIdx].body;
      const localStart = slideStarts[localIdx];
      const localEnd = localStart + oldBody.length;

      if (editOp.kind === "replaceBody") {
        const before = fullText.slice(0, localStart);
        let after = fullText.slice(localEnd);
        const nextBody = editOp.nextBody.replace(/\r\n/g, "\n");
        const localCursor = editOp.cursorOffset ?? nextBody.length;
        const isShrinking = nextBody.length < oldBody.length;

        if (localIdx < group.slides.length - 1) {
          const nextSep = group.slides[localIdx + 1].joinSeparator ?? " ";
          if (nextSep === " ") {
            if (
              after.startsWith(" ") &&
              (nextBody.endsWith(" ") || nextBody.endsWith("\t") || nextBody.endsWith("\n") || nextBody.length === 0)
            ) {
              // Tránh tạo dấu cách kép ("  ") khi người dùng gõ space / xóa về space / nhấn Enter / xóa trắng slide
              after = after.slice(1);
            } else if (
              nextBody.length > 0 &&
              !/\s$/.test(nextBody) &&
              after.length > 0 &&
              !/^\s/.test(after)
            ) {
              // Giữ ranh giới từ (" ") nếu slide trước vừa có khoảng trắng tạm ở cuối rồi gõ thêm chữ hoặc xóa space đó
              after = ` ${after}`;
            }
          }
        }

        nextFullText = before + nextBody + after;
        nextGlobalCursor = localStart + localCursor;

        // Nếu người dùng đang gõ hoặc xóa và con trỏ nằm ngay sau dấu cách cuối của slide hiện tại -> giữ dấu cách đó trên slide hiện tại
        if (
          localCursor === nextBody.length &&
          nextBody.length > 0 &&
          (nextBody.endsWith(" ") || nextBody.endsWith("\t"))
        ) {
          preserveTrailingSpaceAtCursor = nextGlobalCursor;
        }
        if (isShrinking) {
          preferStayOnPrev = true;
        }
      } else if (mergeDirection === "forwardDelete") {
        const nextSlideBody = group.slides[localIdx + 1]?.body ?? "";
        const nextSlideStart = slideStarts[localIdx + 1];
        if (nextSlideBody === "") {
          // Slide sau đang trống -> xóa luôn dấu ngăn cách và slide trống
          nextFullText = fullText.slice(0, localEnd) + fullText.slice(nextSlideStart);
          nextGlobalCursor = localEnd;
        } else if (localEnd < fullText.length) {
          // Xóa đúng 1 ký tự ngay sau con trỏ (dấu \n nối dòng, dấu cách nối từ, hoặc ký tự đầu của slide sau)
          nextFullText = fullText.slice(0, localEnd) + fullText.slice(localEnd + 1);
          nextGlobalCursor = localEnd;
        } else {
          nextGlobalCursor = localEnd;
        }
        preferStayOnPrev = true;
      } else if (mergeDirection === "backspace") {
        const curSlideBody = group.slides[localIdx]?.body ?? "";
        if (localStart > 0) {
          if (curSlideBody === "") {
            // Slide hiện tại đang trống -> xóa sạch dấu ngăn cách trước nó để quay về cuối slide trước
            const prevEnd = slideStarts[localIdx - 1] + group.slides[localIdx - 1].body.length;
            nextFullText = fullText.slice(0, prevEnd) + fullText.slice(localStart);
            nextGlobalCursor = prevEnd;
          } else {
            // Xóa đúng 1 ký tự ngay trước vị trí 0 của slide hiện tại (\n hoặc dấu cách nối)
            nextFullText = fullText.slice(0, localStart - 1) + fullText.slice(localStart);
            nextGlobalCursor = localStart - 1;
          }
        } else {
          nextGlobalCursor = 0;
        }
        preferStayOnPrev = true;
      }
    }

    const { showHeading: headShowHeading } = resolveSlideVisibility(section, headSlide, group.startIndex);

    const headingTitleText = (headSlide.heading ?? section.title).trim();
    const leadingPrefix = showPartPrefix ? headSlide.bodyPrefix : undefined;

    const effectivePadding = resolveSectionSlidePadding(section, slidePadding);

    const reflowedChunks = reflowTextToChunks(nextFullText, {
      fontSize: section.style.fontSize,
      customFontSizePt: section.style.fontSizePt,
      customLineSpacingPt: section.style.lineSpacingPt,
      fontFamily: section.style.fontFamily,
      aspectRatio,
      firstSlideHasHeading: headShowHeading && Boolean(headingTitleText),
      nextSlidesHaveHeading: nextSlidesHaveHeading && Boolean(headingTitleText),
      leadingPrefix,
      preserveTrailingSpaceAtCursor,
      slidePadding: effectivePadding,
    });

    if (reflowedChunks.length > group.slides.length) didSplit = true;
    if (reflowedChunks.length < group.slides.length) didMerge = true;

    const outputGroupStart = finalSlides.length;

    reflowedChunks.forEach((chunk, chunkIdx) => {
      const existing = group.slides[chunkIdx];
      if (chunkIdx === 0) {
        finalSlides.push({
          ...headSlide,
          body: chunk.body,
          flowWithPrev: false,
          joinSeparator: undefined,
        });
      } else {
        finalSlides.push({
          id: existing?.id ?? nextUniqueSlideId(headSlide.id, chunkIdx + 1),
          partLabel: existing?.partLabel ?? headSlide.partLabel,
          heading: existing?.heading ?? headSlide.heading,
          showHeading: nextSlidesHaveHeading
            ? true
            : headSlide.showHeading !== undefined
              ? false
              : nextSlidesHaveHeading,
          body: chunk.body,
          showBody: true,
          backgroundImage: existing?.backgroundImage
            ? { ...existing.backgroundImage }
            : headSlide.backgroundImage
              ? { ...headSlide.backgroundImage }
              : undefined,
          transition: existing?.transition
            ? { ...existing.transition }
            : headSlide.transition
              ? { ...headSlide.transition }
              : undefined,
          flowWithPrev: true,
          joinSeparator: chunk.joinSeparator !== undefined ? chunk.joinSeparator : " ",
        });
      }
    });

    if (isActiveGroup && nextGlobalCursor !== null) {
      const mapped = mapGlobalCursorToChunk(reflowedChunks, nextGlobalCursor, preferStayOnPrev);
      targetSlideIndex = outputGroupStart + mapped.chunkIdx;
      targetCursorOffset = mapped.localOffset;
    } else if (!editOp && opSlideIndex >= group.startIndex && opSlideIndex <= groupEndIndex) {
      const localOffsetIdx = opSlideIndex - group.startIndex;
      targetSlideIndex = outputGroupStart + Math.min(localOffsetIdx, reflowedChunks.length - 1);
    }
  }

  return {
    slides: finalSlides,
    targetSlideIndex: Math.min(Math.max(0, targetSlideIndex), Math.max(0, finalSlides.length - 1)),
    targetCursorOffset,
    didSplit,
    didMerge,
  };
}

/** Ngắt cờ `flowWithPrev` tại các vị trí có slide đứng trước thay đổi sau khi sắp xếp lại thứ tự. */
function resetFlowBoundariesAfterReorder(
  original: EditableSlideItem[],
  moved: EditableSlideItem[],
): EditableSlideItem[] {
  const prevIdBefore = new Map<string, string | null>();
  original.forEach((item, idx) => {
    prevIdBefore.set(item.id, idx > 0 ? original[idx - 1].id : null);
  });

  return moved.map((slide, idx) => {
    if (idx === 0) {
      return { ...slide, flowWithPrev: false, joinSeparator: undefined };
    }
    const prevIdNow = moved[idx - 1].id;
    if (prevIdNow !== prevIdBefore.get(slide.id)) {
      return { ...slide, flowWithPrev: false, joinSeparator: undefined };
    }
    return slide;
  });
}

function reorderEditableSlides(
  slides: EditableSlideItem[],
  fromIndex: number,
  toIndex: number,
): EditableSlideItem[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= slides.length ||
    toIndex >= slides.length
  ) {
    return slides;
  }

  const moved = [...slides];
  const [picked] = moved.splice(fromIndex, 1);
  moved.splice(toIndex, 0, picked);

  return resetFlowBoundariesAfterReorder(slides, moved);
}

/**
 * Di chuyển đồng thời cả cụm nhiều slide đang chọn (giữ nguyên thứ tự tương đối bên trong cụm)
 * tới vị trí mục tiêu ứng với `overId` khi kéo thả một lần cả cụm.
 * Tự động ngắt cờ `flowWithPrev` tại các ranh giới có slide đứng trước thay đổi.
 */
export function reorderEditableSlideCluster(
  slides: EditableSlideItem[],
  selectedIds: ReadonlySet<string>,
  activeId: string,
  overId: string,
): EditableSlideItem[] {
  if (slides.length <= 1 || activeId === overId) return slides;

  const activeIndex = slides.findIndex((item) => item.id === activeId);
  const overIndex = slides.findIndex((item) => item.id === overId);
  if (activeIndex < 0 || overIndex < 0) return slides;

  // Nếu chỉ chọn 1 slide hoặc slide đang kéo không nằm trong cụm chọn -> kéo thả 1 slide như bình thường
  if (selectedIds.size <= 1 || !selectedIds.has(activeId)) {
    return reorderEditableSlides(slides, activeIndex, overIndex);
  }

  // Thả lên một slide khác cũng đang nằm trong cùng cụm chọn -> không xáo trộn cụm
  if (selectedIds.has(overId)) {
    return slides;
  }

  const cluster: EditableSlideItem[] = [];
  const remaining: EditableSlideItem[] = [];
  for (const slide of slides) {
    if (selectedIds.has(slide.id)) {
      cluster.push(slide);
    } else {
      remaining.push(slide);
    }
  }

  const overRemainingIndex = remaining.findIndex((item) => item.id === overId);
  if (overRemainingIndex < 0) return slides;

  // Kéo sang phải (activeIndex < overIndex) -> chèn sau mục tiêu; kéo sang trái -> chèn trước mục tiêu
  const insertIndex = activeIndex < overIndex ? overRemainingIndex + 1 : overRemainingIndex;
  const moved = [...remaining.slice(0, insertIndex), ...cluster, ...remaining.slice(insertIndex)];

  return resetFlowBoundariesAfterReorder(slides, moved);
}
