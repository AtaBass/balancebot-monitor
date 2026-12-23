import { expect, test } from '@jest/globals';
import { groundPlane, project, measure } from '../src/features/tracking/ground';
import type { Pose } from '../src/features/tracking/motion';

// Independent pinhole fixture. Far edge spans 100 px, near edge 200 px.
function view(x: number, y: number) {
  const z = 2 - y / 300;
  return { x: 120 + (x - 100) / z, y: 20 + (y * 0.6) / z };
}
const corners = [view(0, 0), view(200, 0), view(200, 300), view(0, 300)];
const ground = groundPlane(corners, 200, 300)!;
function robot(x: number, y: number, angle = 0): Pose {
  const wheels = [-15, 15].map((k) => {
    const p = view(x + k * Math.cos(angle), y + k * Math.sin(angle));
    return { x: p.x, y: p.y - 6, bottom: p.y };
  });
  return { x: 120, y: 50, wheels, points: [], size: 40, angle };
}
test('perspective calibration maps the interior and rejects invalid or exterior points', () => {
  expect(project(ground, view(45, 150))!.x).toBeCloseTo(45);
  expect(project(ground, view(45, 150))!.y).toBeCloseTo(150);
  expect(project(ground, view(-10, 0))).toBeNull();
  expect(groundPlane([...corners].reverse(), 200, 300)).toBeNull();
  expect(
    groundPlane([...corners.slice(0, 3), corners[1]!], 200, 300),
  ).toBeNull();
  expect(groundPlane(corners, 0, 300)).toBeNull();
});
test('100 cm forward and 50 cm back gives 150 cm travel and 50 cm displacement', () => {
  const start = measure(ground, robot(100, 240), 0, null);
  const next = measure(ground, robot(100, 140), 1000, start)!;
  const back = measure(ground, robot(100, 190), 1500, next)!;
  expect(back.distance).toBeCloseTo(150);
  expect(back.offset).toBeCloseTo(50);
  expect(back.speed).toBeCloseTo(100);
  expect(back.seconds).toBeCloseTo(1.5);
  expect(back.path).toHaveLength(3);
  expect(measure(ground, robot(100, 191), 1600, back)!.distance).toBeCloseTo(
    150,
  );
  expect(measure(ground, robot(100, 200), 3500, back)!.distance).toBe(0);
  expect(measure(ground, robot(5, 160), 1700, back)).toBeNull();
  expect(
    measure(ground, { ...robot(100, 190), wheels: [] }, 1700, back),
  ).toBeNull();
});
test('turn in place through 90 degrees with changing wheel order adds no travel', () => {
  let trip = measure(ground, robot(100, 150), 0, null);
  for (let i = 1; i <= 6; i++) {
    const pose = robot(100, 150, (-i * Math.PI) / 12);
    if (i % 2) pose.wheels!.reverse();
    trip = measure(ground, pose, i * 100, trip);
  }
  expect(trip!.turn).toBeCloseTo(90);
  expect(trip!.distance).toBe(0);
});
