import { expect, jest, test } from '@jest/globals';
import {
  replayAt,
  replayDurationMs,
  replayStepMs,
} from '../src/services/telemetry/replay';
import {
  disconnectWifi,
  startDemo,
} from '../src/features/monitoring/wifiSession';
import { monitorStore } from '../src/features/monitoring/useDashboardData';
import { useLogs } from '../src/features/logs/recorder';

test('field sequence retains real units, wraps, and never fabricates glove or power readings', () => {
  for (let ms = 0; ms < replayDurationMs; ms += replayStepMs) {
    const d = replayAt(ms);
    expect(d.status?.sequence).toBe(10218 + ms / 5);
    expect(d.charging).toBeNull();
    expect(d.status?.batteryV).toBeNull();
    expect(d.status?.quaternion).toBeNull();
    expect(d.status?.rawImu).toHaveLength(6);
  }
  expect(replayAt(0).status?.measuredPitch).toBeCloseTo(-4.905, 2);
  expect(replayAt(7000).status?.yawDeg).toBeCloseTo(-177.8, 1);
  expect(replayAt(7000).status?.measurements?.slice(0, 2)).toEqual([
    1.19886, 0.112417,
  ]);
  expect(replayAt(replayDurationMs)).toEqual(replayAt(0));
});
test('offline playback resets history at loop boundary, stops and stays out of Wi-Fi logs', async () => {
  jest.useFakeTimers();
  try {
    await startDemo();
    const state = monitorStore.getState;
    expect(state().latestTelemetry?.source).toBe('simulation');
    await jest.advanceTimersByTimeAsync(7000);
    expect(state().latestTelemetry?.data.status?.sequence).toBe(11618);
    await jest.advanceTimersByTimeAsync(replayDurationMs - 7000);
    expect(state().history).toHaveLength(1);
    expect(state().latestTelemetry?.data.status?.gloveConnected).toBe(true);
    await jest.advanceTimersByTimeAsync(18000);
    expect(state().latestTelemetry?.data.charging).toBe(true);
    await jest.advanceTimersByTimeAsync(12000);
    expect(state().latestTelemetry?.data.tiltAngleDeg).toBe(90);
    await jest.advanceTimersByTimeAsync(12000);
    expect(state().latestTelemetry?.data.tiltAngleDeg).toBe(-90);
    await jest.advanceTimersByTimeAsync(9000);
    expect(state().freshness).toBe('interrupted');
    await jest.advanceTimersByTimeAsync(2000);
    expect(state().freshness).toBe('fresh');
    expect(state().latestTelemetry?.data.status?.sequence).toBe(10218);
    expect(state().history).toHaveLength(1);
    await disconnectWifi();
    await jest.advanceTimersByTimeAsync(1000);
    expect(state().latestTelemetry).toBeNull();
    expect(useLogs.getState().sessions).toHaveLength(0);
  } finally {
    await disconnectWifi();
    jest.useRealTimers();
  }
});
