import JSZip from "jszip";

import type { SongPartKind } from "@/lib/pptmass-types";

/** Một phần lời (Phiên khúc / Điệp khúc / Coda) nhận dạng được từ tệp PowerPoint. */
export type ParsedSongPart = {
  kind: SongPartKind;
  label: string;
  lyrics: string;
  /** Các slide nguồn (đánh số từ 1) để người dùng biết phần này được suy ra từ đâu. */
  sourceSlides?: number[];
};

/** Kết quả tách bài hát từ tệp PowerPoint (.pptx) để điền vào biểu mẫu bài hát. */
export type ParsedSongFromPptx = {
  /** Tiêu đề gợi ý khi trang đầu chỉ có tên bài (và có thể có tác giả). */
  title?: string;
  /** Tác giả gợi ý khi tệp có dòng "Sáng tác: ...", "Tác giả: ...". */
  author?: string;
  parts: ParsedSongPart[];
  /** Tổng số slide trong tệp, kể cả slide không có chữ. */
  slideCount: number;
  /** Số slide có text mà bộ đọc đã nhận được. */
  textSlideCount?: number;
  /** Cảnh báo để người dùng duyệt lại khi tệp không có nhãn rõ ràng. */
  warnings?: string[];
  /** Mức tin cậy của kết quả tự động. */
  confidence?: "high" | "medium" | "low";
};

const AUTHOR_LINE_RE =
  /^(?:sáng\s*tác|nhạc(?:\s*(?:và|&)\s*lời)?|tác\s*giả|lời(?:\s*(?:và|&)\s*nhạc)?|tg)\s*[:\-–—]\s*(.+)$/i;

const CHORUS_HEADER_RE = /^(?:điệp\s*khúc|diep\s*khuc|đk|dk|chorus|refrain)\s*(\d+)?\s*[:.\-–—)]*\s*(.*)$/i;
const VERSE_HEADER_RE = /^(?:phiên\s*khúc|phien\s*khuc|verse)\s*(\d+)?\s*[:.\-–—)]*\s*(.*)$/i;
const BRIDGE_HEADER_RE = /^(?:coda|đoạn\s*chuyển|kết\s*bài|đoạn\s*kết|bridge|outro)\s*(\d+)?\s*[:.\-–—)]*\s*(.*)$/i;
const NUMBERED_VERSE_RE = /^(\d{1,2})\s*[.):\-–—]\s*(\p{L}.*)$/u;
const LOOSE_CHORUS_RE = /^(?:đk|d\.?k\.?|điệp\s*khúc|diep\s*khuc|chorus|refrain)\b\s*[:.\-–—)]?\s*(.*)$/iu;
const LOOSE_VERSE_RE = /^(?:pk|p\.?k\.?|phiên\s*khúc|phien\s*khuc|verse)\b\s*(\d+)?\s*[:.\-–—)]?\s*(.*)$/iu;
const LOOSE_BRIDGE_RE = /^(?:coda|đoạn\s*chuyển|kết\s*bài|đoạn\s*kết|bridge|outro)\b\s*[:.\-–—)]?\s*(.*)$/iu;
const MAX_PPTX_SLIDES = 120;

/** Giải mã các thực thể XML phổ biến trong XML trang chiếu PowerPoint. */
function decodeXmlEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&amp;/g, "&");
}

/** Tách một đoạn `<a:p>` thành các dòng văn bản, giữ chỗ ngắt dòng thủ công `<a:br/>`. */
function extractParagraphLines(paragraphXml: string): string[] {
  let text = "";
  for (const match of paragraphXml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>|<a:br\b[^>]*\/>/g)) {
    if (match[1] !== undefined) {
      text += decodeXmlEntities(match[1]);
    } else {
      text += "\n";
    }
  }
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Chuẩn hóa text xuất từ PowerPoint nhưng không phá xuống dòng lời bài hát. */
function normalizeImportedLine(value: string): string {
  return value
    .replace(/[\u00a0\u200b\ufeff]/g, " ")
    // Một số bộ in/xuất cũ biến "ĐK" thành "ÐK"; chuẩn hóa để nhận diện nhưng không sửa lời nói chung.
    .replace(/\bÐK\b/gi, "ĐK")
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** Đọc các dòng văn bản của một trang chiếu từ XML Open XML. */
function extractLinesFromSlideXml(xml: string): string[] {
  const lines: string[] = [];
  for (const match of xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)) {
    lines.push(...extractParagraphLines(match[1] ?? "").map(normalizeImportedLine).filter(Boolean));
  }
  return lines;
}

