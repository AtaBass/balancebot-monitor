import { parseRobotStatus } from '../src/services/telemetry/robotStatus';
import { jest, test, expect } from '@jest/globals';
import {
  createRecorder,
  readPage,
  readUdp,
  useLogs,
  pageSize,
} from '../src/features/logs/recorder';
jest.mock('../src/features/logs/storage', () => {
  const files = new Map<string, string>();
  return {
    keys: async () => [],
    read: async (k: string) => files.get(k),
    write: async (k: string, v: string) => files.set(k, v),
  };
});
test('only real packets persist, with separate sessions after interruption and manual stop', async () => {
  const recorder = createRecorder('http://192.168.4.1/api');
  const connect = () =>
    recorder.accept({ type: 'connection', status: 'connected' });
  const packet = (n: number, source: 'wifi' | 'simulation' = 'wifi') =>
    recorder.accept({
      type: 'sample',
      sample: {
        receivedAtMs: n,
        source,
        data: { timestamp: n, tiltAngleDeg: -n, charging: null },
      },
    });
  connect();
  packet(1, 'simulation');
  await recorder.stop();
  expect(useLogs.getState().sessions).toHaveLength(0);
  connect();
  for (let n = 1; n <= pageSize + 1; n++) packet(n);
  recorder.accept({ type: 'connection', status: 'reconnecting' });
  packet(999);
  connect();
  packet(42);
  for (let i = 0; i <= 200; i++) recorder.recordUdp([i, 42]);
  await recorder.stop();
  const { sessions, active } = useLogs.getState();
  expect(active).toBeNull();
  expect(sessions[0]).toMatchObject({ udpCount: 201, udpPages: 2 });
  expect((await readUdp(sessions[0]!.id, 1)).split('\n')[1]).toBe('200,42');
  expect(sessions).toHaveLength(2);
  expect(sessions[0]).toMatchObject({ number: 2, count: 1, reason: 'manual' });
  expect(sessions[1]).toMatchObject({
    number: 1,
    count: pageSize + 1,
    reason: 'lost',
  });
  expect(await readPage(sessions[1]!.id, 0)).toHaveLength(pageSize);
  expect((await readPage(sessions[1]!.id, 1))[0]?.sample.data.timestamp).toBe(
    pageSize + 1,
  );
  expect(
    (await readPage(sessions[0]!.id, 0))[0]?.sample.data.tiltAngleDeg,
  ).toBe(-42);
});

test('a short UDP excursion persists with the session even between HTTP samples', async () => {
  const recorder = createRecorder('http://192.168.4.1/api');
  recorder.accept({ type: 'connection', status: 'connected' });
  recorder.accept({
    type: 'sample',
    sample: {
      source: 'wifi',
      receivedAtMs: 0,
      data: parseRobotStatus({ mod: 'DENGE', t: 1, z: [0, 0, 0, 0, 0, 0] })!,
    },
  });
  const row = Array(32).fill(0);
  row[0] = 10;
  row[2] = 2;
  row[25] = -Math.PI / 4;
  recorder.recordUdp(row);
  recorder.recordUdp(row);
  await recorder.stop();
  const events = useLogs.getState().sessions[0]?.events;
  expect(events).toHaveLength(1);
  expect(events?.[0]).toMatchObject({ robotMs: 10, pitch: -45, state: 'loss' });
});
