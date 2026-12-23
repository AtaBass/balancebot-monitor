import { afterEach, expect, jest, test } from '@jest/globals';
import { strings as t } from '../src/i18n';
import {
  DEFAULT_ESP32_WS_URL,
  validateWifiTelemetryUrl,
  WifiTelemetryProvider,
  type WebSocketLike,
} from '../src/services/telemetry/WifiTelemetryProvider';
import { bindTelemetry, createMonitorStore } from '../src/stores/monitorStore';

class FakeWebSocket implements WebSocketLike {
  readyState = 0;
  closed = false;
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onclose: ((event: unknown) => void) | null = null;

  constructor(readonly url: string) {}

  open() {
    this.readyState = 1;
    this.onopen?.({});
  }

  sendMessage(data: unknown) {
    this.onmessage?.({ data });
  }

  triggerError() {
    this.onerror?.({});
  }

  triggerClose() {
    this.readyState = 3;
    this.onclose?.({});
  }

  close() {
    this.closed = true;
    this.readyState = 3;
  }
}

afterEach(() => {
  jest.useRealTimers();
});

test('validateWifiTelemetryUrl accepts ws/wss and rejects other schemes or empty input', () => {
  expect(validateWifiTelemetryUrl(`  ${DEFAULT_ESP32_WS_URL}  `)).toEqual({
    ok: true,
    url: DEFAULT_ESP32_WS_URL,
  });
  expect(validateWifiTelemetryUrl('wss://robot.local/telemetry')).toEqual({
    ok: true,
    url: 'wss://robot.local/telemetry',
  });
  for (const invalid of ['', '   ', 'http://192.168.4.1:81/telemetry', 'abc']) {
    expect(validateWifiTelemetryUrl(invalid)).toEqual({
      ok: false,
      error: t.errors.invalidWifiUrl,
    });
  }
});

test('WifiTelemetryProvider connects, validates JSON samples and rejects malformed payloads', async () => {
  let currentNow = 500;
  const sockets: FakeWebSocket[] = [];
  const provider = new WifiTelemetryProvider({
    url: DEFAULT_ESP32_WS_URL,
    autoReconnect: false,
    now: () => currentNow,
    webSocketFactory: (url) => {
      const ws = new FakeWebSocket(url);
      sockets.push(ws);
      return ws;
    },
  });
  const store = createMonitorStore(() => currentNow);
  const unbind = bindTelemetry(provider, store);

  await provider.connect();
  expect(store.getState().connection).toBe('connecting');
  expect(sockets).toHaveLength(1);
  const ws = sockets[0]!;
  expect(ws.url).toBe(DEFAULT_ESP32_WS_URL);

  ws.open();
  expect(store.getState().connection).toBe('connected');
  expect(store.getState().freshness).toBe('awaiting');

  currentNow = 1000;
  ws.sendMessage(
    JSON.stringify({
      timestamp: 1000,
      tiltAngleDeg: -3.5,
      charging: true,
      batteryLevelPercent: 84,
    }),
  );
  expect(store.getState().latestTelemetry).toEqual({
    data: {
      timestamp: 1000,
      tiltAngleDeg: -3.5,
      charging: true,
      batteryLevelPercent: 84,
    },
    source: 'wifi',
    receivedAtMs: 1000,
  });
  expect(store.getState().freshness).toBe('fresh');

  ws.sendMessage('{invalid-json');
  expect(store.getState().error).toBe(t.errors.invalidTelemetry);
  expect(store.getState().latestTelemetry?.receivedAtMs).toBe(1000);

  ws.sendMessage(JSON.stringify({ timestamp: 1200, tiltAngleDeg: 'bad' }));
  expect(store.getState().error).toBe(t.errors.invalidTelemetry);

  ws.sendMessage({ raw: true });
  expect(store.getState().error).toBe(t.errors.invalidTelemetry);

  unbind();
  await provider.dispose();
  await expect(provider.connect()).rejects.toThrow(t.errors.disposed);
});

test('WifiTelemetryProvider reconnects after unexpected close and stops on disconnect', async () => {
  jest.useFakeTimers();
  const sockets: FakeWebSocket[] = [];
  const provider = new WifiTelemetryProvider({
    url: DEFAULT_ESP32_WS_URL,
    reconnectDelayMs: 1500,
    connectTimeoutMs: 4000,
    webSocketFactory: (url) => {
      const ws = new FakeWebSocket(url);
      sockets.push(ws);
      return ws;
    },
  });
  const store = createMonitorStore();
  const unbind = bindTelemetry(provider, store);

  await provider.connect();
  sockets[0]!.open();
  expect(store.getState().connection).toBe('connected');

  sockets[0]!.triggerClose();
  expect(store.getState().connection).toBe('reconnecting');

  jest.advanceTimersByTime(1499);
  expect(sockets).toHaveLength(1);
  jest.advanceTimersByTime(1);
  expect(sockets).toHaveLength(2);

  sockets[1]!.open();
  expect(store.getState().connection).toBe('connected');

  await provider.disconnect();
  expect(store.getState().connection).toBe('disconnected');
  jest.advanceTimersByTime(5000);
  expect(sockets).toHaveLength(2);

  unbind();
  await provider.dispose();
});

