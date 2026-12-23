import { limits } from '../../models/balance';
import { parseRobotStatus } from './robotStatus';

// Alternate forward/backward. Smooth acceleration into the fall and slow reset.
export function fallAt(ms: number) {
  const sign = Math.floor(ms / 12000) % 2 === 0 ? 1 : -1;
  const seconds = (ms % 12000) / 1000;
  const returning = seconds >= 8;
  const duration = returning ? 3 : 5;
  const phase = Math.min(
    1,
    Math.max(0, (seconds - (returning ? 8 : 1)) / duration),
  );
  const angle = 45 * (1 - Math.cos(Math.PI * phase));
  const pitch = sign * (returning ? 90 - angle : angle);
  const rate =
    (sign * (returning ? -1 : 1) * 45 * Math.PI * Math.sin(Math.PI * phase)) /
    duration;
  const tilted = Math.abs(pitch) > limits.tilted;
  return parseRobotStatus({
    t: ms,
    mod: tilted || returning ? 'HAZIR' : 'DENGE',
    yatik: Number(tilted),
    z: [0, 0, pitch, rate, 0, 0],
  })!;
}
