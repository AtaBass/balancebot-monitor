import { strings as t } from '../../i18n';
import {
  INTERRUPTION_THRESHOLD_MS,
  type ConnectionStatus,
} from '../../models/telemetry';
import type { TelemetryEvent, TelemetryProvider } from './TelemetryProvider';

import { parseSocketStatus } from './robotStatus';
export const DEFAULT_ESP32_SSID = 'Robot-ESP32';
export const DEFAULT_ESP32_HOST = '192.168.4.1';
export const DEFAULT_ESP32_PORT = 81;
export const DEFAULT_ESP32_PATH = '/telemetry';
export const DEFAULT_ESP32_WS_URL = `ws://${DEFAULT_ESP32_HOST}:${DEFAULT_ESP32_PORT}${DEFAULT_ESP32_PATH}`;

export interface WebSocketMessageEventLike {
  readonly data: unknown;
}

export interface WebSocketLike {
  readonly readyState: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: WebSocketMessageEventLike) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onclose: ((event: unknown) => void) | null;
  close(code?: number, reason?: string): void;
}

export interface WifiTelemetryConfig {
  url: string;
  connectTimeoutMs?: number;
  reconnectDelayMs?: number;
  autoReconnect?: boolean;
  now?: () => number;
  webSocketFactory?: (url: string) => WebSocketLike;
}

export type WifiUrlValidation =
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly error: string };

export function validateWifiTelemetryUrl(raw: string): WifiUrlValidation {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: t.errors.invalidWifiUrl };
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') ||
      parsed.hostname.length === 0
    ) {
      return { ok: false, error: t.errors.invalidWifiUrl };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: t.errors.invalidWifiUrl };
  }
}

/**
 * Read-only WebSocket telemetry adapter for ESP32 Wi-Fi communication.
 * Never sends movement or control frames back to the robot.
 */
export class WifiTelemetryProvider implements TelemetryProvider {
  readonly source = 'wifi' as const;

  private readonly url: string;
  private readonly connectTimeoutMs: number;
  private readonly reconnectDelayMs: number;
  private readonly autoReconnect: boolean;
  private readonly now: () => number;
  private readonly webSocketFactory: (url: string) => WebSocketLike;

  private status: ConnectionStatus = 'disconnected';
  private disposed = false;
  private manualDisconnect = false;
  private socket: WebSocketLike | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private dataTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<(event: TelemetryEvent) => void>();

