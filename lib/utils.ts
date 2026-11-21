export { cn } from "cn";

/**
 * Tạo UUID v4 chuẩn RFC-4122 an toàn trên mọi môi trường, kể cả khi truy cập qua địa chỉ IP mạng LAN
 * bằng HTTP (`http://192.168.x.x:3000`) — nơi trình duyệt tắt `crypto.randomUUID()`.
 */
export function generateUuid(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    return cryptoObj.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  // Đặt bit version 4 và variant RFC-4122
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Chuẩn hóa chuỗi tiếng Việt: xóa khoảng trắng thừa và viết hoa chữ cái đầu mỗi từ. */
export function toTitleCaseVi(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\p{L}+/gu, (word) => {
      const lower = word.toLocaleLowerCase("vi-VN");
      return lower.charAt(0).toLocaleUpperCase("vi-VN") + lower.slice(1);
    });
}
