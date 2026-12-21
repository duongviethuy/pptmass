import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";

import {
  assertValidObjectPath,
  buildStorageObjectKey,
  isStrictOwnerObjectPath,
} from "../lib/storage/provider.ts";
import {
  IMAGE_PROFILES,
  ImageValidationError,
  validateAndCompressImage,
} from "../lib/image-processor.ts";
import {
  deleteDirectoryFromR2StorageDetailed,
  listR2FilesDetailed,
} from "../lib/r2-storage.ts";

test("assertValidObjectPath từ chối traversal, backslash, control chars và chấp nhận tiếng Việt", () => {
  assert.equal(assertValidObjectPath("").valid, false);
  assert.equal(assertValidObjectPath("/users/1/a.jpg").valid, false);
  assert.equal(assertValidObjectPath("users/1/../2/a.jpg").valid, false);
  assert.equal(assertValidObjectPath("users/1/%2e%2e/2/a.jpg").valid, false);
  assert.equal(assertValidObjectPath("users\\1\\a.jpg").valid, false);
  assert.equal(assertValidObjectPath("users/1/a\u0000.jpg").valid, false);

  const ok = assertValidObjectPath("users/abc-123/songs/Thánh Ca Mùa Vọng.pdf");
  assert.equal(ok.valid, true);
});

test("isStrictOwnerObjectPath chỉ chấp nhận đường dẫn đúng namespace owner", () => {
  assert.equal(isStrictOwnerObjectPath("users/u1/slides/s1/a.jpg", "u1"), true);
  assert.equal(isStrictOwnerObjectPath("users/u2/slides/s1/a.jpg", "u1"), false);
  assert.equal(isStrictOwnerObjectPath("users/u1/../u2/a.jpg", "u1"), false);
});

