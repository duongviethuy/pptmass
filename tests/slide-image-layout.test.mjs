import assert from "node:assert/strict";
import { test } from "node:test";

const {
  fitSlideImagePositionToRatio,
  resizeSlideImageProportionally,
} = await import("../lib/slide-image-layout.ts");

test("khớp khung ảnh 4:3 trên slide 16:9 trùng đúng tỉ lệ gốc và giữ nguyên tâm", () => {
  const slideRatio = 16 / 9;
  const imageRatio = 4 / 3;
  const raw = { x: 30, y: 54, width: 40, height: 32 };

  const fitted = fitSlideImagePositionToRatio(raw, imageRatio, slideRatio);

  const renderedRatio = (fitted.width / fitted.height) * slideRatio;
  assert.ok(Math.abs(renderedRatio - imageRatio) < 1e-6);
  assert.ok(Math.abs(fitted.x + fitted.width / 2 - (raw.x + raw.width / 2)) < 1e-6);
  assert.ok(Math.abs(fitted.y + fitted.height / 2 - (raw.y + raw.height / 2)) < 1e-6);
  assert.equal(fitted.height, 32);
  assert.ok(Math.abs(fitted.width - 24) < 1e-6);
});

test("khớp ảnh dọc 9:16 trên slide 16:9 không vượt khung và giữ đúng tỉ lệ", () => {
  const slideRatio = 16 / 9;
  const imageRatio = 9 / 16;
  const raw = { x: 20, y: 10, width: 50, height: 60 };

  const fitted = fitSlideImagePositionToRatio(raw, imageRatio, slideRatio);

  const renderedRatio = (fitted.width / fitted.height) * slideRatio;
  assert.ok(Math.abs(renderedRatio - imageRatio) < 1e-6);
  assert.ok(fitted.x >= 0 && fitted.y >= 0);
  assert.ok(fitted.x + fitted.width <= 100 && fitted.y + fitted.height <= 100);
});

test("bỏ qua an toàn khi tỉ lệ không hợp lệ (<= 0 hoặc NaN)", () => {
  const raw = { x: 10, y: 20, width: 30, height: 25 };
  assert.deepEqual(fitSlideImagePositionToRatio(raw, 0, 16 / 9), raw);
  assert.deepEqual(fitSlideImagePositionToRatio(raw, Number.NaN, 16 / 9), raw);
  assert.deepEqual(fitSlideImagePositionToRatio(raw, 4 / 3, -1), raw);
});

test("kéo bất kỳ trong 4 góc đều giữ nguyên tỉ lệ và neo cố định góc đối diện", () => {
  const start = { x: 30, y: 20, width: 24, height: 32 }; // pctRatio = 0.75
  const startPctRatio = start.width / start.height;

  const se = resizeSlideImageProportionally(start, "se", 12, 4);
  assert.ok(Math.abs(se.width / se.height - startPctRatio) < 1e-6);
  assert.ok(Math.abs(se.x - start.x) < 1e-6);
  assert.ok(Math.abs(se.y - start.y) < 1e-6);

  const nw = resizeSlideImageProportionally(start, "nw", -6, -2);
  assert.ok(Math.abs(nw.width / nw.height - startPctRatio) < 1e-6);
  assert.ok(Math.abs(nw.x + nw.width - (start.x + start.width)) < 1e-6);
  assert.ok(Math.abs(nw.y + nw.height - (start.y + start.height)) < 1e-6);

  const ne = resizeSlideImageProportionally(start, "ne", 6, -4);
  assert.ok(Math.abs(ne.width / ne.height - startPctRatio) < 1e-6);
  assert.ok(Math.abs(ne.x - start.x) < 1e-6);
  assert.ok(Math.abs(ne.y + ne.height - (start.y + start.height)) < 1e-6);

  const sw = resizeSlideImageProportionally(start, "sw", -6, 8);
  assert.ok(Math.abs(sw.width / sw.height - startPctRatio) < 1e-6);
  assert.ok(Math.abs(sw.x + sw.width - (start.x + start.width)) < 1e-6);
  assert.ok(Math.abs(sw.y - start.y) < 1e-6);
});

test("kéo vượt biên slide hoặc thu quá nhỏ vẫn khóa tỉ lệ, không bóp méo", () => {
  const start = { x: 30, y: 20, width: 24, height: 32 };
  const startPctRatio = start.width / start.height;

  const oversized = resizeSlideImageProportionally(start, "se", 200, 200);
  assert.ok(oversized.x + oversized.width <= 100 + 1e-6);
  assert.ok(oversized.y + oversized.height <= 100 + 1e-6);
  assert.ok(Math.abs(oversized.width / oversized.height - startPctRatio) < 1e-6);

  const undersized = resizeSlideImageProportionally(start, "se", -200, -200);
  assert.ok(undersized.width >= 4 - 1e-6);
  assert.ok(undersized.height >= 4 - 1e-6);
  assert.ok(Math.abs(undersized.width / undersized.height - startPctRatio) < 1e-6);

  const invalidDelta = resizeSlideImageProportionally(start, "se", Number.NaN, 10);
  assert.deepEqual(invalidDelta, start);
});
