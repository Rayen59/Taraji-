import fs from 'node:fs';
import path from 'node:path';
import type { UserRole } from './security.ts';

export interface StoredFavorite {
  itemType: 'news' | 'archive';
  itemId: string;
  savedAt: string;
}

export interface StoredHistoryEntry {
  itemType: 'news' | 'archive' | 'match';
  itemId: string;
  title: string;
  viewedAt: string;
}

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
  favorites: StoredFavorite[];
  history: StoredHistoryEntry[];
}

export interface StoredNewsArticle {
  id: string;
  title: string;
  category: string;
  author: string;
  date: string;
  imageUrl: string;
  content: string;
  likes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StoredMatch {
  id: string;
  opponent: string;
  opponentLogoUrl: string;
  competition: string;
  matchDate: string;
  matchTime: string;
  homeScore: number;
  awayScore: number;
  matchMinute: string;
  matchPeriod: string;
  sourceName: 'Yassin TV' | 'Yalla Shoot' | 'Autre';
  streamUrl: string;
  isLive: boolean;
  createdAt: string;
}

export interface TickerConfig {
  enabled: boolean;
  text: string;
  speedSeconds: number;
  direction: 'left' | 'right';
}

export interface StoredLiveParticipant {
  clientId: string;
  liveId: string;
  userId: string;
  name: string;
  role: UserRole;
  isGuest: boolean;
  micEnabled: boolean;
  handRaised: boolean;
  joinedAt: string;
}

export interface StoredLiveRoom {
  id: string;
  title: string;
  description: string;
  isActive: boolean;
  allMutedByDefault: boolean;
  ambianceEnabled: boolean;
  createdBy: string;
  createdAt: string;
}

export interface StoredLiveMessage {
  id: string;
  liveId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  createdAt: string;
}

export type ArchiveMediaType = 'video' | 'text' | 'image' | 'other';

export interface StoredArchive {
  id: string;
  title: string;
  mediaType: ArchiveMediaType;
  year: string;
  description: string;
  textContent: string;
  fileUrl: string;
  externalUrl: string;
  mimeType: string;
  authorName: string;
  likes: string[];
  createdAt: string;
}

export interface StoredComment {
  id: string;
  targetType: 'news' | 'archive';
  targetId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  content: string;
  createdAt: string;
}

export interface TarajiDatabase {
  users: StoredUser[];
  news: StoredNewsArticle[];
  matches: StoredMatch[];
  lives: StoredLiveRoom[];
  liveParticipants: StoredLiveParticipant[];
  liveMessages: StoredLiveMessage[];
  ticker: TickerConfig;
  archives: StoredArchive[];
  comments: StoredComment[];
}

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'taraji-data')
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'taraji-db.json');

// Pre-computed bcrypt hash for the requested initial administrator account (admin123@gmail.com)
const INITIAL_ADMIN_HASH = '$2b$10$2s0rnV8WlF2a3XK7XGphq.S7InKTXVZavuVyLWRvVBiiTVpj4l8.m';

const DEFAULT_TICKER: TickerConfig = {
  enabled: true,
  text: "Pour toujours Taraji ⚫🟡🔴 · Bienvenue sur le direct officiel de l'Espérance Sportive de Tunis · Sang et Or depuis 1919",
  speedSeconds: 20,
  direction: 'left',
};

function createInitialDatabase(): TarajiDatabase {
  return {
    users: [
      {
        id: 'admin-taraji-1',
        name: 'Administrateur Taraji',
        email: 'admin123@gmail.com',
        passwordHash: INITIAL_ADMIN_HASH,
        role: 'ADMIN',
        createdAt: '2026-11-27T00:00:00.000Z',
        favorites: [],
        history: [],
      },
    ],
    // Site starts completely blank: only Admin publishes content
    news: [],
    matches: [],
    lives: [],
    liveParticipants: [],
    liveMessages: [],
    ticker: { ...DEFAULT_TICKER },
    archives: [],
    comments: [],
  };
}

let cachedDb: TarajiDatabase | null = null;

export function loadDb(): TarajiDatabase {
  if (cachedDb) {
    return cachedDb;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDatabase();
    saveDb(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<TarajiDatabase>;
    const normalized: TarajiDatabase = {
      users: Array.isArray(parsed.users) ? parsed.users : createInitialDatabase().users,
      news: Array.isArray(parsed.news) ? parsed.news : [],
      matches: Array.isArray(parsed.matches)
        ? parsed.matches.map((m) => ({
            ...m,
            opponentLogoUrl: m.opponentLogoUrl || '',
            homeScore: typeof m.homeScore === 'number' ? m.homeScore : 0,
            awayScore: typeof m.awayScore === 'number' ? m.awayScore : 0,
            matchMinute: m.matchMinute || "0'",
            matchPeriod: m.matchPeriod || 'À venir',
          }))
        : [],
      lives: Array.isArray(parsed.lives) ? parsed.lives : [],
      liveParticipants: Array.isArray(parsed.liveParticipants) ? parsed.liveParticipants : [],
      liveMessages: Array.isArray(parsed.liveMessages) ? parsed.liveMessages : [],
      ticker:
        parsed.ticker && typeof parsed.ticker.text === 'string'
          ? {
              enabled: Boolean(parsed.ticker.enabled),
              text: parsed.ticker.text,
              speedSeconds:
                typeof parsed.ticker.speedSeconds === 'number'
                  ? Math.min(60, Math.max(6, parsed.ticker.speedSeconds))
                  : 20,
              direction: parsed.ticker.direction === 'right' ? 'right' : 'left',
            }
          : { ...DEFAULT_TICKER },
      archives: Array.isArray(parsed.archives) ? parsed.archives : [],
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
    };
    const hasAdmin = normalized.users.some((u) => u.email.toLowerCase() === 'admin123@gmail.com');
    if (!hasAdmin) {
      normalized.users.unshift(createInitialDatabase().users[0]);
      saveDb(normalized);
    }
    cachedDb = normalized;
    return normalized;
  } catch {
    const initial = createInitialDatabase();
    saveDb(initial);
    return initial;
  }
}

export function saveDb(db: TarajiDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tempFile, DB_FILE);
  cachedDb = db;
}
