/** Chuẩn hóa lời bài hát thành một chuỗi liên tục, không giữ xuống dòng hoặc khoảng trắng dư. */
export function normalizeSongLyrics(value: string): string {
  return value.replace(/[\s\u200b\ufeff]+/gu, " ").trim();
}