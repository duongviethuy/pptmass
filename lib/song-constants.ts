import type { SongPartKind } from "@/lib/pptmass-types";

/** Danh sách phân loại phần lễ chuẩn dùng chung cho Tạo/Sửa bài hát, Thư viện bài hát và Modal chọn bài hát. */
export const SONG_CATEGORIES = [
  "Nhập lễ",
  "Đáp ca",
  "Alleluia",
  "Dâng lễ",
  "Hiệp lễ",
  "Kết lễ",
  "Chầu Thánh Thể",
] as const;

export const SONG_CATEGORY_FILTERS = ["Tất cả", ...SONG_CATEGORIES] as const;

export const SONG_TOPIC_OPTIONS = [
  "Đức Mẹ",
  "Thánh Giuse",
  "Các Thánh",
  "Chúa Giêsu",
  "Lòng Chúa Thương Xót",
  "Mùa Vọng",
  "Mùa Giáng Sinh",
  "Mùa Chay",
  "Mùa Phục Sinh",
  "Thường Niên",
  "Cầu cho Tín hữu qua đời",
  "Khác",
] as const;

export const SONG_PART_KIND_OPTIONS: {
  value: SongPartKind;
  label: string;
  defaultLabel: string;
  dotClass: string;
  activeClass: string;
  badgeClass: string;
}[] = [
  {
    value: "verse",
    label: "Phiên khúc",
    defaultLabel: "Phiên khúc",
    dotClass: "bg-sky-500",
    activeClass: "border-sky-200/80 bg-sky-50 text-sky-800 shadow-xs",
    badgeClass: "bg-sky-100 text-sky-700",
  },
  {
    value: "chorus",
    label: "Điệp khúc",
    defaultLabel: "Điệp khúc",
    dotClass: "bg-rose-500",
    activeClass: "border-rose-200/80 bg-rose-50 text-rose-800 shadow-xs",
    badgeClass: "bg-rose-100 text-rose-700",
  },
  {
    value: "bridge",
    label: "Coda / Kết",
    defaultLabel: "Coda",
    dotClass: "bg-amber-500",
    activeClass: "border-amber-200/80 bg-amber-50 text-amber-800 shadow-xs",
    badgeClass: "bg-amber-100 text-amber-700",
  },
];

export const SONG_PART_KIND_META = Object.fromEntries(
  SONG_PART_KIND_OPTIONS.map((item) => [item.value, item]),
) as Record<SongPartKind, (typeof SONG_PART_KIND_OPTIONS)[number]>;
