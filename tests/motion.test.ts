import { expect, test } from '@jest/globals';
import { observe, calibrate, lossMs } from '../src/features/tracking/motion';
function square(y: number, angle = 0, r = 50) {
  return { x: 200, y, size: r * 2, angle, points: [] };
}
test('signed camera movement and accumulated travel require a known scale', () => {
  const start = observe(null, square(200), 0);
  expect(observe(start, square(150), 200).scale).toBeNull();
  const forward = observe(calibrate(start, 84), square(150), 200);
  expect(forward.motion).toBe('moving-forward');
  expect(forward.distance).toBeCloseTo(42);
  const back = observe(forward, square(200), 400);
  expect(back.motion).toBe('moving-backward');
  expect(back.distance).toBeCloseTo(84);
  expect(back.origin.y).toBe(back.pose.y);
});
test('heading wraps and gaps or scale changes invalidate measurements', () => {
  const start = calibrate(observe(null, square(120, Math.PI - 0.1), 0), 84);
  const turn = observe(start, square(120, -Math.PI + 0.1), 200);
  expect(turn.motion).toBe('turning-right');
  expect(turn.turn).toBeCloseTo(0.2);
  expect(observe(start, square(120, 0, 75), 200).scale).toBeNull();
  expect(observe(start, square(110), lossMs + 1).scale).toBeNull();
});
