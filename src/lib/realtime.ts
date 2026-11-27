import { getAuthToken, onAuthTokenChange } from './api.ts';

type EventHandler = (payload: unknown) => void;

class TarajiRealtimeClient {
  private ws: WebSocket | null = null;
  private listeners = new Map<string, Set<EventHandler>>();
  private reconnectDelay = 1200;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private failedAttempts = 0;
  private started = false;
  private clientId: string | null = null;

  constructor() {
    onAuthTokenChange((token) => {
      this.send('auth:identify', { token: token || '' });
    });
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.connect();
  }

  getClientId(): string | null {
    return this.clientId;
  }

  private resolveWsUrl(): string {
    const customWs = import.meta.env.VITE_WS_URL?.trim();
    if (customWs) return customWs;
    const apiBase = import.meta.env.VITE_API_URL?.trim();
    if (apiBase) {
      return apiBase.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws';
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  private startFastPollingFallback(): void {
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => {
      this.emitLocal('ws:poll', { ok: true });
    }, 2500);
  }

  private stopFastPollingFallback(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private connect(): void {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    try {
      const ws = new WebSocket(this.resolveWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        this.failedAttempts = 0;
        this.reconnectDelay = 1200;
        this.stopFastPollingFallback();
        const token = getAuthToken();
        if (token) {
          this.send('auth:identify', { token });
        }
        this.emitLocal('ws:connected', { connected: true });
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data));
          if (parsed && typeof parsed.event === 'string') {
            if (parsed.event === 'state:sync' && parsed.payload?.clientId) {
              this.clientId = parsed.payload.clientId;
            }
            this.emitLocal(parsed.event, parsed.payload);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        this.failedAttempts += 1;
        this.emitLocal('ws:connected', { connected: false });
        // On serverless hosts like Vercel where WS isn't supported, enable fast HTTP polling
        if (this.failedAttempts >= 2) {
          this.startFastPollingFallback();
        }
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      this.startFastPollingFallback();
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.reconnectDelay = Math.min(15000, Math.round(this.reconnectDelay * 1.5));
      this.connect();
    }, this.reconnectDelay);
  }

  private emitLocal(event: string, payload: unknown): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  }

  on(event: string, handler: EventHandler): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }

  send(event: string, payload: Record<string, unknown> = {}): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ event, payload }));
    }
  }
}

export const realtime = new TarajiRealtimeClient();
