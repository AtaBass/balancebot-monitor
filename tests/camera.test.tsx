import { beforeEach, expect, jest, test } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import Camera from '../app/camera';
import { strings as t } from '../src/i18n';

const mockRequestPermission = jest.fn(async () => ({
  granted: false,
  canAskAgain: true,
}));
let mockPermissionState: { granted: boolean; canAskAgain: boolean } | null = {
  granted: false,
  canAskAgain: true,
};

jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    useEffect(cb, [cb]);
  },
}));

jest.mock('expo-camera', () => {
  const { View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    useCameraPermissions: () => [mockPermissionState, mockRequestPermission],
    CameraView: (props: Record<string, unknown>) => (
      <View testID="camera-view" {...props} />
    ),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockPermissionState = { granted: false, canAskAgain: true };
});

test('auto-requests camera permission once when missing and supports manual retry', async () => {
  await render(<Camera />);

  expect(mockRequestPermission).toHaveBeenCalledTimes(1);
  expect(screen.getByText(t.camera.permissionRequired)).toBeTruthy();

  const button = screen.getByRole('button', {
    name: t.camera.requestPermission,
  });
  await fireEvent.press(button);
  expect(mockRequestPermission).toHaveBeenCalledTimes(2);
});

test('offers OS settings button without auto-prompting when permanently denied', async () => {
  mockPermissionState = { granted: false, canAskAgain: false };
  const openSettingsSpy = jest
    .spyOn(Linking, 'openSettings')
    .mockResolvedValue();

  await render(<Camera />);

  expect(mockRequestPermission).not.toHaveBeenCalled();
  expect(screen.getByText(t.camera.deniedPermanent)).toBeTruthy();

  await fireEvent.press(
    screen.getByRole('button', { name: t.camera.openSettings }),
  );
  expect(openSettingsSpy).toHaveBeenCalledTimes(1);
  openSettingsSpy.mockRestore();
});

test('renders live CameraView when camera permission is granted', async () => {
  mockPermissionState = { granted: true, canAskAgain: true };

  await render(<Camera />);

  expect(mockRequestPermission).not.toHaveBeenCalled();
  expect(screen.getByTestId('camera-view')).toBeTruthy();
  expect(screen.getByText(t.camera.active)).toBeTruthy();
});