/** So sánh tên tệp trang chiếu theo số thứ tự để ghép đúng trình tự trang. */
function compareSlideFileName(a: string, b: string): number {
  const numA = Number.parseInt(a.match(/slide(\d+)\.xml$/)?.[1] ?? "0", 10);
  const numB = Number.parseInt(b.match(/slide(\d+)\.xml$/)?.[1] ?? "0", 10);
  return numA - numB;
}

/** Đổi Target trong relationships thành đường dẫn nội bộ chuẩn của ZIP PPTX. */
function resolvePptxTarget(target: string): string {
  const parts = ["ppt", ...target.replace(/^\//, "").split("/")];
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") resolved.pop();
    else resolved.push(part);
  }
  return resolved.join("/");
}

/** Lấy thứ tự slide thật từ presentation.xml thay vì phụ thuộc tên slide1.xml, slide2.xml. */
async function getOrderedSlideFiles(zip: JSZip): Promise<string[]> {
  const presentation = zip.files["ppt/presentation.xml"];
  const relationships = zip.files["ppt/_rels/presentation.xml.rels"];
  if (!presentation || !relationships) return [];

  const presentationXml = await presentation.async("string");
  const relationshipsXml = await relationships.async("string");
  const targets = new Map<string, string>();
  for (const match of relationshipsXml.matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"[^>]*\/?\s*>/g)) {
    const target = resolvePptxTarget(match[2]);
    if (/^ppt\/slides\/slide\d+\.xml$/.test(target)) targets.set(match[1], target);
  }

  const ordered: string[] = [];
  for (const match of presentationXml.matchAll(/<p:sldId\b[^>]*\br:id="([^"]+)"[^>]*\/?\s*>/g)) {
    const target = targets.get(match[1]);
    if (target && zip.files[target]) ordered.push(target);
  }
  return ordered;
}

/** Đọc văn bản từng trang từ dữ liệu tệp `.pptx` (định dạng Open XML, nén ZIP). */
export async function extractPptxSlidesLines(data: ArrayBuffer): Promise<string[][]> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error("Không mở được tệp PowerPoint. Vui lòng chọn tệp .pptx hợp lệ.");
  }

  const discoveredSlideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort(compareSlideFileName);
  const orderedSlideFiles = (await getOrderedSlideFiles(zip)).filter((name, index, all) => all.indexOf(name) === index);
  const slideFiles = orderedSlideFiles.length > 0 ? orderedSlideFiles : discoveredSlideFiles;

  if (slideFiles.length === 0) {
    throw new Error("Tệp không chứa trang chiếu PowerPoint hợp lệ (.pptx).");
  }
  if (slideFiles.length > MAX_PPTX_SLIDES) {
    throw new Error(`Tệp PowerPoint có ${slideFiles.length} slide (tối đa ${MAX_PPTX_SLIDES} slide mỗi lần nhập).`);
  }

  const slides: string[][] = [];
  for (const name of slideFiles) {
    const xml = await zip.files[name].async("string");
    const lines = extractLinesFromSlideXml(xml);
    // Giữ cả slide rỗng để số slide nguồn và cảnh báo không bị lệch.
    slides.push(lines);
  }
  return slides;
}

/** Nhận diện dòng mở đầu một phần lời (Phiên khúc/Điệp khúc/Coda) và tách phần lời nằm cùng dòng. */
function splitPartHeader(
  line: string,
): { kind: SongPartKind; label: string; remainder: string } | null {
  const chorus = CHORUS_HEADER_RE.exec(line);
  if (chorus) {
    const number = chorus[1]?.trim();
    return {
      kind: "chorus",
      label: number ? `Điệp khúc ${number}` : "Điệp khúc",
      remainder: (chorus[2] ?? "").trim(),
    };
  }

  const bridge = BRIDGE_HEADER_RE.exec(line);
  if (bridge) {
    return { kind: "bridge", label: "Coda", remainder: (bridge[2] ?? "").trim() };
  }

  const verse = VERSE_HEADER_RE.exec(line);
  if (verse) {
    const number = verse[1]?.trim();
    return {
      kind: "verse",
      label: number ? `Phiên khúc ${number}` : "",
      remainder: (verse[2] ?? "").trim(),
    };
  }

  const numbered = NUMBERED_VERSE_RE.exec(line);
  if (numbered) {
    return {
      kind: "verse",
      label: `Phiên khúc ${numbered[1]}`,
      remainder: numbered[2].trim(),
    };
  }

  const looseChorus = LOOSE_CHORUS_RE.exec(line);
  if (looseChorus) {
    return { kind: "chorus", label: "Điệp khúc", remainder: (looseChorus[1] ?? "").trim() };
  }

  const looseBridge = LOOSE_BRIDGE_RE.exec(line);
  if (looseBridge) {
    return { kind: "bridge", label: "Coda", remainder: (looseBridge[1] ?? "").trim() };
  }

  const looseVerse = LOOSE_VERSE_RE.exec(line);
  if (looseVerse) {
    const number = looseVerse[1]?.trim();
    return {
      kind: "verse",
      label: number ? `Phiên khúc ${number}` : "",
      remainder: (looseVerse[2] ?? "").trim(),
    };
  }

  return null;
}

