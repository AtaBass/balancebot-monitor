import type { Point, Pose } from '../tracking/motion';
import type { Frame } from '../tracking/silhouette';

export type Region = { a: Point; b: Point };
export type Marker = 'target' | 'dock' | 'parcel';
export type Course = Partial<Record<Marker, Region>>;
export type Parcel = 'visible' | 'missing' | 'unselected';
export const inside = (p: Point, r: Region) =>
  p.x >= Math.min(r.a.x, r.b.x) &&
  p.x <= Math.max(r.a.x, r.b.x) &&
  p.y >= Math.min(r.a.y, r.b.y) &&
  p.y <= Math.max(r.a.y, r.b.y);
export function overlaps(a: Region, b: Region) {
  return (
    Math.max(a.a.x, a.b.x) >= Math.min(b.a.x, b.b.x) &&
    Math.min(a.a.x, a.b.x) <= Math.max(b.a.x, b.b.x) &&
    Math.max(a.a.y, a.b.y) >= Math.min(b.a.y, b.b.y) &&
    Math.min(a.a.y, a.b.y) <= Math.max(b.a.y, b.b.y)
  );
}
// A small RGB template follows the body rather than a fixed screen position.
// Reject patches that cannot be distinguished from the surrounding surface.
function patch(frame: Frame, center: Point, w: number, h: number) {
  const values: number[] = [];
  if (!frame.rgb) return null;
  for (let y = -2; y <= 2; y++)
    for (let x = -2; x <= 2; x++) {
      const u = Math.round(center.x + (w * x) / 5),
        v = Math.round(center.y + (h * y) / 5);
      if (u < 0 || u >= frame.width || v < 0 || v >= frame.height) return null;
      const c = frame.rgb[v * frame.width + u]!;
      values.push(c >> 16, (c >> 8) & 255, c & 255);
    }
  return values;
}
const diff = (a: number[], b: number[]) =>
  a.reduce((sum, v, i) => sum + Math.abs(v - b[i]!), 0) / a.length;
export function parcelTemplate(frame: Frame, pose: Pose, r: Region) {
  const center = { x: (r.a.x + r.b.x) / 2, y: (r.a.y + r.b.y) / 2 };
  const w = Math.abs(r.b.x - r.a.x),
    h = Math.abs(r.b.y - r.a.y);
  if (
    Math.min(w, h) < 5 ||
    Math.max(w, h) > pose.size ||
    Math.hypot(center.x - pose.x, center.y - pose.y) > pose.size
  )
    return null;
  const reference = patch(frame, center, w, h);
  if (!reference) return null;
  const contrasts = [
    [w, 0],
    [-w, 0],
    [0, h],
    [0, -h],
  ]
    .map(([x, y]) => patch(frame, { x: center.x + x!, y: center.y + y! }, w, h))
    .filter((p) => p && diff(p, reference) > 35);
  if (contrasts.length < 2) return null;
  return {
    reference,
    w,
    h,
    center,
    size: pose.size,
    dx: center.x - pose.x,
    dy: center.y - pose.y,
  };
}
export type Template = NonNullable<ReturnType<typeof parcelTemplate>>;
export function parcelState(
  frame: Frame,
  pose: Pose,
  template: Template | null,
): Parcel {
  if (!template) return 'unselected';
  const scale = pose.size / template.size;
  const x = pose.x + template.dx * scale,
    y = pose.y + template.dy * scale;
  const w = template.w * scale,
    h = template.h * scale;
  for (const dx of [0, -0.25, 0.25])
    for (const dy of [0, -0.25, 0.25]) {
      const candidate = patch(frame, { x: x + w * dx, y: y + h * dy }, w, h);
      if (candidate && diff(candidate, template.reference) < 32)
        return 'visible';
    }
  return 'missing';
}
