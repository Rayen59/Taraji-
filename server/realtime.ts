import crypto from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import {
  parseCookies,
  SESSION_COOKIE_NAME,
  verifySessionToken,
  type AuthPayload,
  type UserRole,
} from './security.ts';
import { loadDb, saveDb } from './store.ts';

export interface LiveParticipant {
  clientId: string;
  userId: string;
  name: string;
  role: UserRole;
  isGuest: boolean;
  micEnabled: boolean;
  handRaised: boolean;
  joinedAt: string;
}

interface ClientConnection {
  clientId: string;
  ws: WebSocket;
  auth: AuthPayload | null;
  liveId: string | null;
}

const clients = new Map<string, ClientConnection>();
// Map<liveId, Map<clientId, LiveParticipant>>
const liveRoomsParticipants = new Map<string, Map<string, LiveParticipant>>();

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

function getRoomParticipantsArray(liveId: string): LiveParticipant[] {
  const map = liveRoomsParticipants.get(liveId);
  return map ? Array.from(map.values()) : [];
}

export function broadcastLivePresence(liveId: string): void {
  const participants = getRoomParticipantsArray(liveId);
  broadcastEvent('live:participants', { liveId, participants });
}

function leaveCurrentRoom(conn: ClientConnection): void {
  if (!conn.liveId) return;
  const roomMap = liveRoomsParticipants.get(conn.liveId);
  if (roomMap) {
    roomMap.delete(conn.clientId);
    const oldLiveId = conn.liveId;
    conn.liveId = null;
    broadcastLivePresence(oldLiveId);
  } else {
    conn.liveId = null;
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
      participants: getRoomParticipantsArray(live.id),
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
        // Update participant identity if currently in a live room
        if (conn.liveId) {
          const roomMap = liveRoomsParticipants.get(conn.liveId);
          const existing = roomMap?.get(conn.clientId);
          if (existing && conn.auth) {
            existing.userId = conn.auth.userId;
            existing.name = conn.auth.name;
            existing.role = conn.auth.role;
            existing.isGuest = false;
            existing.micEnabled = conn.auth.role === 'ADMIN';
            broadcastLivePresence(conn.liveId);
          }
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
        let roomMap = liveRoomsParticipants.get(liveId);
        if (!roomMap) {
          roomMap = new Map();
          liveRoomsParticipants.set(liveId, roomMap);
        }

        const isAdmin = conn.auth?.role === 'ADMIN';
        const participant: LiveParticipant = {
          clientId: conn.clientId,
          userId: conn.auth?.userId || `guest-${conn.clientId.slice(0, 6)}`,
          name: conn.auth?.name || 'Supporter invité',
          role: conn.auth?.role || 'USER',
          isGuest: !conn.auth,
          // By default, all non-admin users join with microphone CLOSED
          micEnabled: isAdmin ? true : !live.allMutedByDefault,
          handRaised: false,
          joinedAt: new Date().toISOString(),
        };
        roomMap.set(conn.clientId, participant);
        broadcastLivePresence(liveId);
        return;
      }

      if (event === 'live:leave') {
        leaveCurrentRoom(conn);
        return;
      }

      if (event === 'live:raise_hand') {
        if (!conn.auth || !conn.liveId) return;
        const roomMap = liveRoomsParticipants.get(conn.liveId);
        const participant = roomMap?.get(conn.clientId);
        if (!participant || participant.isGuest) return;
        participant.handRaised = Boolean(payload.raised);
        broadcastLivePresence(conn.liveId);
        return;
      }

      if (event === 'live:chat') {
        if (!conn.auth || !conn.liveId) return;
        const text = typeof payload.text === 'string' ? payload.text.trim().slice(0, 350) : '';
        if (!text) return;
        const currentDb = loadDb();
        const live = currentDb.lives.find((l) => l.id === conn.liveId && l.isActive);
        if (!live) return;
        const msg = {
          id: `lmsg-${crypto.randomUUID().slice(0, 8)}`,
          liveId: live.id,
          userId: conn.auth.userId,
          userName: conn.auth.name,
          userRole: conn.auth.role,
          text,
          createdAt: new Date().toISOString(),
        };
        currentDb.liveMessages.push(msg);
        if (currentDb.liveMessages.length > 250) {
          currentDb.liveMessages = currentDb.liveMessages.slice(-200);
        }
        saveDb(currentDb);
        broadcastEvent('live:chat_message', msg);
        return;
      }

      if (event === 'live:audio_chunk') {
        if (!conn.auth || !conn.liveId) return;
        const roomMap = liveRoomsParticipants.get(conn.liveId);
        const participant = roomMap?.get(conn.clientId);
        // Server enforces mic permissions: muted users CANNOT broadcast audio
        if (!participant || !participant.micEnabled) return;
        const audioData = typeof payload.data === 'string' ? payload.data : '';
        if (!audioData || audioData.length > 180000) return;
        const outMsg = JSON.stringify({
          event: 'live:audio_chunk',
          payload: {
            liveId: conn.liveId,
            senderClientId: conn.clientId,
            senderName: participant.name,
            data: audioData,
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

      // Admin-only real-time microphone moderation events
      if (conn.auth?.role === 'ADMIN') {
        const liveId = typeof payload.liveId === 'string' ? payload.liveId : conn.liveId || '';
        const roomMap = liveRoomsParticipants.get(liveId);
        if (!roomMap) return;

        if (event === 'admin:set_user_mic') {
          const targetClientId =
            typeof payload.targetClientId === 'string' ? payload.targetClientId : '';
          const target = roomMap.get(targetClientId);
          if (!target || target.isGuest) return;
          target.micEnabled = Boolean(payload.micEnabled);
          if (target.micEnabled) {
            target.handRaised = false;
          }
          broadcastLivePresence(liveId);
          return;
        }

        if (event === 'admin:accept_hand') {
          const targetClientId =
            typeof payload.targetClientId === 'string' ? payload.targetClientId : '';
          const target = roomMap.get(targetClientId);
          if (!target || target.isGuest) return;
          target.micEnabled = true;
          target.handRaised = false;
          broadcastLivePresence(liveId);
          return;
        }

        if (event === 'admin:reject_hand') {
          const targetClientId =
            typeof payload.targetClientId === 'string' ? payload.targetClientId : '';
          const target = roomMap.get(targetClientId);
          if (!target) return;
          target.handRaised = false;
          target.micEnabled = false;
          broadcastLivePresence(liveId);
          return;
        }

        if (event === 'admin:mute_all') {
          for (const participant of roomMap.values()) {
            if (participant.role !== 'ADMIN') {
              participant.micEnabled = false;
              participant.handRaised = false;
            }
          }
          broadcastLivePresence(liveId);
          return;
        }

        if (event === 'admin:unmute_all') {
          for (const participant of roomMap.values()) {
            if (!participant.isGuest) {
              participant.micEnabled = true;
              participant.handRaised = false;
            }
          }
          broadcastLivePresence(liveId);
          return;
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(conn);
      clients.delete(clientId);
    });
  });
}
