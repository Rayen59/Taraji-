import type {
  AdminMatch,
  ArchiveItem,
  CommentItem,
  LiveRoom,
  NewsArticle,
  PlatformStats,
  PublicMatch,
  TickerConfig,
  UserProfile,
} from '../types.ts';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

// Token kept exclusively in JS memory (never localStorage or sessionStorage)
let memoryToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

export function setAuthToken(token: string | null): void {
  memoryToken = token;
  for (const listener of tokenListeners) {
    listener(token);
  }
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function onAuthTokenChange(listener: (token: string | null) => void): () => void {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(apiUrl(path), {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Réponse invalide du serveur.');
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Une erreur est survenue.');
  }
  return data as T;
}

export const api = {
  getStats: () => apiRequest<PlatformStats>('/api/stats'),

  me: () => apiRequest<{ user: UserProfile }>('/api/auth/me'),

  login: async (email: string, password: string) => {
    const res = await apiRequest<{ user: UserProfile; token: string; memberCount: number }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }
    );
    setAuthToken(res.token);
    return res;
  },

  register: async (name: string, email: string, password: string) => {
    const res = await apiRequest<{ user: UserProfile; token: string; memberCount: number }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      }
    );
    setAuthToken(res.token);
    return res;
  },

  logout: async () => {
    await apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    setAuthToken(null);
  },

  getNews: () => apiRequest<{ articles: NewsArticle[] }>('/api/news'),

  createNews: (formData: FormData) =>
    apiRequest<{ article: NewsArticle }>('/api/news', {
      method: 'POST',
      body: formData,
    }),

  updateNews: (
    id: string,
    payload: { title: string; category: string; date: string; content: string; imageUrl?: string }
  ) =>
    apiRequest<{ ok: boolean }>(`/api/news/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteNews: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/news/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  toggleNewsLike: (id: string) =>
    apiRequest<{ likeCount: number; likedByMe: boolean }>(
      `/api/news/${encodeURIComponent(id)}/like`,
      { method: 'POST' }
    ),

  commentNews: (id: string, content: string) =>
    apiRequest<{ comment: CommentItem }>(`/api/news/${encodeURIComponent(id)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  getMatches: () => apiRequest<{ matches: PublicMatch[] }>('/api/matches'),

  getAdminMatches: () => apiRequest<{ matches: AdminMatch[] }>('/api/admin/matches'),

  createMatch: (formData: FormData) =>
    apiRequest<{ match: AdminMatch }>('/api/matches', {
      method: 'POST',
      body: formData,
    }),

  updateMatch: (id: string, formData: FormData) =>
    apiRequest<{ match: AdminMatch }>(`/api/matches/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: formData,
    }),

  patchMatchScore: (
    id: string,
    payload: Partial<{
      homeScore: number;
      awayScore: number;
      matchMinute: string;
      matchPeriod: string;
      isLive: boolean;
    }>
  ) =>
    apiRequest<{ match: AdminMatch }>(`/api/matches/${encodeURIComponent(id)}/score`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteMatch: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/matches/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getTicker: () => apiRequest<{ ticker: TickerConfig }>('/api/ticker'),

  updateTicker: (payload: Partial<TickerConfig>) =>
    apiRequest<{ ticker: TickerConfig }>('/api/ticker', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getLives: () => apiRequest<{ lives: LiveRoom[] }>('/api/lives'),

  createLive: (payload: { title: string; description: string; ambianceEnabled: boolean }) =>
    apiRequest<{ live: LiveRoom }>('/api/lives', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateLive: (
    id: string,
    payload: Partial<{ title: string; description: string; isActive: boolean; ambianceEnabled: boolean }>
  ) =>
    apiRequest<{ live: LiveRoom }>(`/api/lives/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteLive: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/lives/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  joinLive: (id: string) =>
    apiRequest<{ participants: LiveRoom['participants']; myUserId: string }>(
      `/api/lives/${encodeURIComponent(id)}/join`,
      { method: 'POST' }
    ),

  leaveLive: (id: string, guestUserId?: string) =>
    apiRequest<{ ok: boolean }>(`/api/lives/${encodeURIComponent(id)}/leave`, {
      method: 'POST',
      body: JSON.stringify({ guestUserId }),
    }),

  raiseLiveHand: (id: string, raised: boolean) =>
    apiRequest<{ participants: LiveRoom['participants'] }>(
      `/api/lives/${encodeURIComponent(id)}/hand`,
      {
        method: 'POST',
        body: JSON.stringify({ raised }),
      }
    ),

  sendLiveChat: (id: string, text: string) =>
    apiRequest<{ message: LiveRoom['messages'][number] }>(
      `/api/lives/${encodeURIComponent(id)}/chat`,
      {
        method: 'POST',
        body: JSON.stringify({ text }),
      }
    ),

  adminSetLiveMic: (id: string, targetUserId: string, micEnabled: boolean) =>
    apiRequest<{ participants: LiveRoom['participants'] }>(
      `/api/lives/${encodeURIComponent(id)}/admin/mic`,
      {
        method: 'POST',
        body: JSON.stringify({ targetUserId, micEnabled }),
      }
    ),

  adminHandleLiveHand: (id: string, targetUserId: string, accept: boolean) =>
    apiRequest<{ participants: LiveRoom['participants'] }>(
      `/api/lives/${encodeURIComponent(id)}/admin/hand`,
      {
        method: 'POST',
        body: JSON.stringify({ targetUserId, accept }),
      }
    ),

  adminMuteAllLive: (id: string) =>
    apiRequest<{ participants: LiveRoom['participants'] }>(
      `/api/lives/${encodeURIComponent(id)}/admin/mute-all`,
      { method: 'POST' }
    ),

  adminUnmuteAllLive: (id: string) =>
    apiRequest<{ participants: LiveRoom['participants'] }>(
      `/api/lives/${encodeURIComponent(id)}/admin/unmute-all`,
      { method: 'POST' }
    ),

  getArchives: () => apiRequest<{ archives: ArchiveItem[] }>('/api/archives'),

  createArchive: (formData: FormData) =>
    apiRequest<{ archive: ArchiveItem }>('/api/archives', {
      method: 'POST',
      body: formData,
    }),

  deleteArchive: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/archives/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  toggleArchiveLike: (id: string) =>
    apiRequest<{ likeCount: number; likedByMe: boolean }>(
      `/api/archives/${encodeURIComponent(id)}/like`,
      { method: 'POST' }
    ),

  commentArchive: (id: string, content: string) =>
    apiRequest<{ comment: CommentItem }>(`/api/archives/${encodeURIComponent(id)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  deleteComment: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/comments/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getCommunityFeed: () =>
    apiRequest<{ feed: CommentItem[]; memberCount: number }>('/api/community/feed'),

  toggleFavorite: (itemType: 'news' | 'archive', itemId: string) =>
    apiRequest<{ favorites: UserProfile['favorites'] }>('/api/user/favorites', {
      method: 'POST',
      body: JSON.stringify({ itemType, itemId }),
    }),

  recordHistory: (itemType: 'news' | 'archive' | 'match', itemId: string, title: string) =>
    apiRequest<{ history: UserProfile['history'] }>('/api/user/history', {
      method: 'POST',
      body: JSON.stringify({ itemType, itemId, title }),
    }),
};
