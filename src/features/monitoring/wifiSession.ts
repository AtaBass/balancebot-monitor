import { Platform, PermissionsAndroid, type Permission } from 'react-native';
import { strings as t } from '../../i18n';
import { startStream, requiresLocalPermission } from './udp';
import { createRecorder, loadLogs } from '../logs/recorder';
import { create } from 'zustand';
import {
  WifiTelemetryProvider,
  type WifiTelemetryConfig,
} from '../../services/telemetry/WifiTelemetryProvider';
import { bindTelemetry } from '../../stores/monitorStore';
import { monitorStore } from './useDashboardData';

import {
  DEFAULT_API_URL,
  HttpTelemetryProvider,
  validateMonitorUrl,
} from '../../services/telemetry/HttpTelemetryProvider';
import type { TelemetryProvider } from '../../services/telemetry/TelemetryProvider';
import { MockTelemetryProvider } from '../../services/telemetry/MockTelemetryProvider';
import {
  simulationAt,
  type DemoPhase,
} from '../../services/telemetry/simulation';
import { replayStepMs } from '../../services/telemetry/replay';
interface WifiSessionState {
  demoActive: boolean;
  demoPhase: DemoPhase | null;
  url: string;
  setUrl: (url: string) => void;
}

export const useWifiSessionStore = create<WifiSessionState>((set) => ({
  demoActive: false,
  demoPhase: null,
  url: DEFAULT_API_URL,
  setUrl: (url) => set({ url }),
}));

let generation = 0;
let activeProvider: TelemetryProvider | null = null;
let activeUnsubscribe: (() => void) | null = null;
let watchdogTimer: ReturnType<typeof setInterval> | null = null;

function stopWatchdog(): void {
  if (watchdogTimer !== null) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

export async function disconnectWifi(): Promise<void> {
  generation++;
  useWifiSessionStore.setState({
    demoActive: false,
    demoPhase: null,
  });
  stopWatchdog();
  if (activeUnsubscribe) {
    activeUnsubscribe();
    activeUnsubscribe = null;
  }
  let cleanup: Promise<void> | undefined;
  if (activeProvider) {
    const provider = activeProvider;
    activeProvider = null;
    cleanup = provider.dispose();
  }
  if (monitorStore.getState().connection !== 'disconnected') {
    monitorStore.getState().accept({
      type: 'connection',
      status: 'disconnected',
    });
  }
  await cleanup;
}

export async function connectWifi(
  rawUrl?: string,
  webSocketFactory?: WifiTelemetryConfig['webSocketFactory'],
): Promise<void> {
  const candidate = rawUrl ?? useWifiSessionStore.getState().url;
  const validated = validateMonitorUrl(candidate);
  if (!validated.ok) {
    monitorStore.getState().accept({
      type: 'error',
      code: 'INVALID_URL',
      message: validated.error,
      recoverable: true,
    });
    return;
  }

  const pending = disconnectWifi();
  const token = generation;
  await pending;
  if (token !== generation) return;
  if (
    Platform.OS === 'android' &&
    Platform.Version >= 37 &&
    requiresLocalPermission()
  ) {
    const permission = 'android.permission.ACCESS_LOCAL_NETWORK' as Permission;
    const allowed = await PermissionsAndroid.request(permission).catch(
      () => null,
    );
    if (token !== generation) return;
    if (allowed !== PermissionsAndroid.RESULTS.GRANTED) {
      monitorStore.getState().accept({
        type: 'error',
        code: 'NETWORK_PERMISSION',
        message: t.stream.permission,
        recoverable: true,
      });
      return;
    }
  }
  await loadLogs();
  if (token !== generation) return;
  useWifiSessionStore.getState().setUrl(validated.url);

  const provider = validated.url.startsWith('http')
    ? new HttpTelemetryProvider(validated.url)
    : new WifiTelemetryProvider({
        url: validated.url,
        ...(webSocketFactory ? { webSocketFactory } : {}),
      });
  activeProvider = provider;
  const unbind = bindTelemetry(provider, monitorStore);
  const recorder = createRecorder(validated.url);
  let stopUdp: (() => void) | undefined;
  const stopLogging = provider.subscribe((event) => {
    recorder.accept(event);
    if (event.type === 'error') return;
    if (
      event.type === 'sample' &&
      event.sample.source === 'wifi' &&
      validated.url === DEFAULT_API_URL &&
      event.sample.data.status?.version === 1 &&
      event.sample.data.tiltAngleDeg !== null &&
      event.sample.data.status.mode !== 'GUVENLI'
    ) {
      stopUdp ??= startStream(recorder.recordUdp);
    } else {
      stopUdp?.();
      stopUdp = undefined;
    }
  });
  activeUnsubscribe = () => {
    unbind();
    stopUdp?.();
    stopLogging();
    recorder.stop();
  };
  watchdogTimer = setInterval(() => {
    monitorStore.getState().refreshFreshness();
  }, 500);

  await provider.connect();
}

export function resetWifiUrl(): void {
  useWifiSessionStore.getState().setUrl(DEFAULT_API_URL);
}

export async function startDemo() {
  const pending = disconnectWifi();
  const token = generation;
  await pending;
  if (token !== generation) return;
  const provider = new MockTelemetryProvider();
  activeProvider = provider;
  useWifiSessionStore.setState({ demoActive: true, demoPhase: 'recording' });
  const unbind = bindTelemetry(provider, monitorStore);
  const started = performance.now();
  const tick = () => {
    const { phase, data } = simulationAt(
      Math.floor(performance.now() - started),
    );
    if (phase !== useWifiSessionStore.getState().demoPhase)
      useWifiSessionStore.setState({ demoPhase: phase });
    if (data) provider.pushNormalized(data);
    else monitorStore.getState().refreshFreshness();
  };
  let timer: ReturnType<typeof setInterval> | undefined;
  activeUnsubscribe = () => {
    clearInterval(timer);
    unbind();
  };
  await provider.connect();
  if (token !== generation) return;
  tick();
  timer = setInterval(tick, replayStepMs);
}
