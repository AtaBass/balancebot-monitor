import { Matrix3, Vector2 } from 'three';
import { lossMs, type Point, type Pose } from './motion';

export type Ground = {
  corners: Point[];
  width: number;
  length: number;
  toUnit: Matrix3;
  toImage: Matrix3;
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mean = (a: Point, b: Point) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

// A, B, C, D are clockwise in image coordinates (positive y down).
export function groundPlane(
  corners: Point[],
  width: number,
  length: number,
): Ground | null {
  if (
    corners.length !== 4 ||
    ![width, length].every((v) => Number.isFinite(v) && v > 0)
  )
    return null;
  for (let i = 0; i < 4; i++) {
    const p = corners[i]!,
      q = corners[(i + 1) % 4]!,
      r = corners[(i + 2) % 4]!;
    const cross = (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x);
    if (
      !Number.isFinite(cross) ||
      distance(p, q) < 8 ||
      cross < Math.max(100, 0.12 * distance(p, q) * distance(q, r))
    )
      return null;
  }
  const [a, b, c, d] = corners as [Point, Point, Point, Point];
  const u = b.x - c.x,
    v = d.x - c.x,
    s = b.y - c.y,
    t = d.y - c.y;
  const dx = a.x - b.x + c.x - d.x,
    dy = a.y - b.y + c.y - d.y;
  const g = (dx * t - dy * v) / (u * t - v * s),
    h = (dy * u - dx * s) / (u * t - v * s);
  // Construct unit square -> camera projection, then invert once per calibration.
  const toUnit = new Matrix3().set(
    b.x - a.x + g * b.x,
    d.x - a.x + h * d.x,
    a.x,
    b.y - a.y + g * b.y,
    d.y - a.y + h * d.y,
    a.y,
    g,
    h,
    1,
  );
  if (Math.abs(toUnit.determinant()) < 1e-6) return null;
  return {
    corners,
    width,
    length,
    toImage: toUnit.clone(),
    toUnit: toUnit.invert(),
  };
}
export function project(ground: Ground, p: Point): Point | null {
  const e = ground.toUnit.elements;
  const w = e[2] * p.x + e[5] * p.y + e[8];
  if (w <= 1e-8) return null;
  const q = new Vector2(p.x, p.y).applyMatrix3(ground.toUnit).divideScalar(w);
  if (
    ![q.x, q.y].every((n) => Number.isFinite(n) && n >= -1e-6 && n <= 1.000001)
  )
    return null;
  return { x: q.x * ground.width, y: q.y * ground.length };
}
type Sample = { image: Point; world: Point; at: number; angle: number };
export type Journey = {
  origin: Point;
  last: Sample;
  anchor: Sample;
  path: Point[];
  distance: number;
  offset: number;
  speed: number;
  seconds: number;
  turn: number;
};
export function measure(
  ground: Ground,
  pose: Pose,
  at: number,
  old: Journey | null,
): Journey | null {
  const [left, right] = pose.wheels ?? [];
  // Approximate contact by the lower edge of each visible wheel. Do not
  // substitute the elevated body centroid, or average before projection.
  if (!left || !right || left.bottom == null || right.bottom == null)
    return null;
  const a = { x: left.x, y: left.bottom },
    b = { x: right.x, y: right.bottom };
  const p = project(ground, a),
    q = project(ground, b);
  if (!p || !q || distance(p, q) < 1e-5) return null;
  const world = mean(p, q);
  const image = new Vector2(world.x / ground.width, world.y / ground.length);
  const reverse = ground.toImage,
    e = reverse.elements;
  const w = e[2] * image.x + e[5] * image.y + e[8];
  image.applyMatrix3(reverse).divideScalar(w);
  const sample = { world, image, at, angle: Math.atan2(q.y - p.y, q.x - p.x) };
  if (!old || at - old.last.at > lossMs || at <= old.last.at)
    return {
      origin: world,
      last: sample,
      anchor: sample,
      path: [image],
      distance: 0,
      offset: 0,
      speed: 0,
      seconds: 0,
      turn: 0,
    };
  // Use the time since the last accepted position, excluding stationary dwell.
  const anchor =
    distance(old.anchor.image, old.last.image) < 0.5
      ? { ...old.anchor, at: old.last.at }
      : old.anchor;
  const dt = (at - anchor.at) / 1000;
  const moved =
    distance(old.anchor.image, image) > Math.max(1.5, pose.size * 0.025);
  const step = moved ? distance(old.anchor.world, world) : 0;
  // Wheel order can reverse. Unwrap an unoriented axle modulo pi.
  const delta = old.last.angle - sample.angle;
  const angle = Math.atan2(Math.sin(2 * delta), Math.cos(2 * delta)) / 2;
  return {
    ...old,
    last: sample,
    anchor: moved ? sample : anchor,
    path: moved ? [...old.path.slice(-239), image] : old.path,
    distance: old.distance + step,
    offset: moved ? distance(old.origin, world) : old.offset,
    speed: moved ? step / dt : 0,
    seconds: old.seconds + (moved ? dt : 0),
    turn: old.turn + (angle * 180) / Math.PI,
  };
}