test('WifiTelemetryProvider emits timeout error when socket never opens', async () => {
  jest.useFakeTimers();
  const sockets: FakeWebSocket[] = [];
  const provider = new WifiTelemetryProvider({
    url: DEFAULT_ESP32_WS_URL,
    connectTimeoutMs: 3000,
    autoReconnect: false,
    webSocketFactory: (url) => {
      const ws = new FakeWebSocket(url);
      sockets.push(ws);
      return ws;
    },
  });
  const store = createMonitorStore();
  const unbind = bindTelemetry(provider, store);

  await provider.connect();
  jest.advanceTimersByTime(3000);

  expect(sockets[0]!.closed).toBe(true);
  expect(store.getState().error).toBe(t.errors.wifiConnectTimeout);
  expect(store.getState().connection).toBe('error');

  unbind();
  await provider.dispose();
});

test('WifiTelemetryProvider rejects invalid URL before opening socket', async () => {
  let called = false;
  const provider = new WifiTelemetryProvider({
    url: 'http://192.168.4.1',
    webSocketFactory: (url) => {
      called = true;
      return new FakeWebSocket(url);
    },
  });
  const store = createMonitorStore();
  const unbind = bindTelemetry(provider, store);

  await provider.connect();
  expect(called).toBe(false);
  expect(store.getState().connection).toBe('error');
  expect(store.getState().error).toBe(t.errors.invalidWifiUrl);

  unbind();
  await provider.dispose();
});

test('monitorStore tracks freshness and marks interruptions strictly after 2 seconds', () => {
  let clock = 1000;
  const store = createMonitorStore(() => clock);

  store.getState().accept({ type: 'connection', status: 'connected' });
  expect(store.getState().freshness).toBe('awaiting');

  store.getState().refreshFreshness(3000);
  expect(store.getState().freshness).toBe('awaiting');

  store.getState().refreshFreshness(3001);
  expect(store.getState().freshness).toBe('interrupted');

  clock = 3500;
  store.getState().accept({
    type: 'sample',
    sample: {
      source: 'wifi',
      receivedAtMs: 3500,
      data: { timestamp: 3500, tiltAngleDeg: 1.2, charging: false },
    },
  });
  expect(store.getState().freshness).toBe('fresh');

  store.getState().refreshFreshness(5500);
  expect(store.getState().freshness).toBe('fresh');

  store.getState().refreshFreshness(5501);
  expect(store.getState().freshness).toBe('interrupted');
});

test('silent open socket times out strictly after 2 seconds, invalid frames do not keep it alive', async () => {
  jest.useFakeTimers();
  const sockets: FakeWebSocket[] = [];
  const provider = new WifiTelemetryProvider({
    url: DEFAULT_ESP32_WS_URL,
    reconnectDelayMs: 500,
    webSocketFactory: (url) => {
      const socket = new FakeWebSocket(url);
      sockets.push(socket);
      return socket;
    },
  });
  const store = createMonitorStore();
  bindTelemetry(provider, store);
  await provider.connect();
  const first = sockets[0]!;
  first.open();
  first.sendMessage(
    JSON.stringify({ timestamp: 1, tiltAngleDeg: 12, charging: true }),
  );
  jest.advanceTimersByTime(1000);
  first.sendMessage('bad JSON');
  jest.advanceTimersByTime(1000);
  expect(first.closed).toBe(false);
  jest.advanceTimersByTime(1);
  expect(first.closed).toBe(true);
  expect(store.getState().connection).toBe('reconnecting');
  expect(store.getState().latestTelemetry).toBeNull();
  expect(store.getState().error).toBe(t.errors.wifiDataTimeout);
  jest.advanceTimersByTime(500);
  sockets[1]!.open();
  expect(store.getState().freshness).toBe('awaiting');
  expect(store.getState().latestTelemetry).toBeNull();
  sockets[1]!.sendMessage(
    JSON.stringify({ timestamp: 2, tiltAngleDeg: 3, charging: false }),
  );
  expect(store.getState().error).toBeNull();
  expect(store.getState().freshness).toBe('fresh');
  await provider.dispose();
  expect(jest.getTimerCount()).toBe(0);
});

test('valid 1 Hz packets renew timeout and reception statistics reset between connections', async () => {
  jest.useFakeTimers();
  const socket = new FakeWebSocket(DEFAULT_ESP32_WS_URL);
  const provider = new WifiTelemetryProvider({
    url: DEFAULT_ESP32_WS_URL,
    webSocketFactory: () => socket,
  });
  const store = createMonitorStore();
  bindTelemetry(provider, store);
  await provider.connect();
  socket.open();
  for (let i = 0; i < 15; i++) {
    jest.advanceTimersByTime(1000);
    socket.sendMessage(
      JSON.stringify({ timestamp: i, tiltAngleDeg: 0, charging: false }),
    );
  }
  expect(socket.closed).toBe(false);
  expect(store.getState().receivedPacketCount).toBe(15);
  const times = store.getState().receptionTimes;
  expect(times).toHaveLength(11);
  expect(times[10]! - times[0]!).toBe(10000);
  await provider.disconnect();
  expect(store.getState().receptionTimes).toEqual([]);
  expect(store.getState().receivedPacketCount).toBe(0);
  expect(jest.getTimerCount()).toBe(0);
});

test('missing first packet fails without retries when autoReconnect is disabled', async () => {
  jest.useFakeTimers();
  const socket = new FakeWebSocket(DEFAULT_ESP32_WS_URL);
  const provider = new WifiTelemetryProvider({
    url: DEFAULT_ESP32_WS_URL,
    autoReconnect: false,
    webSocketFactory: () => socket,
  });
  await provider.connect();
  socket.open();
  jest.advanceTimersByTime(2001);
  expect(provider.getStatus()).toBe('error');
  expect(socket.closed).toBe(true);
  await provider.dispose();
  expect(jest.getTimerCount()).toBe(0);
});