  constructor(config: WifiTelemetryConfig) {
    this.url = config.url.trim();
    this.connectTimeoutMs = config.connectTimeoutMs ?? 5000;
    this.reconnectDelayMs = config.reconnectDelayMs ?? 2000;
    this.autoReconnect = config.autoReconnect ?? true;
    this.now = config.now ?? (() => performance.now());
    this.webSocketFactory =
      config.webSocketFactory ??
      ((targetUrl: string) =>
        new WebSocket(targetUrl) as unknown as WebSocketLike);
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  getUrl(): string {
    return this.url;
  }

  subscribe(listener: (event: TelemetryEvent) => void): () => void {
    this.assertActive();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async connect(): Promise<void> {
    this.assertActive();
    if (this.status === 'connected' || this.status === 'connecting') return;

    const validated = validateWifiTelemetryUrl(this.url);
    if (!validated.ok) {
      this.emit({
        type: 'error',
        code: 'INVALID_URL',
        message: validated.error,
        recoverable: true,
      });
      this.setStatus('error');
      return;
    }

    this.manualDisconnect = false;
    this.clearReconnectTimer();
    this.openSocket(validated.url, false);
  }

  async disconnect(): Promise<void> {
    if (this.disposed) return;
    this.manualDisconnect = true;
    this.clearTimers();
    this.detachAndCloseSocket();
    if (this.status !== 'disconnected') {
      this.setStatus('disconnected');
    }
  }

  async dispose(): Promise<void> {
    await this.disconnect();
    this.listeners.clear();
    this.disposed = true;
  }

  private openSocket(targetUrl: string, isReconnect: boolean): void {
    this.clearTimers();
    this.detachAndCloseSocket();
    this.setStatus(isReconnect ? 'reconnecting' : 'connecting');

    let socket: WebSocketLike;
    try {
      socket = this.webSocketFactory(targetUrl);
    } catch {
      this.emit({
        type: 'error',
        code: 'WIFI_SOCKET_ERROR',
        message: t.errors.wifiConnectionFailed,
        recoverable: true,
      });
      this.handleTransportFailure();
      return;
    }

    this.socket = socket;
    this.connectTimer = setTimeout(() => {
      if (this.socket !== socket || this.disposed || this.manualDisconnect) {
        return;
      }
      this.clearConnectTimer();
      this.detachAndCloseSocket();
      this.emit({
        type: 'error',
        code: 'WIFI_TIMEOUT',
        message: t.errors.wifiConnectTimeout,
        recoverable: true,
      });
      this.handleTransportFailure();
    }, this.connectTimeoutMs);

    socket.onopen = () => {
      if (this.socket !== socket || this.disposed || this.manualDisconnect) {
        return;
      }
      this.clearConnectTimer();
      this.setStatus('connected');
      this.armDataTimeout(socket);
    };

    let lastUptime: number | undefined;
    socket.onmessage = (event) => {
      if (this.socket !== socket || this.disposed || this.manualDisconnect) {
        return;
      }
      if (typeof event.data !== 'string') {
        this.emitInvalidTelemetry();
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(event.data);
      } catch {
        this.emitInvalidTelemetry();
        return;
      }
      const data = parseSocketStatus(parsed);
      if (!data) {
        this.emitInvalidTelemetry();
        return;
      }
      if (data.clock === 'uptime') {
        if (data.timestamp === lastUptime) return;
        lastUptime = data.timestamp ?? undefined;
      }
      this.armDataTimeout(socket);
      this.emit({
        type: 'sample',
        sample: {
          data,
          source:
            typeof parsed === 'object' &&
            parsed !== null &&
            'simulation' in parsed &&
            parsed.simulation === true
              ? 'simulation'
              : this.source,
          receivedAtMs: this.now(),
        },
      });
    };

    socket.onerror = () => {
      if (this.socket !== socket || this.disposed || this.manualDisconnect) {
        return;
      }
      this.emit({
        type: 'error',
        code: 'WIFI_SOCKET_ERROR',
        message: t.errors.wifiConnectionFailed,
        recoverable: true,
      });
    };

    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.clearTimers();
      this.socket = null;
      if (this.disposed || this.manualDisconnect) {
        if (this.status !== 'disconnected') {
          this.setStatus('disconnected');
        }
        return;
      }
      if (this.autoReconnect) {
        this.scheduleReconnect(targetUrl);
      } else {
        this.setStatus('disconnected');
      }
    };
  }

  private handleTransportFailure(): void {
    if (this.autoReconnect && !this.manualDisconnect && !this.disposed) {
      const validated = validateWifiTelemetryUrl(this.url);
      if (validated.ok) {
        this.scheduleReconnect(validated.url);
        return;
      }
    }
    this.setStatus('error');
  }

  private scheduleReconnect(targetUrl: string): void {
    this.clearReconnectTimer();
    this.setStatus('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.disposed || this.manualDisconnect) return;
      this.openSocket(targetUrl, true);
    }, this.reconnectDelayMs);
  }

  private detachAndCloseSocket(): void {
    const active = this.socket;
    if (!active) return;
    this.socket = null;
    active.onopen = null;
    active.onmessage = null;
    active.onerror = null;
    active.onclose = null;
    try {
      active.close();
    } catch {
      // Ignore socket close failures during teardown.
    }
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private armDataTimeout(socket: WebSocketLike): void {
    if (this.dataTimer !== null) clearTimeout(this.dataTimer);
    // Exactly 2 seconds is allowed; invalid frames never extend this deadline.
    this.dataTimer = setTimeout(() => {
      this.dataTimer = null;
      if (this.socket !== socket || this.disposed || this.manualDisconnect)
        return;
      this.detachAndCloseSocket();
      this.emit({
        type: 'error',
        code: 'WIFI_DATA_TIMEOUT',
        message: t.errors.wifiDataTimeout,
        recoverable: true,
      });
      this.handleTransportFailure();
    }, INTERRUPTION_THRESHOLD_MS + 1);
  }

  private clearTimers(): void {
    if (this.dataTimer !== null) {
      clearTimeout(this.dataTimer);
      this.dataTimer = null;
    }
    this.clearConnectTimer();
    this.clearReconnectTimer();
  }

  private emitInvalidTelemetry(): void {
    this.emit({
      type: 'error',
      code: 'INVALID_TELEMETRY',
      message: t.errors.invalidTelemetry,
      recoverable: true,
    });
  }

  private assertActive(): void {
    if (this.disposed) throw new Error(t.errors.disposed);
  }

  private setStatus(status: ConnectionStatus): void {
    this.status = status;
    this.emit({ type: 'connection', status });
  }

  private emit(event: TelemetryEvent): void {
    this.listeners.forEach((listener) => listener(event));
  }
}
