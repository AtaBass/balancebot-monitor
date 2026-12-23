import { expect, test } from '@jest/globals';
import { createDetector } from '../src/features/tracking/detector';
import { locate, rgbFrame } from '../src/features/tracking/silhouette';
import { observe, lossMs } from '../src/features/tracking/motion';

function scene(degrees = 0, x = 90, count = 2, half = 20) {
  const w = 180,
    h = 140;
  const pixels = new Uint32Array(w * h).fill(0xeeeeee);
  const angle = (degrees * Math.PI) / 180;
  for (let i = 0; i < pixels.length; i++) {
    const dx = (i % w) - x,
      dy = Math.floor(i / w) - 70;
    const u = dx * Math.cos(angle) + dy * Math.sin(angle),
      v = -dx * Math.sin(angle) + dy * Math.cos(angle);
    if (Math.abs(v) < half && Math.abs(u) < 26 - v * 0.12) pixels[i] = 0x181d22;
    if (
      (count >= 1 && Math.hypot(u + 19, v - half - 7) < 6) ||
      (count === 2 && Math.hypot(u - 18, v - half - 4) < 5)
    )
      pixels[i] = 0xf8ce27;
  }
  return rgbFrame(w, h, pixels);
}
test.each([0, 35, 85, 120, 170, 205, 270, 315])(
  'acquires a projected trapezoid at %i degrees after two frames',
  (angle) => {
    const detector = createDetector();
    const frame = scene(angle);
    expect(detector.detect(frame, 0)).toBeNull();
    const pose = detector.detect(frame, 100)!;
    expect(pose.x).toBeCloseTo(90, -1);
    expect(pose.wheels).toHaveLength(2);
    expect(pose.headingOffset).toBeNull();
  },
);
test('native and web samples produce the same mask and reject neutral gray', () => {
  const frame = rgbFrame(2, 1, [0xffc412, 0x808080]);
  expect(frame).toEqual(
    rgbFrame(2, 1, [255, 196, 18, 255, 128, 128, 128, 255], true),
  );
  expect(Array.from(frame.yellow!)).toEqual([1, 0]);
});
test('single wheel, foreshortening and no color distractors', () => {
  expect(locate(scene(76, 90, 1, 32), null, null)?.wheels).toHaveLength(1);
  expect(locate(scene(0, 90, 0), null, null)).toBeNull();
  expect(
    locate(
      rgbFrame(100, 100, new Uint32Array(10000).fill(0xffcf15)),
      null,
      null,
    ),
  ).toBeNull();
});
test('translation without calibration, manual front, rotation, loss and reacquisition', () => {
  const d = createDetector();
  d.detect(scene(), 0);
  const first = observe(null, d.detect(scene(), 100)!, 100);
  const second = observe(first, d.detect(scene(0, 100), 200)!, 200);
  expect(second.motion).toBe('moving');
  expect(second.scale).toBeNull();
  expect(d.front({ x: 140, y: 70 })).toBe(true);
  const third = observe(second, d.detect(scene(0, 110), 300)!, 300);
  expect(third.motion).toBe('moving-forward');
  const fourth = observe(third, d.detect(scene(0, 101), 400)!, 400);
  expect(fourth.motion).toBe('moving-backward');
  const rotation = observe(fourth, d.detect(scene(18, 101), 500)!, 500);
  expect(rotation.motion).toBe('turning-right');
  expect(d.detect(scene(0, 40), 600)).toBeNull();
  expect(d.detect(scene(0, 40), 600 + lossMs)).toBeNull();
  const reacquired = d.detect(scene(0, 40), 700 + lossMs)!;
  expect(reacquired.x).toBeCloseTo(40, 0);
  expect(reacquired.headingOffset).toBeNull();
  expect(observe(rotation, reacquired, 700 + lossMs).motion).toBe('unknown');
});
test('temporary wheel occlusion preserves position without inventing a turn', () => {
  const detector = createDetector();
  detector.detect(scene(), 0);
  const start = observe(null, detector.detect(scene(), 100)!, 100);
  const single = observe(start, detector.detect(scene(0, 90, 1), 250)!, 250);
  expect(single.motion).toBe('stationary');
  expect(single.turn).toBe(0);
  expect(detector.detect(scene(0, 90, 0), 450)?.wheels).toHaveLength(0);
  expect(detector.detect(scene(0, 90, 0), 250 + lossMs + 1)).toBeNull();
});
test('ambiguous robots wait for user selection and manual target has no presumed front', () => {
  const left = scene(0, 42),
    right = scene(0, 138);
  const both = {
    ...left,
    pixels: Uint8Array.from(left.pixels, (x, i) =>
      Math.min(x, right.pixels[i]!),
    ),
    yellow: Uint8Array.from(left.yellow!, (x, i) => x | right.yellow![i]!),
  };
  expect(locate(both, null, null)).toBeNull();
  const selected = locate(both, { x: 138, y: 70 }, null)!;
  expect(selected.x).toBeCloseTo(138, 0);
  expect(selected.headingOffset).toBeNull();
  expect(
    locate(scene(0, 90, 0), { x: 90, y: 70 }, null)?.headingOffset,
  ).toBeNull();
});
