import { create } from 'zustand';
import {
  DEFAULT_ESP32_WS_URL,
  validateWifiTelemetryUrl,
  WifiTelemetryProvider,
  type WifiTelemetryConfig,
} from '../../services/telemetry/WifiTelemetryProvider';
import { bindTelemetry } from '../../stores/monitorStore';
import { monitorStore } from './useDashboardData';

interface WifiSessionState {
  url: string;
  setUrl: (url: string) => void;
}

export const useWifiSessionStore = create<WifiSessionState>((set) => ({
  url: DEFAULT_ESP32_WS_URL,
  setUrl: (url) => set({ url }),
}));

let activeProvider: WifiTelemetryProvider | null = null;
let activeUnsubscribe: (() => void) | null = null;
let watchdogTimer: ReturnType<typeof setInterval> | null = null;

function stopWatchdog(): void {
  if (watchdogTimer !== null) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

export async function disconnectWifi(): Promise<void> {
  stopWatchdog();
  if (activeUnsubscribe) {
    activeUnsubscribe();
    activeUnsubscribe = null;
  }
  if (activeProvider) {
    const provider = activeProvider;
    activeProvider = null;
    await provider.dispose();
  }
  if (monitorStore.getState().connection !== 'disconnected') {
    monitorStore.getState().accept({
      type: 'connection',
      status: 'disconnected',
    });
  }
}

export async function connectWifi(
  rawUrl?: string,
  webSocketFactory?: WifiTelemetryConfig['webSocketFactory'],
): Promise<void> {
  const candidate = rawUrl ?? useWifiSessionStore.getState().url;
  const validated = validateWifiTelemetryUrl(candidate);
  if (!validated.ok) {
    monitorStore.getState().accept({
      type: 'error',
      code: 'INVALID_URL',
      message: validated.error,
      recoverable: true,
    });
    return;
  }

  await disconnectWifi();
  useWifiSessionStore.getState().setUrl(validated.url);

  const provider = new WifiTelemetryProvider({
    url: validated.url,
    ...(webSocketFactory ? { webSocketFactory } : {}),
  });
  activeProvider = provider;
  activeUnsubscribe = bindTelemetry(provider, monitorStore);
  watchdogTimer = setInterval(() => {
    monitorStore.getState().refreshFreshness();
  }, 500);

  await provider.connect();
}

export function resetWifiUrl(): void {
  useWifiSessionStore.getState().setUrl(DEFAULT_ESP32_WS_URL);
}