test("buildStorageObjectKey phân biệt rõ 3 thành phần provider/bucket/path", () => {
  const k1 = buildStorageObjectKey({ provider: "r2", bucket: "b1", objectPath: "users/u1/a.jpg" });
  const k2 = buildStorageObjectKey({ provider: "supabase", bucket: "mass-images", objectPath: "users/u1/a.jpg" });
  const k3 = buildStorageObjectKey({ provider: "r2", bucket: "b2", objectPath: "users/u1/a.jpg" });
  assert.notEqual(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(k2, k3);
});

test("IMAGE_PROFILES giữ đúng trần dung lượng và kích thước cho từng loại tài sản", () => {
  assert.equal(IMAGE_PROFILES.avatar.maxWidth, 512);
  assert.equal(IMAGE_PROFILES.avatar.maxHeight, 512);
  assert.equal(IMAGE_PROFILES.avatar.maxBytes, 200 * 1024);
  assert.equal(IMAGE_PROFILES["transparent-asset"].preserveTransparency, true);
  assert.equal(IMAGE_PROFILES.photo.maxWidth, 1920);
  assert.equal(IMAGE_PROFILES.photo.maxHeight, 1080);
});

test("validateAndCompressImage bảo toàn alpha cho ảnh PNG trong suốt", async () => {
  const transparentPng = await sharp({
    create: { width: 400, height: 400, channels: 4, background: { r: 220, g: 38, b: 38, alpha: 0.4 } },
  })
    .png()
    .toBuffer();

  const res = await validateAndCompressImage(transparentPng, { profile: "transparent-asset" });
  assert.equal(res.hasTransparency, true);
  assert.ok(res.format === "png" || res.format === "webp");
  assert.ok(res.compressedBytes <= IMAGE_PROFILES["transparent-asset"].maxBytes);
});

test("validateAndCompressImage từ chối ảnh động GIF nhiều khung hình", async () => {
  const width = 32;
  const frameHeight = 32;
  const raw = Buffer.alloc(width * frameHeight * 2 * 4);
  for (let i = 0; i < width * frameHeight; i += 1) {
    raw[i * 4] = 255;
    raw[i * 4 + 3] = 255;
  }
  for (let i = width * frameHeight; i < width * frameHeight * 2; i += 1) {
    raw[i * 4 + 2] = 255;
    raw[i * 4 + 3] = 255;
  }
  const stacked = await sharp(raw, {
    raw: { width, height: frameHeight * 2, channels: 4, pageHeight: frameHeight },
  })
    .gif({ delay: [100, 100], loop: 0 })
    .toBuffer();

  const meta = await sharp(stacked, { animated: true }).metadata();
  assert.ok((meta.pages ?? 1) > 1, "Fixture GIF phải có >= 2 khung hình");

  await assert.rejects(
    () => validateAndCompressImage(stacked, { profile: "photo" }),
    (err) => err instanceof ImageValidationError && err.code === "ANIMATED_NOT_SUPPORTED",
  );
});

test("validateAndCompressImage ép buộc avatar JPEG khi allowWebpFallback=false", async () => {
  const img = await sharp({
    create: { width: 800, height: 800, channels: 3, background: { r: 120, g: 90, b: 200 } },
  })
    .png()
    .toBuffer();

  const res = await validateAndCompressImage(img, { profile: "avatar", allowWebpFallback: false });
  assert.equal(res.format, "jpeg");
  assert.equal(res.extension, "jpg");
  assert.equal(res.contentType, "image/jpeg");
  assert.ok(res.width <= 512 && res.height <= 512);
  assert.ok(res.compressedBytes <= IMAGE_PROFILES.avatar.maxBytes);
});

test("listR2FilesDetailed và deleteDirectoryFromR2StorageDetailed fail-closed khi thiếu cấu hình", async () => {
  const prev = process.env.R2_ACCOUNT_ID;
  delete process.env.R2_ACCOUNT_ID;
  try {
    const listed = await listR2FilesDetailed("users/test-id");
    assert.equal(listed.complete, false);
    assert.ok(listed.error);

    const del = await deleteDirectoryFromR2StorageDetailed("users/test-id");
    assert.equal(del.complete, false);
    assert.equal(del.deleted.length, 0);
  } finally {
    if (prev !== undefined) process.env.R2_ACCOUNT_ID = prev;
  }
});

test("listR2FilesDetailed báo complete=false khi IsTruncated=true nhưng thiếu token, XML lỗi, hoặc lặp token", async () => {
  const savedEnv = {
    R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
  };
  const savedFetch = globalThis.fetch;

  process.env.R2_ACCOUNT_ID = "acc123";
  process.env.R2_ACCESS_KEY_ID = "key123";
  process.env.R2_SECRET_ACCESS_KEY = "sec123";
  process.env.R2_BUCKET_NAME = "bucket123";

  try {
    // Case 1: IsTruncated=true không có NextContinuationToken
    globalThis.fetch = async () =>
      new Response(
        `<ListBucketResult><IsTruncated>true</IsTruncated><Contents><Key>users/u1/a.jpg</Key><Size>10</Size></Contents></ListBucketResult>`,
        { status: 200 },
      );
    const missingToken = await listR2FilesDetailed("users/u1");
    assert.equal(missingToken.complete, false);
    assert.match(missingToken.error ?? "", /NextContinuationToken/);

    // Case 2: XML không hợp lệ
    globalThis.fetch = async () => new Response("<html>error</html>", { status: 200 });
    const badXml = await listR2FilesDetailed("users/u1");
    assert.equal(badXml.complete, false);
    assert.match(badXml.error ?? "", /ListBucketResult/);

    // Case 3: Vòng lặp continuation token
    globalThis.fetch = async () =>
      new Response(
        `<ListBucketResult><IsTruncated>true</IsTruncated><NextContinuationToken>loop-tok</NextContinuationToken></ListBucketResult>`,
        { status: 200 },
      );
    const loopRes = await listR2FilesDetailed("users/u1");
    assert.equal(loopRes.complete, false);
    assert.match(loopRes.error ?? "", /vòng lặp/);

    // Case 4: HTTP 403
    globalThis.fetch = async () => new Response("Forbidden", { status: 403 });
    const httpErr = await listR2FilesDetailed("users/u1");
    assert.equal(httpErr.complete, false);
    assert.match(httpErr.error ?? "", /HTTP 403/);
  } finally {
    globalThis.fetch = savedFetch;
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("assertValidObjectPath từ chối double-encoded traversal và encoded backslash", () => {
  assert.equal(assertValidObjectPath("users/u1/%5c/a.jpg").valid, false);
  assert.equal(assertValidObjectPath("users/u1/..%2fsecret.jpg").valid, false);
  assert.equal(assertValidObjectPath("users/u1/./a.jpg").valid, false);
  assert.equal(assertValidObjectPath("users/u1/a//b.jpg").valid, false);
  assert.equal(assertValidObjectPath("users/u1/%ZZ.jpg").valid, false);
  assert.equal(assertValidObjectPath("users/u1/bản-nhạc mùa chay.pdf").valid, true);
});
