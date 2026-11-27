import crypto from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import {
  parseCookies,
  SESSION_COOKIE_NAME,
  verifySessionToken,
  type AuthPayload,
} from './security.ts';
import { loadDb, saveDb, type StoredLiveParticipant } from './store.ts';

interface ClientConnection {
  clientId: string;
  ws: WebSocket;
  auth: AuthPayload | null;
  liveId: string | null;
}

const clients = new Map<string, ClientConnection>();

function sendJson(ws: WebSocket, event: string, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ event, payload }));
  }
}

export function broadcastEvent(event: string, payload: unknown): void {
  const message = JSON.stringify({ event, payload });
  for (const conn of clients.values()) {
    if (conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(message);
    }
  }
}

export function getRoomParticipantsArray(liveId: string): StoredLiveParticipant[] {
  const db = loadDb();
  return db.liveParticipants.filter((p) => p.liveId === liveId);
}

export function broadcastLivePresence(liveId: string): void {
  const participants = getRoomParticipantsArray(liveId);
  broadcastEvent('live:participants', { liveId, participants });
}

function leaveCurrentRoom(conn: ClientConnection): void {
  if (!conn.liveId) return;
  const oldLiveId = conn.liveId;
  conn.liveId = null;
  const db = loadDb();
  const before = db.liveParticipants.length;
  db.liveParticipants = db.liveParticipants.filter(
    (p) => !(p.liveId === oldLiveId && p.clientId === conn.clientId)
  );
  if (db.liveParticipants.length !== before) {
    saveDb(db);
    broadcastLivePresence(oldLiveId);
  }
}

export function getPublicMatchesPayload() {
  const db = loadDb();
  return [...db.matches]
    .sort((a, b) => `${a.matchDate} ${a.matchTime}`.localeCompare(`${b.matchDate} ${b.matchTime}`))
    .map((m) => ({
      id: m.id,
      opponent: m.opponent,
      opponentLogoUrl: m.opponentLogoUrl,
      competition: m.competition,
      matchDate: m.matchDate,
      matchTime: m.matchTime,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      matchMinute: m.matchMinute,
      matchPeriod: m.matchPeriod,
      sourceName: m.sourceName,
      isLive: m.isLive,
      hasStream: Boolean(m.streamUrl),
      createdAt: m.createdAt,
    }));
}

export function getPublicLivesPayload() {
  const db = loadDb();
  return [...db.lives]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((live) => ({
      ...live,
      participants: db.liveParticipants.filter((p) => p.liveId === live.id),
      messages: db.liveMessages.filter((m) => m.liveId === live.id).slice(-50),
    }));
}

export function getStatsPayload() {
  const db = loadDb();
  return {
    memberCount: db.users.length,
    newsCount: db.news.length,
    archiveCount: db.archives.length,
    matchCount: db.matches.length,
    liveCount: db.lives.filter((l) => l.isActive).length,
  };
}

export function setupRealtimeServer(server: HttpServer): void {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const clientId = crypto.randomUUID();
    const cookies = parseCookies(req.headers.cookie);
    let initialAuth: AuthPayload | null = null;
    if (cookies[SESSION_COOKIE_NAME]) {
      initialAuth = verifySessionToken(cookies[SESSION_COOKIE_NAME]);
    }

    const conn: ClientConnection = {
      clientId,
      ws,
      auth: initialAuth,
      liveId: null,
    };
    clients.set(clientId, conn);

    const db = loadDb();
    sendJson(ws, 'state:sync', {
      clientId,
      stats: getStatsPayload(),
      matches: getPublicMatchesPayload(),
      ticker: db.ticker,
      lives: getPublicLivesPayload(),
    });

    ws.on('message', (rawData) => {
      let parsed: { event?: string; payload?: Record<string, unknown> };
      try {
        parsed = JSON.parse(rawData.toString());
      } catch {
        return;
      }
      const event = typeof parsed.event === 'string' ? parsed.event : '';
      const payload = parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : {};

      if (event === 'auth:identify') {
        const token = typeof payload.token === 'string' ? payload.token : '';
        if (token) {
          const verified = verifySessionToken(token);
          if (verified) {
            conn.auth = verified;
          }
        } else {
          conn.auth = null;
        }
        return;
      }

      if (event === 'live:join') {
        const liveId = typeof payload.liveId === 'string' ? payload.liveId : '';
        const currentDb = loadDb();
        const live = currentDb.lives.find((l) => l.id === liveId && l.isActive);
        if (!live) return;

        leaveCurrentRoom(conn);
        conn.liveId = liveId;

        const isAdmin = conn.auth?.role === 'ADMIN';
        const userId = conn.auth?.userId || `guest-${conn.clientId.slice(0, 6)}`;
        // Remove previous entry for same authenticated user in this live room
        currentDb.liveParticipants = currentDb.liveParticipants.filter(
          (p) => !(p.liveId === liveId && (p.userId === userId || p.clientId === conn.clientId))
        );
        currentDb.liveParticipants.push({
          clientId: conn.clientId,
          liveId,
          userId,
          name: conn.auth?.name || 'Supporter invité',
          role: conn.auth?.role || 'USER',
          isGuest: !conn.auth,
          micEnabled: isAdmin ? true : !live.allMutedByDefault,
          handRaised: false,
          joinedAt: new Date().toISOString(),
        });
        saveDb(currentDb);
        broadcastLivePresence(liveId);
        return;
      }

      if (event === 'live:leave') {
        leaveCurrentRoom(conn);
        return;
      }

      if (event === 'live:audio_pcm') {
        if (!conn.auth || !conn.liveId) return;
        const currentDb = loadDb();
        const participant = currentDb.liveParticipants.find(
          (p) => p.liveId === conn.liveId && p.userId === conn.auth!.userId
        );
        // Server strictly verifies speaker permission
        if (!participant || !participant.micEnabled) return;
        const pcmBase64 = typeof payload.pcm === 'string' ? payload.pcm : '';
        const sampleRate = typeof payload.sampleRate === 'number' ? payload.sampleRate : 16000;
        if (!pcmBase64 || pcmBase64.length > 65000) return;

        const outMsg = JSON.stringify({
          event: 'live:audio_pcm',
          payload: {
            liveId: conn.liveId,
            senderUserId: conn.auth.userId,
            senderName: participant.name,
            sampleRate,
            pcm: pcmBase64,
          },
        });
        for (const other of clients.values()) {
          if (
            other.clientId !== conn.clientId &&
            other.liveId === conn.liveId &&
            other.ws.readyState === WebSocket.OPEN
          ) {
            other.ws.send(outMsg);
          }
        }
        return;
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(conn);
      clients.delete(clientId);
    });
  });
}
