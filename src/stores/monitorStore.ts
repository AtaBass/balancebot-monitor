import { createStore } from 'zustand/vanilla';
import {
  telemetryFreshness,
  type ConnectionStatus,
  type TelemetryFreshness,
  type TelemetrySample,
} from '../models/telemetry';
import type {
  TelemetryEvent,
  TelemetryProvider,
} from '../services/telemetry/TelemetryProvider';

interface MonitorState {
  connection: ConnectionStatus;
  latestTelemetry: TelemetrySample | null;
  connectedAtMs: number | null;
  freshness: TelemetryFreshness | null;
  error: string | null;
  accept: (event: TelemetryEvent) => void;
  refreshFreshness: (nowMs?: number) => void;
  reset: () => void;
}

const initial = {
  connection: 'disconnected' as const,
  latestTelemetry: null,
  connectedAtMs: null,
  freshness: null,
  error: null,
};

export const createMonitorStore = (
  now: () => number = () => performance.now(),
) =>
  createStore<MonitorState>()((set, get) => ({
    ...initial,
    accept: (event) => {
      if (event.type === 'sample') {
        set({
          latestTelemetry: event.sample,
          error: null,
          freshness: 'fresh',
        });
      } else if (event.type === 'error') {
        set({ error: event.message });
      } else if (event.status === 'connected') {
        set({
          connection: 'connected',
          connectedAtMs: now(),
          freshness: 'awaiting',
          error: null,
        });
      } else if (event.status === 'disconnected') {
        set({
          connection: 'disconnected',
          latestTelemetry: null,
          connectedAtMs: null,
          freshness: null,
        });
      } else {
        set({
          connection: event.status,
          connectedAtMs: null,
          freshness: null,
        });
      }
    },
    refreshFreshness: (nowMs) => {
      const { connection, connectedAtMs, latestTelemetry, freshness } = get();
      if (connection !== 'connected' || connectedAtMs === null) return;
      const next = telemetryFreshness(
        nowMs ?? now(),
        connectedAtMs,
        latestTelemetry?.receivedAtMs ?? null,
      );
      if (next !== freshness) {
        set({ freshness: next });
      }
    },
    reset: () => set(initial),
  }));

/** Composition boundary shared by mock, BLE and Wi-Fi implementations. */
export function bindTelemetry(
  provider: TelemetryProvider,
  store: ReturnType<typeof createMonitorStore>,
) {
  store.getState().reset();
  store.getState().accept({ type: 'connection', status: provider.getStatus() });
  return provider.subscribe(store.getState().accept);
}
