import assert from "node:assert/strict";
import test from "node:test";

import {
  clampAvatarCropOffset,
  clampAvatarZoom,
  computeAvatarBaseScale,
  computeAvatarSourceRect,
} from "../lib/avatar-crop.ts";

test("clampAvatarZoom kẹp giá trị hợp lệ và xử lý NaN/Infinity", () => {
  assert.equal(clampAvatarZoom(0.5), 1);
  assert.equal(clampAvatarZoom(1.75), 1.75);
  assert.equal(clampAvatarZoom(5), 3);
  assert.equal(clampAvatarZoom(Number.NaN), 1);
});

test("computeAvatarBaseScale luôn phủ kín khung vuông theo cạnh ngắn hơn", () => {
  // Ảnh ngang 1600x800 vào khung 280x280 -> cần scale theo chiều cao 280/800 = 0.35
  assert.equal(computeAvatarBaseScale(1600, 800, 280), 280 / 800);
  // Ảnh dọc 600x1200 vào khung 280x280 -> cần scale theo chiều rộng 280/600
  assert.equal(computeAvatarBaseScale(600, 1200, 280), 280 / 600);
});

test("clampAvatarCropOffset không cho kéo lệch gây hở viền", () => {
  // Ảnh ngang 1600x800, khung 280, zoom=1 -> displayed 560x280 -> maxOffsetX = 140, maxOffsetY = 0
  const clamped = clampAvatarCropOffset(500, -50, 1600, 800, 280, 1);
  assert.equal(clamped.offsetX, 140);
  assert.equal(clamped.offsetY, 0);

  // Kéo sang trái vượt giới hạn
  const clampedLeft = clampAvatarCropOffset(-999, 999, 1600, 800, 280, 1);
  assert.equal(clampedLeft.offsetX, -140);
  assert.equal(clampedLeft.offsetY, 0);
});

test("computeAvatarSourceRect cắt chính giữa và chính xác theo độ lệch & zoom", () => {
  // Ảnh ngang 1600x800, zoom=1, không dịch chuyển -> lấy hình vuông 800x800 ở giữa (sx=400, sy=0)
  const center = computeAvatarSourceRect(1600, 800, 280, 1, 0, 0);
  assert.deepEqual(center, { sx: 400, sy: 0, sw: 800, sh: 800 });

  // Kéo ảnh hết cỡ sang phải (+140px) -> lấy phần bên trái nhất của ảnh gốc (sx=0, sy=0)
  const leftEdge = computeAvatarSourceRect(1600, 800, 280, 1, 140, 0);
  assert.equal(Math.round(leftEdge.sx), 0);
  assert.equal(Math.round(leftEdge.sy), 0);
  assert.equal(Math.round(leftEdge.sw), 800);
  assert.equal(Math.round(leftEdge.sh), 800);

  // Zoom 2x ở giữa ảnh vuông 1000x1000 -> lấy 500x500 ở (250, 250)
  const zoomed = computeAvatarSourceRect(1000, 1000, 280, 2, 0, 0);
  assert.equal(Math.round(zoomed.sx), 250);
  assert.equal(Math.round(zoomed.sy), 250);
  assert.equal(Math.round(zoomed.sw), 500);
  assert.equal(Math.round(zoomed.sh), 500);
});
