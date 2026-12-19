import type { Song } from "@/lib/pptmass-types";

export const songLibrary: Song[] = [
  {
    id: "song-di-ve-nha-chua",
    title: "Đi Về Nhà Chúa",
    author: "Thái Nguyên",
    categories: ["Nhập lễ"],
    topics: ["Thường Niên"],
    tags: ["Nhập lễ", "Mùa thường niên"],
    createdAt: "2023-08-12T08:00:00Z",
    updatedAt: "12/08/2023",
    createdByName: "Ban Truyền thông Long Thọ",
    updatedByName: "Ban Truyền thông Long Thọ",
    parts: [
      {
        id: "verse-1",
        kind: "verse",
        label: "Phiên khúc 1",
        lyrics: "Đi về nhà Chúa bao năm cách xa nhan Ngài.\nĐi về nhà Chúa tâm tư sướng vui ngợp trời.\nĐi về nhà Chúa bao nhiêu mến thương đầy vơi.",
      },
      {
        id: "chorus",
        kind: "chorus",
        label: "Điệp khúc",
        lyrics: "Hân hoan, hân hoan vào thánh điện Ngài.\nDâng lên, dâng lên một bài ca mới.\nTôn vinh Thiên Chúa đất trời, tạo hóa muôn loài.",
      },
    ],
  },
  {
    id: "song-tien-dang-len",
    title: "Tiến Dâng Lên",
    categories: ["Dâng lễ"],
    topics: ["Thường Niên"],
    tags: ["Dâng lễ"],
    createdAt: "2023-08-04T08:00:00Z",
    updatedAt: "04/08/2023",
    createdByName: "Ban Truyền thông Long Thọ",
    updatedByName: "Ban Truyền thông Long Thọ",
    parts: [],
  },
  {
    id: "song-cho-con-vung-tin",
    title: "Cho Con Vững Tin",
    categories: ["Hiệp lễ"],
    topics: ["Thường Niên"],
    tags: ["Hiệp lễ"],
    createdAt: "2023-08-09T08:00:00Z",
    updatedAt: "09/08/2023",
    createdByName: "Ban Truyền thông Long Thọ",
    updatedByName: "Ban Truyền thông Long Thọ",
    parts: [],
  },
];