/** Sinh nhãn phần lời tự động theo số phần cùng loại đã có (giống cách biểu mẫu đang đánh số). */
function nextPartLabel(kind: SongPartKind, counts: Record<SongPartKind, number>): string {
  if (kind === "verse") return `Phiên khúc ${counts.verse + 1}`;
  if (kind === "chorus") return counts.chorus === 0 ? "Điệp khúc" : `Điệp khúc ${counts.chorus + 1}`;
  return counts.bridge === 0 ? "Coda" : `Coda ${counts.bridge + 1}`;
}

/** Ghép các dòng lời thành một khối văn bản sạch (bỏ khoảng trắng thừa, gộp dòng trống dư). */
function joinLyricLines(lines: string[]): string {
  return lines
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Chuẩn hóa một khối lời để phát hiện phần trùng dù khác hoa/thường hoặc dấu câu. */
function normalizeForCompare(value: string): string {
  return value
    .normalize("NFC")
    .toLocaleLowerCase("vi-VN")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Ước lượng một dòng ngắn có thể là tên bài thay vì một dòng lời. */
function looksLikeTitle(line: string): boolean {
  const normalized = line.trim();
  if (!normalized || normalized.length > 100) return false;
  if (AUTHOR_LINE_RE.test(normalized) || splitPartHeader(normalized)) return false;
  if (/[,.;!?]/.test(normalized) && normalized.split(/\s+/).length > 8) return false;
  return normalized.length >= 3;
}

/** Chọn dòng tiêu đề ưu tiên viết hoa trong nhóm dòng đầu của slide mở đầu. */
function findTitleCandidate(lines: string[]): { title?: string; index: number } {
  const candidates = lines
    .map((line, index) => ({ line: line.trim(), index }))
    .filter(({ line }) => looksLikeTitle(line) && line.split(/\s+/).length <= 10);

  // Ưu tiên dòng viết hoa ngắn (thường là tiêu đề trong template chiếu), sau đó mới đến dòng đầu.
  const uppercase = candidates.find(({ line }) => {
    const letters = line.replace(/[^\p{L}]/gu, "");
    return letters.length >= 3 && letters === letters.toLocaleUpperCase("vi-VN");
  });
  const chosen = uppercase ?? candidates[0];
  return chosen ? { title: chosen.line, index: chosen.index } : { index: -1 };
}

/** Trích tác giả từ các nhãn phổ biến như `Sáng tác:` hoặc `Tác giả -`. */
function extractAuthorLine(line: string): string | null {
  const match = AUTHOR_LINE_RE.exec(line.trim());
  if (match?.[1]) return match[1].replace(/\s+/g, " ").trim();
  return null;
}

/** Tách văn bản các trang PowerPoint thành các phần lời Phiên khúc / Điệp khúc / Coda. */
export function parseSongFromPptxSlides(slides: string[][]): ParsedSongFromPptx {
  const cleanedSlides = slides
    .map((lines) => lines.map(normalizeImportedLine).filter(Boolean));

  const textSlides = cleanedSlides.filter((lines) => lines.length > 0);
  if (textSlides.length === 0) {
    throw new Error("Không tìm thấy lời bài hát trong tệp PowerPoint.");
  }

  const warnings: string[] = [];

  // 1. Tách dòng tác giả ra khỏi lời. Hỗ trợ cả cách ghi "Sáng tác - ...".
  let author: string | undefined;
  const withoutAuthor = cleanedSlides.map((lines) =>
    lines.flatMap((line) => {
      const candidate = extractAuthorLine(line);
      if (!candidate) return [line];
      if (!author) author = candidate;
      return [];
    }),
  );

  // 2. Tìm title ở phần đầu, không bắt buộc phải có slide cover riêng.
  let title: string | undefined;
  let lyricSlides = withoutAuthor;
  const firstSlideIndex = withoutAuthor.findIndex((lines) => lines.length > 0);
  const firstSlide = firstSlideIndex >= 0 ? withoutAuthor[firstSlideIndex] ?? [] : [];
  const firstLooksLikeHeader = firstSlide.some((line) => splitPartHeader(line) !== null);
  const titleCandidate = findTitleCandidate(firstSlide);
  if (textSlides.length >= 2 && !firstLooksLikeHeader && titleCandidate.index >= 0 && firstSlide.length <= 6) {
    title = titleCandidate.title;
    if (!author) {
      const authorCandidate = firstSlide.find((line, index) => index !== titleCandidate.index && line.length <= 80);
      if (authorCandidate && !splitPartHeader(authorCandidate)) author = authorCandidate.replace(/\s+/g, " ").trim();
    }
    lyricSlides = withoutAuthor.map((lines, index) =>
      index === firstSlideIndex ? lines.filter((_, lineIndex) => lineIndex !== titleCandidate.index) : lines,
    );
  }

  const hasAnyHeader = lyricSlides.some((lines) =>
    lines.some((line) => splitPartHeader(line) !== null),
  );
  // Không có nhãn phần: ranh giới slide là tín hiệu an toàn hơn việc nối tất cả thành một khối.
  const splitEachSlide = !hasAnyHeader && textSlides.length > 1;
  if (!hasAnyHeader && textSlides.length > 1) {
    warnings.push("Tệp không ghi rõ Phiên khúc/Điệp khúc; hệ thống tạm tách theo từng slide. Hãy soát lại trước khi áp dụng.");
  }
  if (!author) warnings.push("Chưa nhận diện được tác giả; bạn có thể bổ sung sau.");
  if (!title) warnings.push("Chưa nhận diện chắc chắn tên bài; hệ thống sẽ dùng tên tệp nếu bạn chưa nhập.");

  const blocks: { kind: SongPartKind; label: string; lines: string[]; sourceSlides: number[] }[] = [];
  const counts: Record<SongPartKind, number> = { verse: 0, chorus: 0, bridge: 0 };
  let cursor: (typeof blocks)[number] | null = null;

  for (const [slideIndex, lines] of lyricSlides.entries()) {
    if (lines.length === 0) continue;
    const hasHeaderInSlide = lines.some((line) => splitPartHeader(line) !== null);
    if (splitEachSlide && !hasHeaderInSlide) cursor = null;

    for (const line of lines) {
      const header = splitPartHeader(line);
      if (header) {
        if (cursor && cursor.lines.length === 0) {
          cursor.kind = header.kind;
          cursor.label = header.label || nextPartLabel(header.kind, counts);
          counts[header.kind] += 1;
          cursor.sourceSlides.push(slideIndex + 1);
          if (header.remainder) cursor.lines.push(header.remainder);
          continue;
        }
        const label = header.label || nextPartLabel(header.kind, counts);
        cursor = {
          kind: header.kind,
          label,
          lines: header.remainder ? [header.remainder] : [],
          sourceSlides: [slideIndex + 1],
        };
        blocks.push(cursor);
        counts[header.kind] += 1;
        continue;
      }

      if (!cursor) {
        cursor = {
          kind: "verse",
          label: nextPartLabel("verse", counts),
          lines: [],
          sourceSlides: [slideIndex + 1],
        };
        blocks.push(cursor);
        counts.verse += 1;
      }
      if (!cursor.sourceSlides.includes(slideIndex + 1)) cursor.sourceSlides.push(slideIndex + 1);
      cursor.lines.push(line);
    }
  }

  const parts: ParsedSongPart[] = [];
  const seenLyrics = new Map<string, ParsedSongPart>();
  for (const block of blocks) {
    const lyrics = joinLyricLines(block.lines);
    if (!lyrics) continue;
    const key = normalizeForCompare(lyrics);
    const duplicate = key ? seenLyrics.get(key) : undefined;
    if (duplicate) {
      duplicate.sourceSlides = Array.from(new Set([...(duplicate.sourceSlides ?? []), ...block.sourceSlides])).sort(
        (a, b) => a - b,
      );
      warnings.push(`Đã gộp phần lời trùng ở slide ${block.sourceSlides.join(", ")} để tránh lặp dữ liệu.`);
      continue;
    }
    const part = { kind: block.kind, label: block.label, lyrics, sourceSlides: block.sourceSlides };
    parts.push(part);
    if (key) seenLyrics.set(key, part);
  }

  if (parts.length === 0) {
    throw new Error("Không tìm thấy lời bài hát trong tệp PowerPoint.");
  }

  const confidence: ParsedSongFromPptx["confidence"] =
    warnings.length >= 3 ? "low" : warnings.length > 1 || !hasAnyHeader ? "medium" : "high";

  return {
    title,
    author,
    parts,
    slideCount: cleanedSlides.length,
    textSlideCount: textSlides.length,
    warnings,
    confidence,
  };
}

/** Đọc tệp `.pptx` và tách lời bài hát thành các phần sẵn sàng điền vào biểu mẫu bài hát. */
export async function parseSongFromPptxFile(data: ArrayBuffer): Promise<ParsedSongFromPptx> {
  const slides = await extractPptxSlidesLines(data);
  return parseSongFromPptxSlides(slides);
}