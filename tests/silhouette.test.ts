import { expect, test } from '@jest/globals';
import { locate } from '../src/features/tracking/silhouette';
import { observe, calibrate } from '../src/features/tracking/motion';

function frame(x: number, y: number, angle = 0, span = 40) {
  const width = 180,
    height = 128,
    pixels = new Uint8Array(width * height).fill(222);
  for (let i = 0; i < pixels.length; i++) {
    const dx = (i % width) - x,
      dy = Math.floor(i / width) - y;
    if (
      Math.abs(Math.cos(angle) * dx + Math.sin(angle) * dy) < span / 2 &&
      Math.abs(-Math.sin(angle) * dx + Math.cos(angle) * dy) < 10
    )
      pixels[i] = 20;
  }
  return { pixels, width, height };
}
const center = { x: 90, y: 65 };
test('tap selects a dark body, rejects background, boundary and distant distractors', () => {
  const image = frame(90, 65);
  const pose = locate(image, center, null)!;
  expect(pose).toMatchObject({ ...center, size: 39 });
  expect(locate(image, { x: 10, y: 2 }, null)).toBeNull();
  expect(locate(frame(10, 65), { x: 10, y: 65 }, null)).toBeNull();
  expect(locate(frame(150, 65), pose, pose)).toBeNull();
  expect(locate(frame(90, 65, 0, 20), center, null)).toBeNull();
});
test('body width scales travel, heading stays continuous past a quarter turn', () => {
  let pose = locate(frame(90, 65), center, null)!;
  const initial = calibrate(observe(null, pose, 0), 195);
  pose = locate(frame(90, 55), pose, pose)!;
  const moved = observe(initial, pose, 150);
  expect(moved.distance).toBeCloseTo(50);
  expect(moved.motion).toBe('moving-forward');
  for (let step = 1; step <= 6; step++) {
    const angle = (step * Math.PI) / 6;
    pose = locate(frame(90, 55, angle), pose, pose)!;
    expect(pose.angle).toBeCloseTo(angle, 1);
  }
});
