import type {
  EditableSlideItem,
  MassSection,
  SlideAspectRatio,
  SlideBackgroundImage,
  SlidePadding,
  Song,
  SongPart,
} from "@/lib/pptmass-types";
import { formatSongPartPrefix, splitTextIntoSlideChunks } from "@/lib/slide-utils";
import { normalizeSongLyrics } from "@/lib/text-normalizer";
import { generateUuid } from "@/lib/utils";

/** Tạo danh sách `EditableSlideItem` từ một bài hát thư viện để chèn vào mục văn bản/kinh nguyện hiện tại. */
export function buildPresetSongTextSlides(params: {
  section: Extract<MassSection, { kind: "text" | "prayer" }>;
  song: Song;
  orderedParts?: SongPart[];
  aspectRatio: SlideAspectRatio;
  effectiveSlidePadding: SlidePadding;
  activeBgImage?: SlideBackgroundImage;
}): EditableSlideItem[] {
  const { section, song, orderedParts, aspectRatio, effectiveSlidePadding, activeBgImage } = params;
  const idPrefix = `${section.id}-sg-${generateUuid().slice(0, 6)}`;
  const songSlides: EditableSlideItem[] = [];
  const partsToInsert = orderedParts && orderedParts.length > 0 ? orderedParts : song.parts;

  partsToInsert.forEach((part, partIdx) => {
    const trimmedLyrics = normalizeSongLyrics(part.lyrics);
    if (!trimmedLyrics) return;
    const hasLeadingPrefix = /^((?:ĐK|DK|Coda|Kết)\s*\d*\s*[:.]|\d+\s*[:.)])/i.test(trimmedLyrics);
    const partPrefix = formatSongPartPrefix(part, song.parts);
    const fullPartText = hasLeadingPrefix ? trimmedLyrics : `${partPrefix} ${trimmedLyrics}`;
    const isFirstSongSlide = songSlides.length === 0;
    const chunks = splitTextIntoSlideChunks(
      fullPartText,
      section.style.fontSize,
      aspectRatio,
      isFirstSongSlide || Boolean(section.style.showTitleOnEverySlide),
      Boolean(section.style.showTitleOnEverySlide),
      section.style.fontSizePt,
      {
        preserveLineBreaks: true,
        fontFamily: section.style.fontFamily,
        customLineSpacingPt: section.style.lineSpacingPt,
        slidePadding: effectiveSlidePadding,
      },
    );

    chunks.forEach((body, chunkIdx) => {
      const isVeryFirst = songSlides.length === 0;
      songSlides.push({
        id: `${idPrefix}-${partIdx}-${chunkIdx}`,
        heading: song.title,
        showHeading: isVeryFirst ? true : Boolean(section.style.showTitleOnEverySlide),
        body,
        showBody: true,
        ...(activeBgImage ? { backgroundImage: { ...activeBgImage } } : {}),
        flowWithPrev: chunkIdx > 0,
        joinSeparator: chunkIdx > 0 ? " " : undefined,
      });
    });
  });

  if (songSlides.length === 0) {
    songSlides.push({
      id: `${idPrefix}-0`,
      heading: song.title,
      showHeading: true,
      body: "",
      showBody: true,
      ...(activeBgImage ? { backgroundImage: { ...activeBgImage } } : {}),
      flowWithPrev: false,
    });
  }

  return songSlides;
}
