import { expect, test } from '@jest/globals';
import { balanceOf, balanceEvents } from '../src/models/balance';
import { fallAt } from '../src/services/telemetry/fallDemo';
import { parseRobotStatus } from '../src/services/telemetry/robotStatus';
test('forward and backward scenarios distinguish estimated loss and firmware signal', () => {
  expect(balanceOf(null)).toBe('unknown');
  expect(
    balanceOf(parseRobotStatus({ mod: 'HAZIR', t: 1, z: [0, 0, 0, 0, 0, 0] })),
  ).toBe('unknown');
  for (const offset of [0, 12000]) {
    expect(
      [0, 2300, 2900, 5000].map((ms) => balanceOf(fallAt(offset + ms))),
    ).toEqual(['stable', 'warning', 'loss', 'tilted']);
    expect(fallAt(offset + 6000).tiltAngleDeg).toBe(offset === 0 ? 90 : -90);
  }
});
test('one event per escalation with signed angle and time, rearmed after recovery', () => {
  const detect = balanceEvents();
  const events = Array.from({ length: 240 }, (_, i) =>
    detect(fallAt(i * 100), 1000 + i * 100),
  ).filter((x) => x !== null);
  expect(events.map((e) => e.state)).toEqual([
    'loss',
    'tilted',
    'loss',
    'tilted',
  ]);
  expect(events[0]!.pitch).toBeGreaterThan(0);
  expect(events[3]!.pitch).toBeLessThan(0);
  expect(events[0]!.at).toBe(1000 + events[0]!.robotMs!);
});
