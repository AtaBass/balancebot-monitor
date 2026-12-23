import { isRobotTelemetry, type RobotTelemetry } from '../../models/telemetry';

function object(x: unknown): Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
    ? (x as Record<string, unknown>)
    : {};
}
const num = (x: unknown) =>
  typeof x === 'number' && Number.isFinite(x) ? x : null;
const str = (x: unknown) => (typeof x === 'string' && x.trim() ? x : null);
const bool = (x: unknown) => (typeof x === 'boolean' ? x : null);
const flag = (x: unknown) => (x === 1 ? true : x === 0 ? false : null);
function vector(x: unknown, n: number): readonly number[] | null {
  return Array.isArray(x) && x.length === n && x.every((v) => num(v) !== null)
    ? x
    : null;
}
function uint(x: unknown, max = 0xffffffff) {
  const v = num(x);
  return v !== null && Number.isInteger(v) && v >= 0 && v <= max ? v : null;
}

// Recovery firmware can return only a mode. Reject malformed supplied fields.
// Unavailable sensors never inherit a value from the previous packet.
export function parseRobotStatus(input: unknown): RobotTelemetry | null {
  const p = object(input);
  const v2 = p.v === 2;
  if (!v2 && p.v !== undefined) return null;
  const z = vector(p.z, 6);
  const d = object(p.durus),
    e = object(p.enerji),
    g = object(p.eldiven),
    m = object(p.motor),
    s = object(p.sensor);
  const timestamp = uint(v2 ? p.t_ms : p.t);
  const tiltAngleDeg = num(v2 ? d.egim : z?.[2]);
  const settings = object(p.ayar);
  const batteryMeasured = flag(settings.akuOlc);
  if (
    v2
      ? timestamp === null || tiltAngleDeg === null
      : (p.z !== undefined && !z) ||
        (p.t !== undefined && timestamp === null) ||
        ((!z || timestamp === null) && !str(p.mod))
  )
    return null;
  const check = object(p.dogrulama);
  const charge = v2 ? str(e.sarj_durum) : null;
  const level = v2 ? uint(e.aku_yuzde, 100) : null;
  const gloveConnected = v2 ? bool(g.bagli) : null;
  const q = gloveConnected ? vector(g.q, 4) : null;
  return {
    ...(v2 && p.dogrulama
      ? {
          checks: {
            boxDropped: bool(check.kutu_dustu),
            floorContact: bool(check.govde_temasi),
            assisted: bool(check.mudahale),
            autonomous: bool(check.otonom),
            docked: bool(check.yanasti),
            wearable: bool(check.eldiven_komutu),
          },
        }
      : {}),
    timestamp,
    clock: 'uptime',
    tiltAngleDeg,
    charging:
      charge === 'SARJ_OLUYOR' || charge === 'SARJ' || charge === 'ŞARJ'
        ? true
        : charge === 'YOK' || charge === 'DOLU'
          ? false
          : null,
    ...(level === null ? {} : { batteryLevelPercent: level }),
    status: {
      version: v2 ? 2 : 1,
      mode: str(p.mod),
      measuredPitch: num(settings.egimG),
      measurements: vector(p.y, 6),
      reference: vector(p.ref, 2),
      batteryMeasured,
      maxCycleUs: uint(p.usmax),
      missed: uint(p.kacan),
      ads: flag(p.ads),
      nis: num(p.nis),
      accepted: flag(p.kabul),
      stream: vector(p.tel, 2),
      reason: str(p.sebep),
      pathM: num(v2 ? d.yol : z?.[0]),
      speedMps: num(v2 ? d.hiz : z?.[1]),
      pitchRate: num(v2 ? d.egim_hizi : z?.[3]),
      yawDeg: num(v2 ? d.yon : z?.[4]),
      yawRate: num(v2 ? d.yon_hizi : z?.[5]),
      tilted:
        v2 && (d.durum === 'DUSTU' || d.durum === 'DÜŞTÜ')
          ? true
          : (bool(p.yatik) ?? flag(p.yatik)),
      rollDeg: v2 ? num(d.roll) : null,
      posture: v2 ? str(d.durum) : null,
      balanceMs: v2 ? uint(d.denge_sure_ms) : null,
      falls: v2 ? uint(d.dusme_sayisi, 65535) : null,
      appliedV: vector(v2 ? m.u : p.u, 2),
      requestedV: vector(v2 ? m.u_istek : p.ist, 2),
      saturated: v2 ? bool(m.doyum) : null,
      cycleUs: uint(v2 ? s.dongu_us : p.us),
      imu: v2 ? bool(s.mpu) : flag(p.mpu),
      encoderFaults:
        v2 &&
        Array.isArray(s.enkoder_olu) &&
        s.enkoder_olu.length === 2 &&
        s.enkoder_olu.every((x) => typeof x === 'boolean')
          ? s.enkoder_olu
          : null,
      encoders: vector(p.enk, 2),
      acceleration: vector(p.hamA, 3),
      gyro: vector(p.hamW, 3),
      batteryV: v2
        ? num(e.aku_v)
        : batteryMeasured && flag(p.ads) && (num(p.vbat) ?? 0) > 0
          ? num(p.vbat)
          : null,
      warning: v2 ? str(e.uyari) : null,
      charger: v2 ? bool(e.sarj_bagli) : null,
      charge,
      gloveConnected,
      gesture: gloveConnected ? str(g.jest) : null,
      quaternion: q && Math.hypot(...q) > 0 ? q : null,
      requestedSpeed: gloveConnected ? num(g.hiz_istek) : null,
      requestedTurn: gloveConnected ? num(g.donus_istek) : null,
    },
  };
}

export function parseSocketStatus(input: unknown) {
  return object(input).v === 2
    ? parseRobotStatus(input)
    : isRobotTelemetry(input)
      ? input
      : null;
}
