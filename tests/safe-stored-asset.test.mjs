import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

const { fetchStoredAsset, isAllowedStoredAssetUrl } = await import("../lib/safe-stored-asset.ts");
const originalFetch = globalThis.fetch;
const config = {
  bunnyCdnBaseUrl: "https://cdn.example.test/pptmass",
  supabaseUrl: "https://project.example.test",
};

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("chỉ chấp nhận URL HTTPS trong đúng base path đã cấu hình", () => {
  assert.equal(isAllowedStoredAssetUrl("https://cdn.example.test/pptmass/user/image.jpg", config), true);
  assert.equal(isAllowedStoredAssetUrl("https://cdn.example.test/pptmass-evil/user/image.jpg", config), false);
  assert.equal(isAllowedStoredAssetUrl("https://cdn.example.test.evil/pptmass/image.jpg", config), false);
  assert.equal(isAllowedStoredAssetUrl("https://cdn.example.test/pptmass/%2e%2e/private.jpg", config), false);
  assert.equal(isAllowedStoredAssetUrl("https://cdn.example.test/pptmass/a%2fb.jpg", config), false);
  assert.equal(isAllowedStoredAssetUrl("http://cdn.example.test/pptmass/image.jpg", config), false);
  assert.equal(isAllowedStoredAssetUrl("https://user:pass@cdn.example.test/pptmass/image.jpg", config), false);
  assert.equal(isAllowedStoredAssetUrl("https://cdn.example.test/pptmass/image.jpg#fragment", config), false);
});

test("chỉ cho phép URL ảnh công khai trong bucket mass-images Supabase", () => {
  assert.equal(
    isAllowedStoredAssetUrl(
      "https://project.example.test/storage/v1/object/public/mass-images/user/image.jpg",
      config,
    ),
    true,
  );
  assert.equal(
    isAllowedStoredAssetUrl("https://project.example.test/storage/v1/object/public/other/image.jpg", config),
    false,
  );
});

test("không gọi fetch với URL ngoài allowlist", async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response("image", { headers: { "content-type": "image/jpeg" } });
  };

  const result = await fetchStoredAsset(
    "http://127.0.0.1/admin",
    config,
    { maxBytes: 100, allowedContentTypes: new Set(["image/jpeg"]) },
  );
  assert.equal(result, null);
  assert.equal(called, false);
});

test("không theo redirect và yêu cầu MIME cho phép", async () => {
  let requestOptions;
  globalThis.fetch = async (_url, options) => {
    requestOptions = options;
    return new Response(null, { status: 302, headers: { location: "http://127.0.0.1/" } });
  };

  const result = await fetchStoredAsset(
    "https://cdn.example.test/pptmass/user/image.jpg",
    config,
    { maxBytes: 100, allowedContentTypes: new Set(["image/jpeg"]) },
  );
  assert.equal(result, null);
  assert.equal(requestOptions.redirect, "manual");

  globalThis.fetch = async () => new Response("not an image", { headers: { "content-type": "text/html" } });
  const wrongMime = await fetchStoredAsset(
    "https://cdn.example.test/pptmass/user/image.jpg",
    config,
    { maxBytes: 100, allowedContentTypes: new Set(["image/jpeg"]) },
  );
  assert.equal(wrongMime, null);
});

test("không trả buffer vượt giới hạn byte khai báo hoặc thực tế", async () => {
  globalThis.fetch = async () =>
    new Response(new Uint8Array(12), { headers: { "content-type": "image/jpeg", "content-length": "12" } });

  const result = await fetchStoredAsset(
    "https://cdn.example.test/pptmass/user/image.jpg",
    config,
    { maxBytes: 10, allowedContentTypes: new Set(["image/jpeg"]) },
  );
  assert.equal(result, null);

  globalThis.fetch = async () => new Response(new Uint8Array(12), { headers: { "content-type": "image/jpeg" } });
  const oversizedBody = await fetchStoredAsset(
    "https://cdn.example.test/pptmass/user/image.jpg",
    config,
    { maxBytes: 10, allowedContentTypes: new Set(["image/jpeg"]) },
  );
  assert.equal(oversizedBody, null);
});
