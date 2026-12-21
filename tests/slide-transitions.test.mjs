import assert from "node:assert/strict";
import test from "node:test";

import {
  buildPptxTransitionXml,
  clampTransitionDelayMs,
  clampTransitionDurationMs,
  getSlideTransitionAnimationProps,
  injectPptxTransitionXml,
  normalizeSlideTransition,
  resolveEffectiveSlideTransition,
} from "../lib/slide-transitions.ts";

test("normalizeSlideTransition trả undefined cho none và kẹp duration/delay đúng ngưỡng", () => {
  assert.equal(normalizeSlideTransition(undefined), undefined);
  assert.equal(normalizeSlideTransition({ type: "none", durationMs: 500, delayMs: 0 }), undefined);

  assert.deepEqual(normalizeSlideTransition({ type: "fade", durationMs: 50, delayMs: -100 }), {
    type: "fade",
    durationMs: 200,
    delayMs: 0,
  });

  assert.deepEqual(normalizeSlideTransition({ type: "zoom", durationMs: 9999, delayMs: 9999 }), {
    type: "zoom",
    durationMs: 2000,
    delayMs: 3000,
  });

  assert.deepEqual(
    normalizeSlideTransition({ type: "push", durationMs: 600, delayMs: 300, direction: "up" }),
    {
      type: "push",
      durationMs: 600,
      delayMs: 300,
      direction: "up",
    },
  );
});

test("clampTransitionDurationMs và clampTransitionDelayMs xử lý NaN và làm tròn bước 50ms", () => {
  assert.equal(clampTransitionDurationMs(Number.NaN), 500);
  assert.equal(clampTransitionDurationMs(440), 450);
  assert.equal(clampTransitionDelayMs(Number.POSITIVE_INFINITY), 0);
  assert.equal(clampTransitionDelayMs(1230), 1250);
});

test("resolveEffectiveSlideTransition luôn trả đủ trường mặc định cho UI", () => {
  assert.deepEqual(resolveEffectiveSlideTransition(undefined), {
    type: "none",
    durationMs: 500,
    delayMs: 0,
    direction: "left",
  });
});

test("getSlideTransitionAnimationProps sinh đúng class CSS, duration và delay", () => {
  assert.deepEqual(getSlideTransitionAnimationProps(undefined), { className: "" });

  const pushRight = getSlideTransitionAnimationProps({
    type: "push",
    durationMs: 700,
    delayMs: 200,
    direction: "right",
  });
  assert.equal(pushRight.className, "slide-transition-push-right");
  assert.equal(pushRight.style?.animationDuration, "700ms");
  assert.equal(pushRight.style?.animationDelay, "200ms");
  assert.equal(pushRight.style?.animationFillMode, "both");

  const fade = getSlideTransitionAnimationProps({ type: "fade", durationMs: 500, delayMs: 0 });
  assert.equal(fade.className, "slide-transition-fade");

  const zoom = getSlideTransitionAnimationProps({ type: "zoom", durationMs: 800, delayMs: 100 });
  assert.equal(zoom.className, "slide-transition-zoom");
});

test("buildPptxTransitionXml và injectPptxTransitionXml sinh chuẩn OpenXML đúng vị trí", () => {
  assert.equal(buildPptxTransitionXml({ type: "none", durationMs: 500, delayMs: 0 }), null);

  const fadeXml = buildPptxTransitionXml({ type: "fade", durationMs: 500, delayMs: 0 });
  assert.ok(fadeXml?.includes('p14:dur="500"'));
  assert.ok(fadeXml?.includes('spd="med"'));
  assert.ok(fadeXml?.includes("<p:fade/>"));

  const pushXml = buildPptxTransitionXml({ type: "push", durationMs: 300, delayMs: 0, direction: "down" });
  assert.ok(pushXml?.includes('spd="fast"'));
  assert.ok(pushXml?.includes('<p:push dir="d"/>'));

  const zoomXml = buildPptxTransitionXml({ type: "zoom", durationMs: 1200, delayMs: 0 });
  assert.ok(zoomXml?.includes('spd="slow"'));
  assert.ok(zoomXml?.includes('<p:zoom dir="in"/>'));

  // Chèn trước <p:timing> nếu có, và trước </p:sld> nếu không có
  const slideWithTiming = "<p:sld><p:cSld/><p:clrMapOvr/><p:timing/></p:sld>";
  const injectedTiming = injectPptxTransitionXml(slideWithTiming, { type: "fade", durationMs: 500, delayMs: 0 });
  assert.ok(injectedTiming.indexOf("<p:transition") < injectedTiming.indexOf("<p:timing"));

  const slidePlain = "<p:sld><p:cSld/><p:clrMapOvr/></p:sld>";
  const injectedPlain = injectPptxTransitionXml(slidePlain, { type: "zoom", durationMs: 600, delayMs: 0 });
  assert.ok(injectedPlain.endsWith("</p:transition></p:sld>"));
});
