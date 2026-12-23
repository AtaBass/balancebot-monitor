import { strings as t } from '../../i18n';
import {
  INTERRUPTION_THRESHOLD_MS,
  TELEMETRY_INTERVAL_MS,
  type ConnectionStatus,
} from '../../models/telemetry';
import type { TelemetryEvent, TelemetryProvider } from './TelemetryProvider';
import { parseRobotStatus } from './robotStatus';
import {
  DEFAULT_ESP32_HOST,
  validateWifiTelemetryUrl,
  type WifiUrlValidation,
} from './WifiTelemetryProvider';

export const DEFAULT_API_URL = 'http://' + DEFAULT_ESP32_HOST + '/api';

// Several GET paths on this firmware actuate motors. Allow only status reads.
export function validateMonitorUrl(raw: string): WifiUrlValidation {
  const invalid = { ok: false, error: t.errors.invalidWifiUrl } as const;
  try {
    const url = new URL(raw.trim());
    if (url.username || url.password || url.hash || url.search || !url.hostname)
      return invalid;
    if (['ws:', 'wss:'].includes(url.protocol))
      return validateWifiTelemetryUrl(raw);
    if (
      ['http:', 'https:'].includes(url.protocol) &&
      ['/api', '/durum'].includes(url.pathname)
    )
      return { ok: true, url: url.toString() };
  } catch {
    return invalid;
  }
  return invalid;
}

export class HttpTelemetryProvider implements TelemetryProvider {
  readonly source = 'wifi' as const;
  private status: ConnectionStatus = 'disconnected';
  private listeners = new Set<(event: TelemetryEvent) => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private deadline: ReturnType<typeof setTimeout> | undefined;
  private request: AbortController | null = null;
  private lastTime: number | null = null;
  private disposed = false;
  constructor(
    private readonly url: string,
    private readonly read: (
      url: string,
      init: RequestInit,
    ) => Promise<Response> = (url, init) => fetch(url, init),
  ) {}
  getStatus() {
    return this.status;
  }
  subscribe(listener: (event: TelemetryEvent) => void) {
    if (this.disposed) throw new Error(t.errors.disposed);
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  private emit(event: TelemetryEvent) {
    this.listeners.forEach((fn) => fn(event));
  }
  private transition(status: ConnectionStatus) {
    this.status = status;
    this.emit({ type: 'connection', status });
  }
  async connect() {
    if (this.disposed) throw new Error(t.errors.disposed);
    if (this.status !== 'disconnected') return;
    const checked = validateMonitorUrl(this.url);
    if (!checked.ok || !checked.url.startsWith('http')) {
      this.transition('error');
      this.emit({
        type: 'error',
        code: 'INVALID_URL',
        message: t.errors.invalidWifiUrl,
        recoverable: true,
      });
      return;
    }
    this.lastTime = null;
    this.transition('connecting');
    this.start();
  }
  private start() {
    this.armDeadline();
    void this.poll();
  }
  private stop() {
    clearTimeout(this.timer);
    clearTimeout(this.deadline);
    this.request?.abort();
    this.request = null;
  }
  private armDeadline() {
    clearTimeout(this.deadline);
    this.deadline = setTimeout(() => {
      this.stop();
      this.transition('reconnecting');
      this.emit({
        type: 'error',
        code: 'WIFI_DATA_TIMEOUT',
        message: t.errors.wifiDataTimeout,
        recoverable: true,
      });
      this.timer = setTimeout(() => this.start(), 2000);
    }, INTERRUPTION_THRESHOLD_MS + 1);
  }
  private async poll() {
    const controller = new AbortController();
    this.request = controller;
    const start = performance.now();
    let invalid = false;
    try {
      const response = await this.read(this.url, {
        method: 'GET',
        signal: controller.signal,
        redirect: 'error',
        cache: 'no-store',
        credentials: 'omit',
      });
      if (!response.ok || response.redirected) throw new Error();
      invalid = true;
      const payload: unknown = await response.json();
      const simulated =
        typeof payload === 'object' &&
        payload !== null &&
        'simulation' in payload &&
        payload.simulation === true;
      const data = parseRobotStatus(payload);
      if (this.request !== controller) return;
      if (!data) throw new Error();
      if (data.timestamp === null || data.timestamp !== this.lastTime) {
        this.lastTime = data.timestamp;
        this.armDeadline();
        if (this.status !== 'connected') this.transition('connected');
        this.emit({
          type: 'sample',
          sample: {
            data,
            source: simulated ? 'simulation' : this.source,
            receivedAtMs: performance.now(),
          },
        });
      }
    } catch {
      if (this.request === controller)
        this.emit({
          type: 'error',
          code: invalid ? 'INVALID_TELEMETRY' : 'HTTP_ERROR',
          message: invalid
            ? t.errors.invalidTelemetry
            : t.errors.wifiConnectionFailed,
          recoverable: true,
        });
    } finally {
      if (this.request === controller) {
        this.request = null;
        this.timer = setTimeout(
          () => void this.poll(),
          Math.max(0, TELEMETRY_INTERVAL_MS - (performance.now() - start)),
        );
      }
    }
  }
  async disconnect() {
    this.stop();
    this.transition('disconnected');
  }
  async dispose() {
    this.disposed = true;
    await this.disconnect();
    this.listeners.clear();
  }
}
