import { expect, jest, test } from '@jest/globals';
import { startStream, useUdp } from '../src/features/monitoring/udp';
import { strings as t } from '../src/i18n';
const mockHandlers = new Map<
  string,
  (value: { bytes: number[]; token: number }) => void
>();
let mockToken = 0;
jest.mock('expo', () => ({
  requireOptionalNativeModule: () => ({
    start(token: number) {
      mockToken = token;
    },
    stop() {},
    addListener(
      name: string,
      fn: (value: { bytes: number[]; token: number }) => void,
    ) {
      mockHandlers.set(name, fn);
      return {
        remove() {
          mockHandlers.delete(name);
        },
      };
    },
  }),
}));
test('records each sample, limits UI updates and releases stale UDP on timeout and stop', () => {
  jest.useFakeTimers();
  const record = jest.fn();
  const stop = startStream(record);
  try {
    const bytes = new Uint8Array(228);
    bytes.set([82, 66, 84, 49, 2]);
    bytes[120] = 5;
    bytes[124] = 1;
    const send = (token: number) =>
      mockHandlers.get('packet')!({ bytes: Array.from(bytes), token });
    send(mockToken - 1);
    expect(record).not.toHaveBeenCalled();
    send(mockToken);
    expect(record).toHaveBeenCalledTimes(2);
    expect(useUdp.getState().row).toBeNull();
    jest.advanceTimersByTime(100);
    expect(useUdp.getState()).toMatchObject({
      message: t.stream.live,
      count: 2,
    });
    expect(useUdp.getState().row?.[1]).toBe(1);
    jest.advanceTimersByTime(2000);
    expect(useUdp.getState()).toMatchObject({
      message: t.stream.lost,
      row: null,
    });
  } finally {
    stop();
    jest.useRealTimers();
  }
  expect(mockHandlers.size).toBe(0);
  expect(useUdp.getState().count).toBe(0);
});
