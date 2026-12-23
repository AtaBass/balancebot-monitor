export interface RobotStatus {
  readonly version: 1 | 2;
  readonly measuredPitch: number | null;
  readonly measurements: readonly number[] | null;
  readonly reference: readonly number[] | null;
  readonly batteryMeasured: boolean | null;
  readonly maxCycleUs: number | null;
  readonly missed: number | null;
  readonly ads: boolean | null;
  readonly nis: number | null;
  readonly accepted: boolean | null;
  readonly stream: readonly number[] | null;
  readonly rawImu?: readonly number[];
  readonly sequence?: number;
  readonly mode: string | null;
  readonly reason: string | null;
  readonly posture: string | null;
  readonly warning: string | null;
  readonly charge: string | null;
  readonly gesture: string | null;
  readonly pathM: number | null;
  readonly speedMps: number | null;
  readonly pitchRate: number | null;
  readonly yawDeg: number | null;
  readonly yawRate: number | null;
  readonly rollDeg: number | null;
  readonly balanceMs: number | null;
  readonly falls: number | null;
  readonly cycleUs: number | null;
  readonly batteryV: number | null;
  readonly requestedSpeed: number | null;
  readonly requestedTurn: number | null;
  readonly tilted: boolean | null;
  readonly saturated: boolean | null;
  readonly imu: boolean | null;
  readonly charger: boolean | null;
  readonly gloveConnected: boolean | null;
  readonly appliedV: readonly number[] | null;
  readonly requestedV: readonly number[] | null;
  readonly encoders: readonly number[] | null;
  readonly acceleration: readonly number[] | null;
  readonly gyro: readonly number[] | null;
  readonly quaternion: readonly number[] | null;
  readonly encoderFaults: readonly boolean[] | null;
}

export interface RobotTelemetry {
  readonly checks?: Partial<
    Record<
      | 'boxDropped'
      | 'floorContact'
      | 'assisted'
      | 'autonomous'
      | 'docked'
      | 'wearable',
      boolean | null
    >
  >;
  readonly timestamp: number | null;
  readonly tiltAngleDeg: number | null;
  readonly charging: boolean | null;
  /** Legacy samples use Unix milliseconds. Robot API uses milliseconds since boot. */
  readonly clock?: 'uptime' | 'epoch';
  readonly status?: RobotStatus;
  readonly batteryLevelPercent?: number;
}
export type ConnectionStatus =
  'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';
export type TelemetrySource = 'simulation' | 'ble' | 'wifi';
export interface TelemetrySample {
  readonly data: RobotTelemetry;
  readonly source: TelemetrySource;
  /** Phone monotonic clock, never the robot timestamp. */
  readonly receivedAtMs: number;
}
export const TELEMETRY_INTERVAL_MS = 1000;
export const INTERRUPTION_THRESHOLD_MS = 2000;
export function isRobotTelemetry(value: unknown): value is RobotTelemetry {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.timestamp === 'number' &&
    Number.isFinite(v.timestamp) &&
    v.timestamp >= 0 &&
    typeof v.tiltAngleDeg === 'number' &&
    Number.isFinite(v.tiltAngleDeg) &&
    typeof v.charging === 'boolean' &&
    (v.batteryLevelPercent === undefined ||
      (typeof v.batteryLevelPercent === 'number' &&
        Number.isFinite(v.batteryLevelPercent) &&
        v.batteryLevelPercent >= 0 &&
        v.batteryLevelPercent <= 100))
  );
}
export type TelemetryFreshness = 'awaiting' | 'fresh' | 'interrupted';
/** Anchor to connection time until the first valid sample. Exactly 2 s is not >2 s. */
export function telemetryFreshness(
  nowMs: number,
  connectedAtMs: number,
  lastReceivedAtMs: number | null,
): TelemetryFreshness {
  if (nowMs - (lastReceivedAtMs ?? connectedAtMs) > INTERRUPTION_THRESHOLD_MS)
    return 'interrupted';
  return lastReceivedAtMs === null ? 'awaiting' : 'fresh';
}
