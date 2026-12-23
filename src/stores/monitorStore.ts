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
  history: readonly number[];
  receptionTimes: readonly number[];
  receivedPacketCount: number;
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
  history: [],
  receptionTimes: [] as readonly number[],
  receivedPacketCount: 0,
};

export const createMonitorStore = (
  now: () => number = () => performance.now(),
) =>
  createStore<MonitorState>()((set, get) => ({
    ...initial,
    accept: (event) => {
      if (event.type === 'sample') {
        if (get().connection !== 'connected') return;
        const pitch =
          event.sample.data.status?.measuredPitch ??
          event.sample.data.tiltAngleDeg;
        const prev = get().latestTelemetry?.data;
        const restart =
          event.sample.source === 'simulation' &&
          (get().freshness === 'interrupted' ||
            prev?.status?.version !== event.sample.data.status?.version ||
            (prev?.timestamp != null &&
              event.sample.data.timestamp != null &&
              event.sample.data.timestamp < prev.timestamp));
        set({
          history:
            pitch == null
              ? []
              : [...(restart ? [] : get().history.slice(-59)), pitch],
          receptionTimes: [
            ...get().receptionTimes,
            event.sample.receivedAtMs,
          ].slice(-11),
          receivedPacketCount: get().receivedPacketCount + 1,
          latestTelemetry: event.sample,
          error: null,
          freshness: 'fresh',
        });
      } else if (event.type === 'error') {
        set({ error: event.message });
      } else if (event.status === 'connected') {
        set({
          connection: 'connected',
          latestTelemetry: null,
          history: [],
          receptionTimes: [],
          receivedPacketCount: 0,
          connectedAtMs: now(),
          freshness: 'awaiting',
        });
      } else if (event.status === 'disconnected') {
        set({
          ...initial,
          connection: 'disconnected',
          latestTelemetry: null,
          connectedAtMs: null,
          freshness: null,
        });
      } else {
        set({
          connection: event.status,
          latestTelemetry: null,
          history: [],
          receptionTimes: [],
          receivedPacketCount: 0,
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
