import assert from "node:assert/strict";
import test from "node:test";

import {
  buildLibraryImageUrl,
  extractLibraryImageIdFromUrl,
  normalizeImageVisibility,
  sanitizeImageDisplayName,
} from "../lib/library-images.ts";
import { buildR2PresignedGetUrl } from "../lib/r2-storage.ts";

test("normalizeImageVisibility chỉ chấp nhận public, còn lại ép về private", () => {
  assert.equal(normalizeImageVisibility("public"), "public");
  assert.equal(normalizeImageVisibility("private"), "private");
  assert.equal(normalizeImageVisibility("PUBLIC"), "private");
  assert.equal(normalizeImageVisibility(undefined), "private");
});

test("sanitizeImageDisplayName giữ tiếng Việt có dấu và loại ký tự đường dẫn nguy hiểm", () => {
  assert.equal(sanitizeImageDisplayName("Ảnh Đức Mẹ Lộ Đức.jpg"), "Ảnh Đức Mẹ Lộ Đức.jpg");
  assert.equal(sanitizeImageDisplayName("../../evil/ten:anh?.png"), "ten anh .png".replace(" .png", " .png").replace(/\s+/g, " "));
  assert.equal(sanitizeImageDisplayName("   ", "Mac dinh"), "Mac dinh");
});

test("buildLibraryImageUrl và extractLibraryImageIdFromUrl khớp nhau cho cả đường dẫn tương đối và tuyệt đối", () => {
  const id = "550e8400-e29b-41d4-a716-446655440000";
  const url = buildLibraryImageUrl(id);
  assert.equal(url, `/api/images/${id}`);
  assert.equal(extractLibraryImageIdFromUrl(url), id);
  assert.equal(extractLibraryImageIdFromUrl(`https://pptmass.vn/api/images/${id.toUpperCase()}?v=1`), id);
  assert.equal(extractLibraryImageIdFromUrl("https://pub-xxx.r2.dev/users/abc/test.jpg"), null);
});

test("buildR2PresignedGetUrl tạo URL ký AWS SigV4 có X-Amz-Signature và thời hạn hợp lệ", () => {
  const signed = buildR2PresignedGetUrl({
    config: {
      accountId: "acc123",
      accessKeyId: "AKIA_TEST",
      secretAccessKey: "SECRET_TEST",
      bucketName: "pptmass",
      publicBaseUrl: "https://pub-test.r2.dev",
      endpointHost: "acc123.r2.cloudflarestorage.com",
    },
    objectPath: "users/u1/library/18122026-abc.jpg",
    expiresInSeconds: 300,
    now: new Date("2026-12-18T00:00:00.000Z"),
  });

  assert.ok(signed, "Phải tạo được presigned URL");
  const parsed = new URL(signed);
  assert.equal(parsed.origin, "https://acc123.r2.cloudflarestorage.com");
  assert.equal(parsed.pathname, "/pptmass/users/u1/library/18122026-abc.jpg");
  assert.equal(parsed.searchParams.get("X-Amz-Algorithm"), "AWS4-HMAC-SHA256");
  assert.equal(parsed.searchParams.get("X-Amz-Expires"), "300");
  assert.equal(parsed.searchParams.get("X-Amz-SignedHeaders"), "host");
  assert.match(parsed.searchParams.get("X-Amz-Signature") ?? "", /^[0-9a-f]{64}$/);
});
