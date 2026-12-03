import { monitorStore } from '../src/features/monitoring/useDashboardData';
import { jest, test, expect, beforeEach } from '@jest/globals';
import { render, screen, fireEvent } from '@testing-library/react-native';
import Camera from '../app/camera';
import Tests from '../app/tests';
import Reports from '../app/reports';
import Connection from '../app/connection';
import { strings as t, formatNumber } from '../src/i18n';
import { usePresentationStore } from '../src/stores/presentationStore';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(cb, [cb]);
  },
}));
jest.mock('expo-camera', () => {
  const { View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    useCameraPermissions: () => [
      { granted: false, canAskAgain: true },
      jest.fn(async () => ({ granted: false, canAskAgain: true })),
    ],
    CameraView: (props: Record<string, unknown>) => (
      <View testID="camera-view" {...props} />
    ),
  };
});
beforeEach(() => {
  usePresentationStore.setState({ selectedTask: null });
  monitorStore.getState().reset();
});
test.each([
  [Camera, t.camera.title],
  [Tests, t.tests.title],
  [Reports, t.reports.title],
  [Connection, t.wifi.title],
] as const)('screen renders Turkish title', async (Component, title) => {
  await render(<Component />);
  expect(screen.getByRole('header', { name: title })).toBeTruthy();
  expect(screen.queryByText(/STAGE|FOUNDATION|University/)).toBeNull();
});
test('test details select a task without starting an evaluation', async () => {
  await render(<Tests />);
  await fireEvent.press(
    screen.getByRole('button', {
      name: `${t.tests.tasks.charging.title} · ${t.common.details}`,
    }),
  );
  expect(usePresentationStore.getState().selectedTask).toBe('charging');
  expect(screen.getByRole('button', { name: t.tests.start })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: t.common.close }));
  expect(usePresentationStore.getState().selectedTask).toBeNull();
});
test('settings has no mock or animation switches', async () => {
  await render(<Connection />);
  expect(screen.queryAllByRole('switch')).toHaveLength(0);
});
test('numbers use Turkish decimal separator', () =>
  expect(formatNumber(-12.5)).toBe('-12,5'));

test('Wi-Fi connection tab renders connect action and settings can be opened', async () => {
  await render(<Connection />);
  expect(
    screen.getByRole('button', { name: t.wifi.connect }),
  ).not.toBeDisabled();
  expect(screen.getByText(t.wifi.noPacket)).toBeTruthy();
  expect(screen.queryByText('%76')).toBeNull();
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

test('connection details distinguish unavailable reception from disconnection', async () => {
  await render(<Connection />);
  expect(screen.getByText(t.wifi.statusDetails)).toBeTruthy();
  expect(screen.getByText(t.wifi.properties)).toBeTruthy();
  expect(screen.getByText(t.wifi.noReception)).toBeTruthy();
  expect(screen.getByText(t.wifi.defaultSsid)).toBeTruthy();
});
