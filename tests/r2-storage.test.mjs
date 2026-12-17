import assert from "node:assert/strict";
import { test } from "node:test";

const {
  buildR2SignedRequest,
  extractR2ObjectPathFromUrl,
  getR2StorageConfig,
} = await import("../lib/r2-storage.ts");
const { isAllowedStoredAssetUrl } = await import("../lib/safe-stored-asset.ts");

const mockEnv = {
  R2_ACCOUNT_ID: "80e7ae88218cab6086ad36bb429d58e7",
  R2_ACCESS_KEY_ID: "test-access-key",
  R2_SECRET_ACCESS_KEY: "test-secret-key",
  R2_BUCKET_NAME: "pptmass",
  R2_PUBLIC_BASE_URL: "https://pub-60631db8f58d4d4babfb5642f4571a83.r2.dev/",
};

test("getR2StorageConfig trả về null khi thiếu biến và chuẩn hóa đúng khi đủ 5 biến", () => {
  assert.equal(getR2StorageConfig({}), null);
  assert.equal(getR2StorageConfig({ ...mockEnv, R2_SECRET_ACCESS_KEY: "" }), null);

  const config = getR2StorageConfig(mockEnv);
  assert.ok(config);
  assert.equal(config.bucketName, "pptmass");
  assert.equal(config.publicBaseUrl, "https://pub-60631db8f58d4d4babfb5642f4571a83.r2.dev");
  assert.equal(config.endpointHost, "80e7ae88218cab6086ad36bb429d58e7.r2.cloudflarestorage.com");
});

test("buildR2SignedRequest tạo chữ ký AWS4-HMAC-SHA256 hợp lệ và sắp xếp query chuẩn", () => {
  const config = getR2StorageConfig(mockEnv);
  assert.ok(config);

  const signed = buildR2SignedRequest({
    config,
    method: "GET",
    query: { prefix: "mass-images/user 1/", "list-type": "2" },
    now: new Date("2026-12-17T16:00:00.000Z"),
  });

  assert.equal(
    signed.url,
    "https://80e7ae88218cab6086ad36bb429d58e7.r2.cloudflarestorage.com/pptmass?list-type=2&prefix=mass-images%2Fuser%201%2F",
  );
  assert.equal(signed.headers["x-amz-date"], "20261217T160000Z");
  assert.match(
    signed.headers.Authorization,
    /^AWS4-HMAC-SHA256 Credential=test-access-key\/20261217\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
  );
});

test("extractR2ObjectPathFromUrl chỉ trích xuất đúng domain R2_PUBLIC_BASE_URL và chặn path traversal", () => {
  assert.equal(
    extractR2ObjectPathFromUrl(
      "https://pub-60631db8f58d4d4babfb5642f4571a83.r2.dev/mass-images/u1/anh%20le.jpg",
      mockEnv,
    ),
    "mass-images/u1/anh le.jpg",
  );
  assert.equal(
    extractR2ObjectPathFromUrl("https://evil.example.com/mass-images/u1/a.jpg", mockEnv),
    null,
  );
  assert.equal(
    extractR2ObjectPathFromUrl("https://pub-60631db8f58d4d4babfb5642f4571a83.r2.dev/../secret.jpg", mockEnv),
    "secret.jpg",
  );
});

test("isAllowedStoredAssetUrl chấp nhận R2 public URL đã cấu hình và chặn domain lạ", () => {
  const assetConfig = {
    r2PublicBaseUrl: "https://pub-60631db8f58d4d4babfb5642f4571a83.r2.dev",
  };
  assert.equal(
    isAllowedStoredAssetUrl("https://pub-60631db8f58d4d4babfb5642f4571a83.r2.dev/mass-images/u1/a.jpg", assetConfig),
    true,
  );
  assert.equal(isAllowedStoredAssetUrl("https://other.r2.dev/mass-images/u1/a.jpg", assetConfig), false);
});
