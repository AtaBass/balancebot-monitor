import { balanceEvents, type BalanceEvent } from '../../models/balance';
import type { RobotTelemetry, TelemetrySample } from '../../models/telemetry';
import { overlaySample, csvHeader } from '../../services/telemetry/rbt1';
import { create } from 'zustand';
import type { TelemetryEvent } from '../../services/telemetry/TelemetryProvider';
import * as storage from './storage';

export interface LogSession {
  id: string;
  number: number;
  start: number;
  last: number;
  end: number | null;
  count: number;
  events?: BalanceEvent[];
  udpCount?: number;
  udpPages?: number;
  endpoint: string;
  reason: 'manual' | 'lost' | null;
}
export interface Entry {
  at: number;
  sample: TelemetrySample;
}
export const pageSize = 30;
interface History {
  sessions: LogSession[];
  active: string | null;
  failed: boolean;
}
export const useLogs = create<History>(() => ({
  sessions: [],
  active: null,
  failed: false,
}));
let loaded: Promise<void> | undefined;
function failed() {
  useLogs.setState({ failed: true });
}
export function loadLogs() {
  return (loaded ??= (async () => {
    const sessions: LogSession[] = [];
    for (const key of await storage.keys()) {
      try {
        const item: LogSession = JSON.parse(await storage.read(key));
        if (
          item.id !== key ||
          !Number.isSafeInteger(item.count) ||
          item.count < 1
        )
          throw new Error();
        sessions.push(item);
      } catch {
        failed();
      }
    }
    let highest = sessions.reduce((max, s) => Math.max(max, s.number || 0), 0);
    for (const session of sessions.sort((a, b) => a.start - b.start)) {
      if (!session.number) {
        session.number = ++highest;
        save(session);
      }
    }
    useLogs.setState((state) => {
      const ids = new Set(state.sessions.map((s) => s.id));
      return {
        sessions: [
          ...state.sessions,
          ...sessions.filter((s) => !ids.has(s.id)),
        ].sort((a, b) => b.number - a.number),
      };
    });
  })().catch(failed));
}
let pending = Promise.resolve();
function save(s: LogSession, entries?: Entry[], committed?: () => void) {
  pending = pending
    .then(async () => {
      if (entries)
        await storage.write(
          pageKey(s.id, Math.floor((s.count - 1) / pageSize)),
          JSON.stringify(entries),
        );
      await storage.write(s.id, JSON.stringify(s));
      committed?.();
    })
    .catch(failed);
}
const pageKey = (id: string, index: number) => 'data-' + id + '-' + index;
export async function readPage(id: string, index: number): Promise<Entry[]> {
  await pending;
  return JSON.parse(await storage.read(pageKey(id, index)));
}
export function createRecorder(url: string) {
  let current: LogSession | null = null;
  let page: Entry[] = [];
  let connectedAt: number | null = null;
  let rows: string[] = [];
  let detect = balanceEvents();
  let http: RobotTelemetry | null = null;
  function observe(data: RobotTelemetry, at: number) {
    if (!current) return;
    const event = detect(data, at);
    if (!event) return;
    current = { ...current, events: [...(current.events ?? []), event] };
  }
  function flush() {
    if (!current || !rows.length) return;
    const index = current.udpPages ?? 0;
    const csv = [csvHeader, ...rows].join('\n');
    const key = udpKey(current.id, index);
    current = {
      ...current,
      udpPages: index + 1,
      udpCount: (current.udpCount ?? 0) + rows.length,
    };
    rows = [];
    pending = pending.then(() => storage.write(key, csv)).catch(failed);
    save(current);
  }
  function recordUdp(row: number[]) {
    if (!current) return;
    if (http && row.length === 32)
      observe(overlaySample(http, row), Date.now());
    rows.push(row.join(','));
    if (rows.length >= 200) flush();
  }
  function finish(reason: LogSession['reason']) {
    http = null;
    detect = balanceEvents();
    connectedAt = null;
    if (!current) return;
    flush();
    const closed = { ...current, end: Date.now(), reason };
    useLogs.setState({ active: null });
    save(closed, undefined, () =>
      useLogs.setState((state) => ({
        sessions: state.sessions.map((s) => (s.id === closed.id ? closed : s)),
      })),
    );
    current = null;
    page = [];
    return pending;
  }
  function accept(event: TelemetryEvent) {
    if (event.type === 'connection') {
      if (event.status === 'connected') connectedAt = Date.now();
      else finish('lost');
      return;
    }
    if (event.type !== 'sample' || connectedAt === null) return;
    if (event.sample.source !== 'wifi') {
      finish('lost');
      return;
    }
    const at = Date.now();
    if (!current) {
      void loadLogs();
      current = {
        number: (useLogs.getState().sessions[0]?.number ?? 0) + 1,
        id: 'session-' + at + '-' + Math.random().toString(36).slice(2),
        start: connectedAt,
        last: at,
        end: null,
        reason: null,
        count: 0,
        endpoint: url,
      };
    }
    http = event.sample.data;
    observe(http, at);
    if (current.count % pageSize === 0) page = [];
    page = [...page, { at, sample: event.sample }];
    const next: LogSession = { ...current, last: at, count: current.count + 1 };
    current = next;
    useLogs.setState((state) => ({
      active: next.id,
      sessions: [next, ...state.sessions.filter((s) => s.id !== next.id)],
    }));
    save(next, page);
  }
  return { accept, recordUdp, stop: () => finish('manual') };
}

function udpKey(id: string, index: number) {
  return 'udp-' + id + '-' + index + '.csv';
}
export async function readUdp(id: string, index: number) {
  await pending;
  return storage.read(udpKey(id, index));
}
