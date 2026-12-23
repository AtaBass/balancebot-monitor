import type { MotionState } from '../../models/tracking';
export type Point = { x: number; y: number };
export const lossMs = 1250;
export type Pose = Point & {
  size: number;
  angle: number;
  points: Point[];
  wheels?: (Point & {
    bottom?: number;
    left?: number;
    right?: number;
    top?: number;
  })[];
  axisReliable?: boolean;
  headingOffset?: number | null | undefined;
};
export type Track = {
  pose: Pose;
  anchor: Pose;
  at: number;
  motion: MotionState;
  distance: number;
  origin: Pose;
  scale: number | null;
  turn: number;
};
export function observe(previous: Track | null, pose: Pose, at: number): Track {
  const initial: Track = {
    pose,
    at,
    anchor: pose,
    origin: pose,
    motion: 'unknown',
    scale: null,
    distance: 0,
    turn: 0,
  };
  if (!previous || at - previous.at > lossMs) return initial;
  const { anchor, scale } = previous;
  if (scale !== null && Math.abs(pose.size / previous.origin.size - 1) > 0.15)
    return initial;
  const dx = pose.x - anchor.x,
    dy = pose.y - anchor.y;
  const step = Math.hypot(dx, dy);
  const delta = pose.angle - anchor.angle;
  const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
  const moved = step > Math.max(1.5, pose.size * 0.045);
  const changedAxis =
    (pose.wheels?.length === 2) !== (anchor.wheels?.length === 2) ||
    pose.axisReliable === false ||
    anchor.axisReliable === false ||
    Math.abs(turn) > Math.PI / 3;
  const rotated = !changedAxis && Math.abs(turn) > Math.PI / 36;
  const heading = anchor.angle + (pose.headingOffset ?? 0);
  const forward = dx * Math.sin(heading) - dy * Math.cos(heading);
  const motion: MotionState = rotated
    ? turn > 0
      ? 'turning-right'
      : 'turning-left'
    : !moved
      ? 'stationary'
      : pose.headingOffset === null
        ? 'moving'
        : Math.abs(forward) < step * 0.55
          ? 'unknown'
          : forward > 0
            ? 'moving-forward'
            : 'moving-backward';
  return {
    ...previous,
    pose,
    at,
    motion,
    anchor:
      moved || rotated
        ? pose
        : changedAxis
          ? { ...pose, x: anchor.x, y: anchor.y }
          : anchor,
    distance: previous.distance + (moved && scale !== null ? step * scale : 0),
    turn: previous.turn + (!changedAxis && (rotated || moved) ? turn : 0),
  };
}
export function calibrate(track: Track, mm: number): Track {
  if (!Number.isFinite(mm) || mm <= 0) return track;
  return {
    ...track,
    anchor: track.pose,
    origin: track.pose,
    scale: mm / track.pose.size,
    distance: 0,
    turn: 0,
  };
}
