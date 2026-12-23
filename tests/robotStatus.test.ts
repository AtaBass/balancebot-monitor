import { jest, test, expect, afterEach } from '@jest/globals';
import {
  HttpTelemetryProvider,
  DEFAULT_API_URL,
  validateMonitorUrl,
} from '../src/services/telemetry/HttpTelemetryProvider';
import {
  parseRobotStatus,
  parseSocketStatus,
} from '../src/services/telemetry/robotStatus';
import { createMonitorStore, bindTelemetry } from '../src/stores/monitorStore';
const api = {
  t: 42,
  mod: 'DENGE',
  z: [1, 0.1, -3, 2, 90, -4],
  u: [1, -2],
  yatik: 0,
  vbat: 11.1,
  adsV: 4,
};
const v2 = {
  v: 2,
  t_ms: 12,
  durus: { egim: 0, yon: 12 },
  enerji: { aku_v: 11.6, aku_yuzde: 72, sarj_bagli: true, sarj_durum: 'DOLU' },
  eldiven: { bagli: true, q: [1, 0, 0, 0], jest: 'ILERI' },
};
afterEach(() => {
  jest.useRealTimers();
});
test('firmware z is in degrees and fixed battery values are ignored', () => {
  const d = parseRobotStatus(api);
  expect(d).toMatchObject({
    timestamp: 42,
    clock: 'uptime',
    tiltAngleDeg: -3,
    charging: null,
    status: {
      yawDeg: 90,
      pitchRate: 2,
      yawRate: -4,
      pathM: 1,
      speedMps: 0.1,
      appliedV: [1, -2],
      batteryV: null,
      tilted: false,
    },
  });
  expect(d?.batteryLevelPercent).toBeUndefined();
  for (const bad of [
    { ...api, z: [1, 2, 3] },
    { ...api, t: -1 },
    { ...api, z: [1, 2, null, 4, 5, 6] },
    { ...api, v: 3 },
  ])
    expect(parseRobotStatus(bad)).toBeNull();
});
test('v2 separates charger, charge state and missing measurements', () => {
  expect(parseSocketStatus(v2)).toMatchObject({
    charging: false,
    batteryLevelPercent: 72,
    status: { charge: 'DOLU', charger: true, quaternion: [1, 0, 0, 0] },
  });
  for (const enerji of [null, { sarj_bagli: true }, { sarj_durum: 'HATA' }])
    expect(parseRobotStatus({ ...v2, enerji })?.charging).toBeNull();
  expect(
    parseRobotStatus({ ...v2, enerji: { sarj_durum: 'SARJ_OLUYOR' } })
      ?.charging,
  ).toBe(true);
});
test('HTTP can only poll status endpoints', () => {
  for (const path of ['/ref', '/dur', '/denge', '/ayar', '/api?x=1', '/update'])
    expect(validateMonitorUrl('http://192.168.4.1' + path).ok).toBe(false);
  expect(validateMonitorUrl('http://192.168.4.1/durum').ok).toBe(true);
});
test('repeated uptime times out, recovers on fresh HTTP, and stops polling after disconnect', async () => {
  jest.useFakeTimers();
  let body = api;
  const read = jest.fn(
    async () => ({ ok: true, json: async () => body }) as Response,
  );
  const provider = new HttpTelemetryProvider(DEFAULT_API_URL, read);
  const store = createMonitorStore();
  bindTelemetry(provider, store);
  await provider.connect();
  await jest.advanceTimersByTimeAsync(2000);
  expect(read).toHaveBeenCalledTimes(3);
  expect(store.getState().receivedPacketCount).toBe(1);
  await jest.advanceTimersByTimeAsync(1);
  expect(store.getState().connection).toBe('reconnecting');
  expect(store.getState().latestTelemetry).toBeNull();
  body = { ...api, t: 4100 };
  await jest.advanceTimersByTimeAsync(2000);
  expect(store.getState().latestTelemetry?.data.timestamp).toBe(4100);
  await provider.dispose();
  expect(jest.getTimerCount()).toBe(0);
});
test('hung requests never overlap and are aborted on timeout', async () => {
  jest.useFakeTimers();
  const read = jest.fn<typeof fetch>(() => new Promise(() => {}));
  const provider = new HttpTelemetryProvider(DEFAULT_API_URL, read);
  await provider.connect();
  await jest.advanceTimersByTimeAsync(2001);
  expect(read).toHaveBeenCalledTimes(1);
  expect(read.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  await provider.dispose();
  expect(jest.getTimerCount()).toBe(0);
});
