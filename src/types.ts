export type UserRole = 'ADMIN' | 'USER';

export type NavSection =
  | 'accueil'
  | 'actualites'
  | 'matchs'
  | 'archives'
  | 'communaute'
  | 'apropos';

export interface FavoriteEntry {
  itemType: 'news' | 'archive';
  itemId: string;
  savedAt: string;
}

export interface HistoryEntry {
  itemType: 'news' | 'archive' | 'match';
  itemId: string;
  title: string;
  viewedAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
  favorites: FavoriteEntry[];
  history: HistoryEntry[];
}

export interface CommentItem {
  id: string;
  targetType: 'news' | 'archive';
  targetId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  content: string;
  createdAt: string;
  targetTitle?: string;
}

export interface NewsArticle {
  id: string;
  title: string;
  category: string;
  author: string;
  date: string;
  imageUrl: string;
  content: string;
  likeCount: number;
  likedByMe: boolean;
  comments: CommentItem[];
  createdAt: string;
}

export interface PublicMatch {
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
  isLive: boolean;
  hasStream: boolean;
  createdAt: string;
}

export interface AdminMatch extends PublicMatch {
  streamUrl: string;
}

export interface TickerConfig {
  enabled: boolean;
  text: string;
  speedSeconds: number;
  direction: 'left' | 'right';
}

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

export interface LiveMessage {
  id: string;
  liveId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  createdAt: string;
}

export interface LiveRoom {
  id: string;
  title: string;
  description: string;
  isActive: boolean;
  allMutedByDefault: boolean;
  ambianceEnabled: boolean;
  createdBy: string;
  createdAt: string;
  participants: LiveParticipant[];
  messages: LiveMessage[];
}

export type ArchiveMediaType = 'video' | 'text' | 'image' | 'other';

export interface ArchiveItem {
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
  likeCount: number;
  likedByMe: boolean;
  comments: CommentItem[];
  createdAt: string;
}

export interface PlatformStats {
  memberCount: number;
  newsCount: number;
  archiveCount: number;
  matchCount: number;
  liveCount: number;
}
