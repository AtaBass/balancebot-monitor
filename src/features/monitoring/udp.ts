import { requireOptionalNativeModule } from 'expo';
import { create } from 'zustand';
import { decodeRbt1, StreamStats } from '../../services/telemetry/rbt1';
import { INTERRUPTION_THRESHOLD_MS } from '../../models/telemetry';
import { strings as t } from '../../i18n';

interface UdpBridge {
  targetSdk?(): number;
  start(token: number): void;
  stop(): void;
  addListener(
    event: 'packet' | 'failure',
    callback: (message: { token: number; bytes: number[] }) => void,
  ): { remove(): void };
}
const bridge = requireOptionalNativeModule<UdpBridge>('RobotUdp');
export const requiresLocalPermission = () => (bridge?.targetSdk?.() ?? 0) >= 37;
const udpAvailable = !!bridge;
const initial = {
  row: null as number[] | null,
  message: udpAvailable ? t.stream.off : t.stream.unsupported,
  count: 0,
  gaps: 0,
  resets: 0,
  hz: null as number | null,
  dropped: null as number | null,
  invalid: 0,
};
export const useUdp = create(() => initial);
let generation = 0;
export function startStream(record: (row: number[]) => void) {
  if (!bridge) return () => {};
  const token = ++generation;
  let latest: number[] | null = null;
  let dirty = false,
    invalid = 0,
    dropped: number | null = null;
  let at = performance.now();
  const stats = new StreamStats();
  useUdp.setState({ ...initial, message: t.stream.wait });
  const receive = bridge.addListener('packet', (msg) => {
    if (msg.token !== token) return;
    const data = decodeRbt1(Uint8Array.from(msg.bytes));
    if (!data) {
      invalid++;
      return;
    }
    dropped = data.dropped;
    for (const row of data.rows) {
      if (!stats.push(row)) continue;
      latest = row;
      dirty = true;
      at = performance.now();
      record(row);
    }
  });
  // Bound React work independently of the 200 Hz recorder.
  const timer = setInterval(() => {
    if (invalid !== useUdp.getState().invalid) useUdp.setState({ invalid });
    if (performance.now() - at > INTERRUPTION_THRESHOLD_MS) {
      if (useUdp.getState().message !== t.stream.lost)
        useUdp.setState({ row: null, message: t.stream.lost, hz: null });
      return;
    }
    if (!dirty) return;
    dirty = false;
    const { count, hz, resets, gaps } = stats;
    useUdp.setState({
      row: latest,
      count,
      hz,
      resets,
      gaps,
      dropped,
      invalid,
      message: t.stream.live,
    });
  }, 100);
  const failure = bridge.addListener('failure', (msg) => {
    if (msg.token === token) fail();
  });
  function stop() {
    clearInterval(timer);
    receive.remove();
    failure.remove();
    bridge?.stop();
    useUdp.setState(initial);
  }
  function fail() {
    stop();
    useUdp.setState({ message: t.stream.failure });
  }
  try {
    bridge.start(token);
  } catch {
    fail();
  }
  return stop;
}
