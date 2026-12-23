import { parseRobotStatus } from '../src/services/telemetry/robotStatus';
import { afterEach, beforeEach, expect, test } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Connection from '../app/connection';
import { monitorStore } from '../src/features/monitoring/useDashboardData';
import {
  disconnectWifi,
  resetWifiUrl,
} from '../src/features/monitoring/wifiSession';
import { strings as t } from '../src/i18n';
import { DEFAULT_API_URL } from '../src/services/telemetry/HttpTelemetryProvider';

beforeEach(async () => {
  await disconnectWifi();
  resetWifiUrl();
  monitorStore.getState().reset();
});

afterEach(async () => {
  await disconnectWifi();
  monitorStore.getState().reset();
});

test('Connection screen renders Wi-Fi HTTP controls and settings drawer', async () => {
  await render(<Connection />);

  expect(screen.getByRole('header', { name: t.wifi.title })).toBeTruthy();
  expect(screen.getByText(t.wifi.protocol)).toBeTruthy();
  expect(screen.queryAllByRole('switch')).toHaveLength(0);

  const input = screen.getByLabelText(t.wifi.addressLabel);
  expect(input.props.value).toBe(DEFAULT_API_URL);
  expect(
    screen.getByRole('button', { name: t.wifi.connect }),
  ).not.toBeDisabled();
  expect(screen.getByText(t.wifi.noPacket)).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: t.wifi.settings }));
  expect(screen.getByRole('header', { name: t.wifi.settings })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: t.common.close }));
  expect(screen.queryByRole('header', { name: t.wifi.settings })).toBeNull();
});

test('Connection screen validates URL and allows resetting to default address', async () => {
  await render(<Connection />);

  const input = screen.getByLabelText(t.wifi.addressLabel);
  await fireEvent.changeText(input, 'http://192.168.4.1');
  await fireEvent.press(screen.getByRole('button', { name: t.wifi.connect }));

  expect(screen.getByRole('alert').props.children).toBe(
    t.errors.invalidWifiUrl,
  );

  await fireEvent.press(
    screen.getByRole('button', { name: t.wifi.resetAddress }),
  );
  expect(screen.getByLabelText(t.wifi.addressLabel).props.value).toBe(
    DEFAULT_API_URL,
  );
});

test('Connection screen shows live Wi-Fi telemetry and 2s interruption status', async () => {
  await render(<Connection />);

  await act(() => {
    monitorStore.getState().accept({ type: 'connection', status: 'connected' });
    monitorStore.getState().accept({
      type: 'sample',
      sample: {
        source: 'wifi',
        receivedAtMs: 1000,
        data: {
          timestamp: 1700000000000,
          tiltAngleDeg: -4.2,
          charging: true,
          batteryLevelPercent: 88,
        },
      },
    });
  });

  expect(screen.getByText(t.wifi.wifi)).toBeTruthy();
  expect(screen.getByText('-4,2°')).toBeTruthy();
  expect(screen.getByText(t.monitor.chargingOn)).toBeTruthy();
  expect(screen.getByText('%88')).toBeTruthy();
  expect(screen.getByText(t.wifi.packetReceived)).toBeTruthy();
  expect(screen.getByText(t.wifi.fresh)).toBeTruthy();

  await act(() => {
    monitorStore.getState().refreshFreshness(3500);
  });

  expect(screen.getAllByText(t.wifi.interrupted).length).toBeGreaterThan(0);
});

test('measured frequency requires two valid packets and disappears during interruption', async () => {
  monitorStore.getState().accept({ type: 'connection', status: 'connected' });
  await render(<Connection />);
  const sample = (receivedAtMs: number) =>
    monitorStore.getState().accept({
      type: 'sample',
      sample: {
        source: 'wifi',
        receivedAtMs,
        data: { timestamp: receivedAtMs, tiltAngleDeg: 5, charging: false },
      },
    });
  await act(() => sample(1000));
  expect(screen.queryByText('1,00 Hz')).toBeNull();
  await act(() => sample(2000));
  expect(screen.getByText('1,00 Hz')).toBeTruthy();
  await act(() => monitorStore.getState().refreshFreshness(4001));
  expect(screen.queryByText('1,00 Hz')).toBeNull();
  expect(screen.queryByText('5,0°')).toBeNull();
  expect(screen.queryByText(t.monitor.chargingOff)).toBeNull();
});

test('current firmware displays uptime and signed yaw without fabricated energy readings', async () => {
  const data = parseRobotStatus({
    t: 123456,
    z: [1, 0, -2, 0, 90, 0],
    vbat: 11.1,
    adsV: 3,
    mod: 'DENGE',
  })!;
  monitorStore.getState().accept({ type: 'connection', status: 'connected' });
  monitorStore.getState().accept({
    type: 'sample',
    sample: { source: 'wifi', data, receivedAtMs: 100 },
  });
  await render(<Connection />);
  expect(screen.getByText('123,5 s')).toBeTruthy();
  expect(screen.getByText('90°')).toBeTruthy();
  expect(screen.getByText('-2,0°')).toBeTruthy();
  expect(screen.queryByText(t.monitor.chargingOff)).toBeNull();
  expect(screen.queryByText(t.wifi.voltage)).toBeNull();
});
