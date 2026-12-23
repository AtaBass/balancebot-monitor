import { locate, type Frame } from './silhouette';
import { lossMs, type Pose, type Point } from './motion';

// Require repeated evidence for automatic acquisition. Never bridge a lost
// track with a long displacement or reuse the previous scale or front.
export function createDetector() {
  let candidate: Pose | null = null,
    previous: Pose | null = null;
  let last = -Infinity;
  let confirmedAt = 0,
    manual = false;
  function clear() {
    manual = false;
    candidate = null;
    previous = null;
    last = -Infinity;
  }
  function front(point: Point) {
    if (!previous || !previous.axisReliable) return false;
    const dx = point.x - previous.x,
      dy = point.y - previous.y;
    if (Math.hypot(dx, dy) < previous.size * 0.12) return false;
    previous = {
      ...previous,
      headingOffset: Math.atan2(dx, -dy) - previous.angle,
    };
    return true;
  }
  function detect(frame: Frame, at: number, target: Point | null = null) {
    if (target || at - last > lossMs) clear();
    const found = locate(frame, target, previous);
    if (!found) {
      candidate = null;
      return null;
    }
    if (
      !previous &&
      !target &&
      (!candidate ||
        at - last > 600 ||
        Math.hypot(candidate.x - found.x, candidate.y - found.y) >
          found.size * 0.45 ||
        Math.abs(candidate.size / found.size - 1) > 0.3)
    ) {
      candidate = found;
      last = at;
      return null;
    }
    if (target) manual = true;
    if (found.wheels?.length || target) confirmedAt = at;
    // Limit drift onto unrelated dark objects after wheel occlusion.
    if (!found.wheels?.length && !manual && at - confirmedAt > lossMs)
      return null;
    previous = found;
    last = at;
    candidate = null;
    return found;
  }
  return { clear, detect, front };
}
