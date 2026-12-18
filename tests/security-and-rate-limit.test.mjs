import assert from "node:assert/strict";
import test from "node:test";

import {
  detectImageMagicSignature,
  ImageValidationError,
  validateAndCompressImage,
} from "../lib/image-processor.ts";
import { checkRateLimit } from "../lib/rate-limit.ts";

test("detectImageMagicSignature nhận diện đúng JPEG, PNG, GIF, WebP và AVIF từ magic bytes", () => {
  const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  assert.equal(detectImageMagicSignature(jpegBuf), "jpeg");

  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
  assert.equal(detectImageMagicSignature(pngBuf), "png");

  const gifBuf = Buffer.from("GIF89a\x01\x00\x01\x00\x80\x00", "binary");
  assert.equal(detectImageMagicSignature(gifBuf), "gif");

  const webpBuf = Buffer.from("RIFF\x24\x00\x00\x00WEBPVP8 ", "binary");
  assert.equal(detectImageMagicSignature(webpBuf), "webp");

  const avifBuf = Buffer.from([0x00, 0x00, 0x00, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66]);
  assert.equal(detectImageMagicSignature(avifBuf), "avif");
});

test("detectImageMagicSignature và validateAndCompressImage chặn tệp SVG/HTML/EXE giả mạo đuôi .jpg", async () => {
  const spoofedSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const spoofedHtml = Buffer.from("<!DOCTYPE html><html><body>XSS</body></html>");
  const spoofedExe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0, 0, 0, 0x04, 0, 0, 0]);

  assert.equal(detectImageMagicSignature(spoofedSvg), null);
  assert.equal(detectImageMagicSignature(spoofedHtml), null);
  assert.equal(detectImageMagicSignature(spoofedExe), null);

  await assert.rejects(
    () => validateAndCompressImage(spoofedSvg),
    (err) => err instanceof ImageValidationError && err.code === "UNSUPPORTED_FORMAT",
  );
});

test("checkRateLimit cho phép trong ngưỡng, chặn khi vượt ngưỡng và mở lại sau khi qua cửa sổ thời gian", () => {
  const key = `unit-test-rate-${Date.now()}`;
  const t0 = 1_000_000;

  const r1 = checkRateLimit(key, { limit: 3, windowMs: 10_000, now: t0 });
  const r2 = checkRateLimit(key, { limit: 3, windowMs: 10_000, now: t0 + 100 });
  const r3 = checkRateLimit(key, { limit: 3, windowMs: 10_000, now: t0 + 200 });
  const r4Blocked = checkRateLimit(key, { limit: 3, windowMs: 10_000, now: t0 + 300 });

  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 2);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, true);
  assert.equal(r3.remaining, 0);

  assert.equal(r4Blocked.allowed, false);
  assert.equal(r4Blocked.remaining, 0);
  assert.ok(r4Blocked.retryAfterSeconds >= 9);

  // Sau 10.1 giây, lượt đầu tiên hết hạn nên được phép trở lại
  const r5AfterWindow = checkRateLimit(key, { limit: 3, windowMs: 10_000, now: t0 + 10_050 });
  assert.equal(r5AfterWindow.allowed, true);
});
