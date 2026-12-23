import { test, expect } from '@jest/globals';
import {
  decodeRbt1,
  overlaySample,
  StreamStats,
} from '../src/services/telemetry/rbt1';
import { parseRobotStatus } from '../src/services/telemetry/robotStatus';

function packet() {
  const bytes = new Uint8Array(120);
  bytes.set([82, 66, 84, 49, 1, 0, 0, 0, 7]);
  const v = new DataView(bytes.buffer, 12);
  v.setUint32(0, 29849, true);
  v.setUint8(8, 1);
  v.setUint8(9, 1);
  v.setUint16(10, 677, true);
  [-6843, -88, -14523, 733, 1584, 431].forEach((n, i) =>
    v.setInt16(12 + 2 * i, n, true),
  );
  [
    1.62825, 1.62825, 0.44643, 3.22096, 9.05696, -0.120993, 0.0429696,
    0.0123912, -0.326137, 0.44643, -0.0447611, -0.120993, -0.326137, 0, 0, 0, 0,
    0, 11.1,
  ].forEach((n, i) => v.setFloat32(32 + 4 * i, n, true));
  return bytes;
}
test('17 December sample retains signs and separates fixed voltage from charging', () => {
  const bytes = packet();
  const raw = decodeRbt1(bytes)!;
  expect(raw.dropped).toBe(7);
  const http = parseRobotStatus({
    mod: 'HAZIR',
    t: 29840,
    z: [0, 0, 0, 0, 0, 0],
    ads: 1,
    ayar: { akuOlc: 0 },
  })!;
  const d = overlaySample(http, raw.rows[0]!);
  expect(d.timestamp).toBe(29849);
  expect(d.status).toMatchObject({
    cycleUs: 677,
    rawImu: [-6843, -88, -14523, 733, 1584, 431],
    batteryV: null,
  });
  expect(d.status?.measuredPitch).toBeCloseTo(-18.686, 2);
  expect(d.status?.yawDeg).toBeCloseTo(-2.565, 2);
  expect(d.charging).toBeNull();
  const recovery = parseRobotStatus({ mod: 'GUVENLI' })!;
  expect(recovery.tiltAngleDeg).toBeNull();
  expect(overlaySample(recovery, raw.rows[0]!)).toBe(recovery);
});
test('malformed lengths, signatures, counts and nonfinite floats are rejected', () => {
  const b = packet();
  expect(decodeRbt1(b.subarray(1))).toBeNull();
  for (const i of [0, 4, 9 + 12]) {
    const bad = b.slice();
    bad[i] = 123;
    expect(decodeRbt1(bad)).toBeNull();
  }
  new DataView(b.buffer).setFloat32(92, NaN, true);
  expect(decodeRbt1(b)).toBeNull();
});
test('counts gaps, handles restarts and computes Hz on robot time', () => {
  const s = new StreamStats();
  for (const r of [
    [1000, 10],
    [1000, 10],
    [1010, 12],
    [1500, 110],
  ])
    s.push(r);
  expect(s).toMatchObject({ count: 3, hz: 200, gaps: 98 });
  s.push([1, 0]);
  expect(s).toMatchObject({ resets: 1, hz: null, gaps: 98 });
});
