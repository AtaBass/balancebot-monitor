import type { RobotTelemetry } from '../../models/telemetry';

export const csvHeader =
  't_ms,seq,mod,kabul,dongu_us,ax_raw,ay_raw,az_raw,gx_raw,gy_raw,gz_raw,encR,encL,yR,yL,gyro,ax,az,gz,s,v,teta,tetad,psi,psid,egimG,uR,uL,uiR,uiL,nis,vbat';
const modes = [
  'KALIBRE',
  'HAZIR',
  'DENGE',
  'TEST',
  'KAPALI',
  'MOTOR TANIMA',
  'TUR',
];
const deg = 180 / Math.PI;

export function decodeRbt1(bytes: Uint8Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.byteLength < 12 || v.getUint32(0) !== 0x52425431) return null;
  const count = v.getUint16(4, true);
  if (!count || count > 10 || v.byteLength !== 12 + 108 * count) return null;
  const rows: number[][] = [];
  for (let i = 12; i < v.byteLength; i += 108) {
    const row = [
      v.getUint32(i, true),
      v.getUint32(i + 4, true),
      v.getUint8(i + 8),
      v.getUint8(i + 9),
      v.getUint16(i + 10, true),
    ];
    for (let k = 12; k < 24; k += 2) row.push(v.getInt16(i + k, true));
    for (let k = 24; k < 32; k += 4) row.push(v.getInt32(i + k, true));
    for (let k = 32; k < 108; k += 4) row.push(v.getFloat32(i + k, true));
    if (!row.every(Number.isFinite) || row[3]! > 1) return null;
    rows.push(row);
  }
  return { rows, dropped: v.getUint32(8, true) };
}

export class StreamStats {
  count = 0;
  gaps = 0;
  resets = 0;
  hz: number | null = null;
  private prev: number[] | undefined;
  private anchor: number[] | undefined;
  push(row: number[]) {
    const prev = this.prev;
    if (prev && row[1] === prev[1] && row[0] === prev[0]) return false;
    if (prev && (row[1]! <= prev[1]! || row[0]! < prev[0]!)) {
      this.resets++;
      this.anchor = undefined;
      this.hz = null;
    } else if (prev) this.gaps += row[1]! - prev[1]! - 1;
    this.anchor ??= row;
    const elapsed = row[0]! - this.anchor[0]!;
    if (elapsed >= 500) {
      this.hz = ((row[1]! - this.anchor[1]!) * 1000) / elapsed;
      this.anchor = row;
    }
    this.count++;
    this.prev = row;
    return true;
  }
}

// Keep HTTP diagnostics and replace only synchronous sample fields.
export function overlaySample(
  http: RobotTelemetry,
  r: readonly number[],
): RobotTelemetry {
  const s = http.status;
  if (
    !s ||
    s.version !== 1 ||
    http.tiltAngleDeg === null ||
    s.mode === 'GUVENLI' ||
    (http.timestamp !== null && r[0]! < http.timestamp)
  )
    return http;
  return fromRecord(r, http);
}

export function fromRecord(
  r: readonly number[],
  base: RobotTelemetry,
): RobotTelemetry {
  const s = base.status;
  if (!s) return base;
  return {
    ...base,
    timestamp: r[0]!,
    tiltAngleDeg: r[21]! * deg,
    status: {
      ...s,
      sequence: r[1]!,
      mode: modes[r[2]!] ?? String(r[2]),
      accepted: r[3] === 1,
      cycleUs: r[4]!,
      rawImu: r.slice(5, 11),
      encoders: r.slice(11, 13),
      measurements: r.slice(13, 19),
      pathM: r[19]!,
      speedMps: r[20]!,
      pitchRate: r[22]! * deg,
      yawDeg: r[23]! * deg,
      yawRate: r[24]! * deg,
      measuredPitch: r[25]! * deg,
      appliedV: r.slice(26, 28),
      requestedV: r.slice(28, 30),
      nis: r[30]!,
      batteryV: s.batteryMeasured && s.ads && r[31]! > 0 ? r[31]! : null,
    },
  };
}
