import { afterEach, beforeEach, expect, test } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Connection from '../app/connection';
import { monitorStore } from '../src/features/monitoring/useDashboardData';
import {
  disconnectWifi,
  resetWifiUrl,
} from '../src/features/monitoring/wifiSession';
import { strings as t } from '../src/i18n';
import { DEFAULT_ESP32_WS_URL } from '../src/services/telemetry/WifiTelemetryProvider';

beforeEach(async () => {
  await disconnectWifi();
  resetWifiUrl();
  monitorStore.getState().reset();
});

afterEach(async () => {
  await disconnectWifi();
  monitorStore.getState().reset();
});

test('Connection screen renders Wi-Fi WebSocket controls and settings drawer', async () => {
  await render(<Connection />);

  expect(screen.getByRole('header', { name: t.wifi.title })).toBeTruthy();
  expect(screen.getByText(t.wifi.protocol)).toBeTruthy();
  expect(screen.queryAllByRole('switch')).toHaveLength(0);

  const input = screen.getByLabelText(t.wifi.addressLabel);
  expect(input.props.value).toBe(DEFAULT_ESP32_WS_URL);
  expect(
    screen.getByRole('button', { name: t.wifi.connect }),
  ).not.toBeDisabled();
  expect(screen.getByText(t.wifi.noPacket)).toBeTruthy();

  await fireEvent.press(
    screen.getByRole('button', { name: t.wifi.settings }),
  );
  expect(
    screen.getByRole('header', { name: t.wifi.settings }),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: t.common.close }));
  expect(
    screen.queryByRole('header', { name: t.wifi.settings }),
  ).toBeNull();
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
    DEFAULT_ESP32_WS_URL,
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
