import type { RobotTelemetry } from './telemetry';

// Provisional display thresholds only. Neither test criteria nor motor commands.
export const limits = { caution: 10, loss: 25, outwardRate: 15, tilted: 35 };
export type Balance = 'unknown' | 'stable' | 'warning' | 'loss' | 'tilted';
export function balanceOf(data: RobotTelemetry | null): Balance {
  const s = data?.status;
  if (s?.tilted === true) return 'tilted';
  const pitch = s?.measuredPitch ?? data?.tiltAngleDeg;
  if (pitch == null || !Number.isFinite(pitch)) return 'unknown';
  const angle = Math.abs(pitch);
  if (angle > limits.tilted) return 'loss';
  if (s?.mode !== 'DENGE') return 'unknown';
  if (angle >= limits.loss) return 'loss';
  const outward = Math.sign(pitch) * (s.pitchRate ?? 0);
  if (angle >= limits.caution || outward >= limits.outwardRate)
    return 'warning';
  return 'stable';
}

export interface BalanceEvent {
  at: number;
  robotMs: number | null;
  pitch: number | null;
  state: 'loss' | 'tilted';
}
export function balanceEvents() {
  let last: Balance = 'unknown';
  return (data: RobotTelemetry, at: number): BalanceEvent | null => {
    const state = balanceOf(data);
    const pitch = data.status?.measuredPitch ?? data.tiltAngleDeg;
    // Re-arm only after the body has returned below the loss band.
    if (
      state !== 'tilted' &&
      pitch != null &&
      Math.abs(pitch) < limits.loss - 2
    )
      last = 'unknown';
    if (state !== 'loss' && state !== 'tilted') return null;
    if (last === state || last === 'tilted') return null;
    last = state;
    return {
      at,
      robotMs: data.clock === 'uptime' ? data.timestamp : null,
      pitch,
      state,
    };
  };
}
