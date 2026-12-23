import { replayAt, replayDurationMs } from '../src/services/telemetry/replay';
import { expect, test } from '@jest/globals';
import {
  observePacket,
  begin,
  record,
  finish,
  type Session,
} from '../src/features/evaluation/session';
import type { MotionState } from '../src/models/tracking';

import { rehearse } from '../src/features/evaluation/rehearsal';
import { csv, html } from '../src/features/evaluation/output';
import {
  parcelState,
  parcelTemplate,
  inside,
  overlaps,
} from '../src/features/evaluation/course';
import { rgbFrame } from '../src/features/tracking/silhouette';
import { parseRobotStatus } from '../src/services/telemetry/robotStatus';
function add(
  s: Session,
  at: number,
  motion: MotionState = 'stationary',
  distanceCm: number | null = null,
  receivedAtMs = at,
) {
  record(
    s,
    { at, motion, distanceCm, turnDeg: null, x: 1, y: 1 },
    {
      receivedAtMs,
      source: 'wifi',
      data: { timestamp: 0, charging: false, tiltAngleDeg: 0 },
    },
  );
}
test('static time, interrupted run and fall do not become confirmed passes', () => {
  const s = begin('static-balance', 'moving-forward', 'wifi', 0);
  for (let i = 1; i <= 30; i++) add(s, 1000 * i);
  expect(finish(s, 30000).reason).toBe('hold');
  expect(finish(s, 30000, true).reason).toBe('aborted');
  s.fell = true;
  expect(finish(s, 30000).failed).toBe(true);
});
test.each([79, 80, 120, 121])('camera guidance distance %i cm', (d) => {
  const s = begin('robot-guidance', 'moving-forward', 'wifi', 0);
  add(s, 300, 'moving-forward', d);
  expect(finish(s, 400).reason).toBe(d < 80 || d > 120 ? 'range' : 'travel');
  add(s, 500, 'moving-backward', d);
  expect(finish(s, 600).reason).toBe('wrongDirection');
});
test('stale packet, loss of tracking and missing docking or payload evidence', () => {
  for (const task of ['charging', 'integrated-task'] as const) {
    const s = begin(task, 'moving-forward', 'wifi', 3000);
    add(s, 3100);
    expect(finish(s, 3200).reason).toBe(
      task === 'charging' ? 'docking' : 'box',
    );
    expect(finish(s, 5000).reason).toBe('gap');
    add(s, 3500, 'stationary', null, 1000);
    expect(finish(s, 3600).reason).toBe('gap');
  }
});
test.each([
  'static-balance',
  'charging',
  'robot-guidance',
  'integrated-task',
] as const)('%s accepts complete evidence and rejects a violation', (task) => {
  const pass = rehearse(task),
    fail = rehearse(task, true);
  expect(pass.passed).toBe(true);
  expect(fail.failed).toBe(true);
  expect(fail.passed).toBe(false);
  expect(csv(pass).split('\r\n')).toHaveLength(pass.observations.length + 1);
  expect(html(pass)).toContain('Simülasyon');
});
test('target wait precedes docking and the charge deadline uses packet time', () => {
  const r = rehearse('integrated-task');
  expect([r.targetMs, r.dockMs, r.chargeDelayMs]).toEqual([8000, 11000, 4000]);
  const s = begin('integrated-task', 'moving-forward', 'simulation', 0);
  s.observations = r.observations;
  s.observations[6]!.inTarget = false;
  expect(finish(s, r.durationMs).reason).toBe('wait');
  s.observations[6]!.inTarget = true;
  s.observations[1]!.parcel = 'missing';
  expect(finish(s, r.durationMs).reason).toBe('box');
  s.observations[1]!.parcel = 'visible';
  s.observations[15]!.charging = false;
  expect(finish(s, r.durationMs).chargeDelayMs).toBe(5000);
  s.observations[16]!.packetAt = 10000;
  expect(finish(s, r.durationMs).passed).toBe(false);
});
test('v2 checks are optional and partial data cannot cause a pass', () => {
  const data = parseRobotStatus({
    v: 2,
    t_ms: 10,
    durus: { egim: 0 },
    dogrulama: { yanasti: true, kutu_dustu: '0' },
    enerji: { sarj_durum: 'SARJ' },
  });
  expect(data?.checks?.boxDropped).toBeNull();
  expect(data?.checks?.docked).toBe(true);
  expect(data?.charging).toBe(true);
  const s = begin('charging', 'moving-forward', 'simulation', 0);
  s.observations = rehearse('charging').observations;
  s.observations[1]!.checks = null;
  expect(finish(s, 8000).passed).toBe(false);
  for (const r of s.observations) r.battery = null;
  expect(finish(s, 8000).reason).toBe('battery');
});
test('reversed corners, template tracking and occlusion', () => {
  const rect = { a: { x: 35, y: 35 }, b: { x: 25, y: 25 } };
  const pose = { x: 30, y: 40, size: 30, angle: 0, points: [] };
  expect(inside({ x: 30, y: 30 }, rect)).toBe(true);
  expect(overlaps(rect, { a: { x: 35, y: 20 }, b: { x: 40, y: 30 } })).toBe(
    true,
  );
  function frame(offset: number) {
    const rgb = new Uint32Array(80 * 80);
    for (let y = 25; y <= 35; y++)
      for (let x = 25; x <= 35; x++) rgb[y * 80 + x + offset] = 0xff5555;
    return rgbFrame(80, 80, rgb);
  }
  const template = parcelTemplate(frame(0), pose, rect);
  expect(parcelState(frame(14), { ...pose, x: 44 }, template)).toBe('visible');
  expect(parcelState(frame(14), pose, template)).toBe('missing');
});
test('field replay cannot infer missing battery or charging', () => {
  const run = begin('charging', 'moving-forward', 'simulation', 0);
  for (let at = 0; at < replayDurationMs; at += 100) {
    record(
      run,
      {
        at,
        motion: 'stationary',
        x: 1,
        y: 1,
        distanceCm: null,
        turnDeg: null,
        inDock: at > 3000,
      },
      { source: 'simulation', receivedAtMs: at, data: replayAt(at) },
    );
  }
  const r = finish(run, replayDurationMs);
  expect(r.observations[0]?.pitch).toBeCloseTo(-4.905, 2);
  expect(
    r.observations.every((o) => o.charging == null && o.battery == null),
  ).toBe(true);
  expect(r.passed).toBe(false);
});
test('a short violation between frames persists', () => {
  const s = begin('static-balance', 'moving-forward', 'wifi', 100);
  add(s, 110);
  observePacket(s, {
    source: 'wifi',
    receivedAtMs: 128,
    data: {
      timestamp: 0,
      tiltAngleDeg: 2,
      charging: false,
      checks: { boxDropped: true },
    },
  });
  add(s, 210);
  expect(finish(s, 220).violations).toEqual([{ reason: 'dropped', at: 28 }]);
  expect(finish(s, 220).failed).toBe(true);
});
