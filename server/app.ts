import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import {
  broadcastEvent,
  broadcastLivePresence,
  getPublicLivesPayload,
  getPublicMatchesPayload,
  getStatsPayload,
} from './realtime.ts';
import {
  clearSessionCookie,
  escapeHtml,
  extractAuth,
  requireAdmin,
  requireAuth,
  resolveConfinedPath,
  setSessionCookie,
  signSessionToken,
  validateExternalHttpUrl,
  type AuthenticatedRequest,
} from './security.ts';
import { loadDb, saveDb, type ArchiveMediaType, type StoredUser } from './store.ts';

dotenv.config();

const UPLOADS_ROOT = process.env.VERCEL
  ? path.join('/tmp', 'taraji-uploads')
  : path.resolve(process.cwd(), 'uploads');
const ARCHIVE_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'archives');

function ensureUploadDir(): void {
  fs.mkdirSync(ARCHIVE_UPLOADS_DIR, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.svg',
  '.mp4',
  '.webm',
  '.mov',
  '.pdf',
  '.txt',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadDir();
    cb(null, ARCHIVE_UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error('Format de fichier non autorisé.'));
      return;
    }
    cb(null, true);
  },
});

function sanitizeUserResponse(user: StoredUser) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    favorites: user.favorites,
    history: user.history,
  };
}

function isValidImagePathOrUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('/uploads/archives/')) {
    return trimmed;
  }
  return validateExternalHttpUrl(trimmed);
}

function normalizeEmbedStreamUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const videoId = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (videoId) return `https://www.youtube.com/embed/${videoId}?autoplay=1`;
    }
    if (host.includes('youtube.com')) {
      if (parsed.pathname === '/watch') {
        const v = parsed.searchParams.get('v');
        if (v) return `https://www.youtube.com/embed/${v}?autoplay=1`;
      }
      if (parsed.pathname.startsWith('/live/')) {
        const liveId = parsed.pathname.split('/live/')[1]?.split('/')[0];
        if (liveId) return `https://www.youtube.com/embed/${liveId}?autoplay=1`;
      }
    }
  } catch {
    // keep rawUrl if not special
  }
  return rawUrl;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigin = process.env.CORS_ORIGIN?.trim();
  if (allowedOrigin) {
    app.use((req, res, next) => {
      if (req.headers.origin === allowedOrigin) {
        res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With'
        );
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
      next();
    });
  }

  app.use(express.json({ limit: '2mb' }));
  app.use(extractAuth);

  loadDb();
  ensureUploadDir();

  app.get('/uploads/archives/:filename', (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      res.status(400).json({ error: 'Nom de fichier invalide.' });
      return;
    }
    const targetPath = resolveConfinedPath(ARCHIVE_UPLOADS_DIR, rawName);
    if (!targetPath || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Fichier introuvable.' });
      return;
    }
    res.sendFile(targetPath);
  });

  app.get('/api/stats', (_req: Request, res: Response) => {
    res.json(getStatsPayload());
  });

  // Auth
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const { name, email, password } = req.body ?? {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';

    if (cleanName.length < 2 || cleanName.length > 60) {
      res.status(400).json({ error: 'Le nom doit contenir entre 2 et 60 caractères.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Adresse email invalide.' });
      return;
    }
    if (rawPassword.length < 6 || rawPassword.length > 100) {
      res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
      return;
    }

    const db = loadDb();
    if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'Un compte Taraji existe déjà avec cette adresse email.' });
      return;
    }

    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const newUser: StoredUser = {
      id: crypto.randomUUID(),
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      role: 'USER',
      createdAt: new Date().toISOString(),
      favorites: [],
      history: [],
    };
    db.users.push(newUser);
    saveDb(db);

    const token = signSessionToken({
      userId: newUser.id,
      email: newUser.email,
      role: newUser.role,
      name: newUser.name,
    });
    setSessionCookie(req, res, token);
    broadcastEvent('stats:updated', getStatsPayload());
    res.status(201).json({
      user: sanitizeUserResponse(newUser),
      token,
      memberCount: db.users.length,
    });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const { email, password } = req.body ?? {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';

    if (!cleanEmail || !rawPassword) {
      res.status(400).json({ error: 'Email et mot de passe requis.' });
      return;
    }

    const db = loadDb();
    const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user) {
      res.status(401).json({ error: 'Identifiants incorrects.' });
      return;
    }

    const valid = await bcrypt.compare(rawPassword, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Identifiants incorrects.' });
      return;
    }

    const token = signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
    });
    setSessionCookie(req, res, token);
    res.json({
      user: sanitizeUserResponse(user),
      token,
      memberCount: db.users.length,
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.userId);
    if (!user) {
      res.status(401).json({ error: 'Session expirée.' });
      return;
    }
    res.json({ user: sanitizeUserResponse(user) });
  });

  // News
  app.get('/api/news', (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const userId = req.auth?.userId;
    const articles = [...db.news]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((article) => {
        const comments = db.comments
          .filter((c) => c.targetType === 'news' && c.targetId === article.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return {
          id: article.id,
          title: article.title,
          category: article.category,
          author: article.author,
          date: article.date,
          imageUrl: article.imageUrl,
          content: article.content,
          likeCount: article.likes.length,
          likedByMe: userId ? article.likes.includes(userId) : false,
          comments,
          createdAt: article.createdAt,
        };
      });
    res.json({ articles });
  });

  app.post(
    '/api/news',
    requireAdmin,
    upload.single('imageFile'),
    (req: AuthenticatedRequest, res: Response) => {
      const db = loadDb();
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const category =
        typeof req.body?.category === 'string' ? req.body.category.trim() : 'Actualités';
      const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
      const author =
        typeof req.body?.author === 'string' && req.body.author.trim()
          ? req.body.author.trim()
          : req.auth!.name;
      const date =
        typeof req.body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
          ? req.body.date
          : new Date().toISOString().slice(0, 10);

      if (title.length < 3 || content.length < 10) {
        res.status(400).json({ error: 'Titre et contenu détaillé requis.' });
        return;
      }

      let imageUrl = '/src/assets/images/news_derby_training_1795780747890.jpg';
      if (req.file) {
        imageUrl = `/uploads/archives/${req.file.filename}`;
      } else if (typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim()) {
        const validated = isValidImagePathOrUrl(req.body.imageUrl);
        if (!validated) {
          res.status(400).json({ error: "URL d'image invalide." });
          return;
        }
        imageUrl = validated;
      }

      const now = new Date().toISOString();
      const created = {
        id: `news-${crypto.randomUUID().slice(0, 8)}`,
        title,
        category,
        author,
        date,
        imageUrl,
        content,
        likes: [],
        createdAt: now,
        updatedAt: now,
      };
      db.news.unshift(created);
      saveDb(db);
      broadcastEvent('news:updated', { ok: true });
      broadcastEvent('stats:updated', getStatsPayload());
      res.status(201).json({ article: { ...created, likeCount: 0, likedByMe: false, comments: [] } });
    }
  );

  app.put('/api/news/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const article = db.news.find((n) => n.id === req.params.id);
    if (!article) {
      res.status(404).json({ error: 'Article introuvable.' });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : article.title;
    const category =
      typeof req.body?.category === 'string' ? req.body.category.trim() : article.category;
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : article.content;
    const date =
      typeof req.body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
        ? req.body.date
        : article.date;

    if (title.length < 3 || content.length < 10) {
      res.status(400).json({ error: 'Titre et contenu requis.' });
      return;
    }

    if (typeof req.body?.imageUrl === 'string' && req.body.imageUrl.trim()) {
      const validated = isValidImagePathOrUrl(req.body.imageUrl);
      if (!validated) {
        res.status(400).json({ error: "URL d'image invalide." });
        return;
      }
      article.imageUrl = validated;
    }

    article.title = title;
    article.category = category;
    article.content = content;
    article.date = date;
    article.updatedAt = new Date().toISOString();
    saveDb(db);
    broadcastEvent('news:updated', { ok: true });
    res.json({ ok: true });
  });

  app.delete('/api/news/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const index = db.news.findIndex((n) => n.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Article introuvable.' });
      return;
    }
    const [removed] = db.news.splice(index, 1);
    db.comments = db.comments.filter(
      (c) => !(c.targetType === 'news' && c.targetId === removed.id)
    );
    saveDb(db);
    broadcastEvent('news:updated', { ok: true });
    broadcastEvent('stats:updated', getStatsPayload());
    res.json({ ok: true });
  });

  app.post('/api/news/:id/like', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const article = db.news.find((n) => n.id === req.params.id);
    if (!article) {
      res.status(404).json({ error: 'Article introuvable.' });
      return;
    }
    const uid = req.auth!.userId;
    const idx = article.likes.indexOf(uid);
    if (idx === -1) {
      article.likes.push(uid);
    } else {
      article.likes.splice(idx, 1);
    }
    saveDb(db);
    broadcastEvent('news:updated', { ok: true });
    res.json({ likeCount: article.likes.length, likedByMe: idx === -1 });
  });

  app.post('/api/news/:id/comments', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const article = db.news.find((n) => n.id === req.params.id);
    if (!article) {
      res.status(404).json({ error: 'Article introuvable.' });
      return;
    }
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (content.length < 2 || content.length > 600) {
      res.status(400).json({ error: 'Le commentaire doit contenir entre 2 et 600 caractères.' });
      return;
    }
    const comment = {
      id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
      targetType: 'news' as const,
      targetId: article.id,
      userId: req.auth!.userId,
      userName: req.auth!.name,
      userRole: req.auth!.role,
      content,
      createdAt: new Date().toISOString(),
    };
    db.comments.unshift(comment);
    saveDb(db);
    broadcastEvent('news:updated', { ok: true });
    broadcastEvent('community:updated', { ok: true });
    res.status(201).json({ comment });
  });

  // Matches
  app.get('/api/matches', (_req: Request, res: Response) => {
    res.json({ matches: getPublicMatchesPayload() });
  });

  app.get('/api/admin/matches', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    res.json({ matches: db.matches });
  });

  app.post(
    '/api/matches',
    requireAdmin,
    upload.single('opponentLogoFile'),
    (req: AuthenticatedRequest, res: Response) => {
      const opponent = typeof req.body?.opponent === 'string' ? req.body.opponent.trim() : '';
      const competition =
        typeof req.body?.competition === 'string' ? req.body.competition.trim() : '';
      const matchDate = typeof req.body?.matchDate === 'string' ? req.body.matchDate.trim() : '';
      const matchTime = typeof req.body?.matchTime === 'string' ? req.body.matchTime.trim() : '';
      const rawSource = req.body?.sourceName;
      const sourceName: 'Yassin TV' | 'Yalla Shoot' | 'Autre' =
        rawSource === 'Yassin TV' || rawSource === 'Yalla Shoot' ? rawSource : 'Autre';
      const rawUrl = typeof req.body?.streamUrl === 'string' ? req.body.streamUrl.trim() : '';
      const isLive = req.body?.isLive === true || req.body?.isLive === 'true';
      const homeScore = Math.max(0, Number.parseInt(String(req.body?.homeScore ?? '0'), 10) || 0);
      const awayScore = Math.max(0, Number.parseInt(String(req.body?.awayScore ?? '0'), 10) || 0);
      const matchMinute =
        typeof req.body?.matchMinute === 'string' && req.body.matchMinute.trim()
          ? req.body.matchMinute.trim().slice(0, 15)
          : "0'";
      const matchPeriod =
        typeof req.body?.matchPeriod === 'string' && req.body.matchPeriod.trim()
          ? req.body.matchPeriod.trim().slice(0, 40)
          : isLive
            ? 'En direct'
            : 'À venir';

      if (opponent.length < 2 || competition.length < 2 || !matchDate || !matchTime) {
        res.status(400).json({ error: 'Informations du match incomplètes.' });
        return;
      }

      let validatedStreamUrl = '';
      if (rawUrl) {
        const checked = validateExternalHttpUrl(rawUrl);
        if (!checked) {
          res.status(400).json({ error: 'Lien de diffusion invalide (HTTP/HTTPS public requis).' });
          return;
        }
        validatedStreamUrl = checked;
      }

      let opponentLogoUrl = '';
      if (req.file) {
        opponentLogoUrl = `/uploads/archives/${req.file.filename}`;
      } else if (
        typeof req.body?.opponentLogoUrl === 'string' &&
        req.body.opponentLogoUrl.trim()
      ) {
        const checkedLogo = isValidImagePathOrUrl(req.body.opponentLogoUrl);
        if (!checkedLogo) {
          res.status(400).json({ error: "URL du logo de l'équipe adverse invalide." });
          return;
        }
        opponentLogoUrl = checkedLogo;
      }

      const db = loadDb();
      const match = {
        id: `match-${crypto.randomUUID().slice(0, 8)}`,
        opponent,
        opponentLogoUrl,
        competition,
        matchDate,
        matchTime,
        homeScore,
        awayScore,
        matchMinute,
        matchPeriod,
        sourceName,
        streamUrl: validatedStreamUrl,
        isLive,
        createdAt: new Date().toISOString(),
      };
      db.matches.push(match);
      saveDb(db);
      broadcastEvent('matches:updated', getPublicMatchesPayload());
      broadcastEvent('stats:updated', getStatsPayload());
      res.status(201).json({ match });
    }
  );

  app.put(
    '/api/matches/:id',
    requireAdmin,
    upload.single('opponentLogoFile'),
    (req: AuthenticatedRequest, res: Response) => {
      const db = loadDb();
      const match = db.matches.find((m) => m.id === req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match introuvable.' });
        return;
      }

      if (typeof req.body?.opponent === 'string' && req.body.opponent.trim()) {
        match.opponent = req.body.opponent.trim();
      }
      if (typeof req.body?.competition === 'string' && req.body.competition.trim()) {
        match.competition = req.body.competition.trim();
      }
      if (typeof req.body?.matchDate === 'string' && req.body.matchDate.trim()) {
        match.matchDate = req.body.matchDate.trim();
      }
      if (typeof req.body?.matchTime === 'string' && req.body.matchTime.trim()) {
        match.matchTime = req.body.matchTime.trim();
      }
      if (req.body?.homeScore !== undefined) {
        match.homeScore = Math.max(0, Number.parseInt(String(req.body.homeScore), 10) || 0);
      }
      if (req.body?.awayScore !== undefined) {
        match.awayScore = Math.max(0, Number.parseInt(String(req.body.awayScore), 10) || 0);
      }
      if (typeof req.body?.matchMinute === 'string') {
        match.matchMinute = req.body.matchMinute.trim().slice(0, 15) || "0'";
      }
      if (typeof req.body?.matchPeriod === 'string') {
        match.matchPeriod = req.body.matchPeriod.trim().slice(0, 40) || 'En direct';
      }
      if (
        req.body?.sourceName === 'Yassin TV' ||
        req.body?.sourceName === 'Yalla Shoot' ||
        req.body?.sourceName === 'Autre'
      ) {
        match.sourceName = req.body.sourceName;
      }
      if (req.body?.isLive !== undefined) {
        match.isLive = req.body.isLive === true || req.body.isLive === 'true';
      }
      if (req.file) {
        match.opponentLogoUrl = `/uploads/archives/${req.file.filename}`;
      } else if (typeof req.body?.opponentLogoUrl === 'string') {
        const trimmedLogo = req.body.opponentLogoUrl.trim();
        if (!trimmedLogo) {
          match.opponentLogoUrl = '';
        } else {
          const checkedLogo = isValidImagePathOrUrl(trimmedLogo);
          if (!checkedLogo) {
            res.status(400).json({ error: 'URL de logo invalide.' });
            return;
          }
          match.opponentLogoUrl = checkedLogo;
        }
      }
      if (typeof req.body?.streamUrl === 'string') {
        const trimmed = req.body.streamUrl.trim();
        if (!trimmed) {
          match.streamUrl = '';
        } else {
          const checked = validateExternalHttpUrl(trimmed);
          if (!checked) {
            res.status(400).json({ error: 'Lien de diffusion invalide (HTTP/HTTPS public requis).' });
            return;
          }
          match.streamUrl = checked;
        }
      }
      saveDb(db);
      broadcastEvent('matches:updated', getPublicMatchesPayload());
      res.json({ match });
    }
  );

  app.patch('/api/matches/:id/score', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match introuvable.' });
      return;
    }
    if (typeof req.body?.homeScore === 'number') {
      match.homeScore = Math.max(0, Math.floor(req.body.homeScore));
    }
    if (typeof req.body?.awayScore === 'number') {
      match.awayScore = Math.max(0, Math.floor(req.body.awayScore));
    }
    if (typeof req.body?.matchMinute === 'string') {
      match.matchMinute = req.body.matchMinute.trim().slice(0, 15) || "0'";
    }
    if (typeof req.body?.matchPeriod === 'string') {
      match.matchPeriod = req.body.matchPeriod.trim().slice(0, 40) || match.matchPeriod;
    }
    if (typeof req.body?.isLive === 'boolean') {
      match.isLive = req.body.isLive;
    }
    saveDb(db);
    broadcastEvent('matches:updated', getPublicMatchesPayload());
    res.json({ match });
  });

  app.delete('/api/matches/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const index = db.matches.findIndex((m) => m.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Match introuvable.' });
      return;
    }
    db.matches.splice(index, 1);
    saveDb(db);
    broadcastEvent('matches:updated', getPublicMatchesPayload());
    broadcastEvent('stats:updated', getStatsPayload());
    res.json({ ok: true });
  });

  app.get('/api/matches/:id/embed', (req: Request, res: Response) => {
    const db = loadDb();
    const match = db.matches.find((m) => m.id === req.params.id);
    if (!match || !match.streamUrl) {
      res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(`<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><style>
body{margin:0;background:#050505;color:#a3a3a3;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;padding:24px;}
.title{color:#ffd700;font-weight:800;font-size:20px;margin-bottom:8px;}
</style></head><body><div><div class="title">Chaîne TARAJI</div><div>Aucun flux vidéo externe configuré pour ce match pour le moment.</div></div></body></html>`);
      return;
    }
    const safeUrl = validateExternalHttpUrl(match.streamUrl);
    if (!safeUrl) {
      res.status(400).send('Flux invalide');
      return;
    }

    // Native video player for direct mp4/webm streams
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(safeUrl)) {
      const escapedUrl = escapeHtml(safeUrl);
      res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(`<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}
video{width:100%;height:100%;object-fit:contain;background:#000;}
</style></head><body><video src="${escapedUrl}" controls autoplay playsinline></video></body></html>`);
      return;
    }

    const normalizedUrl = normalizeEmbedStreamUrl(safeUrl);
    const escapedUrl = escapeHtml(normalizedUrl);
    const escapedSource = escapeHtml(match.sourceName);
    res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(`<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>Chaîne TARAJI — ${escapedSource}</title>
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
    iframe { width: 100%; height: 100%; border: 0; display: block; }
  </style>
</head>
<body>
  <iframe
    src="${escapedUrl}"
    allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
    allowfullscreen
    referrerpolicy="no-referrer"
    title="Diffusion ${escapedSource}"
  ></iframe>
</body>
</html>`);
  });

  // Ticker Band
  app.get('/api/ticker', (_req: Request, res: Response) => {
    const db = loadDb();
    res.json({ ticker: db.ticker });
  });

  app.put('/api/ticker', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    if (typeof req.body?.enabled === 'boolean') {
      db.ticker.enabled = req.body.enabled;
    }
    if (typeof req.body?.text === 'string') {
      const cleaned = req.body.text.trim().slice(0, 400);
      if (cleaned) db.ticker.text = cleaned;
    }
    if (typeof req.body?.speedSeconds === 'number') {
      db.ticker.speedSeconds = Math.min(60, Math.max(6, Math.round(req.body.speedSeconds)));
    }
    if (req.body?.direction === 'left' || req.body?.direction === 'right') {
      db.ticker.direction = req.body.direction;
    }
    saveDb(db);
    broadcastEvent('ticker:updated', db.ticker);
    res.json({ ticker: db.ticker });
  });

  // Live Rooms & REST Moderation Endpoints (works identically on WS & Serverless)
  app.get('/api/lives', (_req: Request, res: Response) => {
    res.json({ lives: getPublicLivesPayload() });
  });

  app.post('/api/lives', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const ambianceEnabled =
      req.body?.ambianceEnabled === undefined ? true : Boolean(req.body.ambianceEnabled);
    if (title.length < 3) {
      res.status(400).json({ error: 'Le titre du Live doit contenir au moins 3 caractères.' });
      return;
    }
    const db = loadDb();
    const live = {
      id: `live-${crypto.randomUUID().slice(0, 8)}`,
      title,
      description:
        description || "Salon vocal et ambiance Sang & Or en direct avec l'Espérance.",
      isActive: true,
      allMutedByDefault: true,
      ambianceEnabled,
      createdBy: req.auth!.name,
      createdAt: new Date().toISOString(),
    };
    db.lives.unshift(live);
    // Auto-add admin creator as participant with open mic
    db.liveParticipants.push({
      clientId: `http-${req.auth!.userId}`,
      liveId: live.id,
      userId: req.auth!.userId,
      name: req.auth!.name,
      role: req.auth!.role,
      isGuest: false,
      micEnabled: true,
      handRaised: false,
      joinedAt: new Date().toISOString(),
    });
    saveDb(db);
    broadcastEvent('lives:updated', getPublicLivesPayload());
    broadcastEvent('stats:updated', getStatsPayload());
    res.status(201).json({
      live: {
        ...live,
        participants: db.liveParticipants.filter((p) => p.liveId === live.id),
        messages: [],
      },
    });
  });

  app.put('/api/lives/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const live = db.lives.find((l) => l.id === req.params.id);
    if (!live) {
      res.status(404).json({ error: 'Live introuvable.' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      live.title = req.body.title.trim();
    }
    if (typeof req.body?.description === 'string') {
      live.description = req.body.description.trim();
    }
    if (typeof req.body?.isActive === 'boolean') {
      live.isActive = req.body.isActive;
    }
    if (typeof req.body?.ambianceEnabled === 'boolean') {
      live.ambianceEnabled = req.body.ambianceEnabled;
    }
    saveDb(db);
    broadcastEvent('lives:updated', getPublicLivesPayload());
    broadcastEvent('stats:updated', getStatsPayload());
    res.json({ live });
  });

  app.delete('/api/lives/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const index = db.lives.findIndex((l) => l.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Live introuvable.' });
      return;
    }
    const [removed] = db.lives.splice(index, 1);
    db.liveMessages = db.liveMessages.filter((m) => m.liveId !== removed.id);
    db.liveParticipants = db.liveParticipants.filter((p) => p.liveId !== removed.id);
    saveDb(db);
    broadcastEvent('lives:updated', getPublicLivesPayload());
    broadcastEvent('stats:updated', getStatsPayload());
    res.json({ ok: true });
  });

  app.post('/api/lives/:id/join', (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const live = db.lives.find((l) => l.id === req.params.id && l.isActive);
    if (!live) {
      res.status(404).json({ error: 'Live introuvable.' });
      return;
    }
    const userId = req.auth?.userId || `guest-${crypto.randomUUID().slice(0, 8)}`;
    const isAdmin = req.auth?.role === 'ADMIN';
    const existing = db.liveParticipants.find(
      (p) => p.liveId === live.id && p.userId === userId
    );
    if (!existing) {
      db.liveParticipants.push({
        clientId: `http-${userId}`,
        liveId: live.id,
        userId,
        name: req.auth?.name || 'Supporter invité',
        role: req.auth?.role || 'USER',
        isGuest: !req.auth,
        // All non-admin users start muted by default
        micEnabled: isAdmin ? true : !live.allMutedByDefault,
        handRaised: false,
        joinedAt: new Date().toISOString(),
      });
      saveDb(db);
    }
    broadcastLivePresence(live.id);
    res.json({
      participants: db.liveParticipants.filter((p) => p.liveId === live.id),
      myUserId: userId,
    });
  });

  app.post('/api/lives/:id/leave', (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const liveId = String(req.params.id);
    const userId = req.auth?.userId || (typeof req.body?.guestUserId === 'string' ? req.body.guestUserId : '');
    if (userId) {
      db.liveParticipants = db.liveParticipants.filter(
        (p) => !(p.liveId === liveId && p.userId === userId)
      );
      saveDb(db);
      broadcastLivePresence(liveId);
    }
    res.json({ ok: true });
  });

  app.post('/api/lives/:id/hand', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const liveId = String(req.params.id);
    const participant = db.liveParticipants.find(
      (p) => p.liveId === liveId && p.userId === req.auth!.userId
    );
    if (!participant) {
      res.status(404).json({ error: 'Rejoignez le Live avant de lever la main.' });
      return;
    }
    participant.handRaised = Boolean(req.body?.raised);
    saveDb(db);
    broadcastLivePresence(liveId);
    res.json({ participants: db.liveParticipants.filter((p) => p.liveId === liveId) });
  });

  app.post('/api/lives/:id/chat', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const live = db.lives.find((l) => l.id === req.params.id && l.isActive);
    if (!live) {
      res.status(404).json({ error: 'Live introuvable.' });
      return;
    }
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 350) : '';
    if (!text) {
      res.status(400).json({ error: 'Message vide.' });
      return;
    }
    const msg = {
      id: `lmsg-${crypto.randomUUID().slice(0, 8)}`,
      liveId: live.id,
      userId: req.auth!.userId,
      userName: req.auth!.name,
      userRole: req.auth!.role,
      text,
      createdAt: new Date().toISOString(),
    };
    db.liveMessages.push(msg);
    if (db.liveMessages.length > 250) {
      db.liveMessages = db.liveMessages.slice(-200);
    }
    saveDb(db);
    broadcastEvent('live:chat_message', msg);
    res.status(201).json({ message: msg });
  });

  app.post(
    '/api/lives/:id/admin/mic',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const db = loadDb();
      const liveId = String(req.params.id);
      const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId : '';
      const participant = db.liveParticipants.find(
        (p) => p.liveId === liveId && p.userId === targetUserId
      );
      if (!participant || participant.isGuest) {
        res.status(404).json({ error: 'Participant introuvable.' });
        return;
      }
      participant.micEnabled = Boolean(req.body?.micEnabled);
      if (participant.micEnabled) {
        participant.handRaised = false;
      }
      saveDb(db);
      broadcastLivePresence(liveId);
      res.json({ participants: db.liveParticipants.filter((p) => p.liveId === liveId) });
    }
  );

  app.post(
    '/api/lives/:id/admin/hand',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const db = loadDb();
      const liveId = String(req.params.id);
      const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId : '';
      const accept = Boolean(req.body?.accept);
      const participant = db.liveParticipants.find(
        (p) => p.liveId === liveId && p.userId === targetUserId
      );
      if (!participant || participant.isGuest) {
        res.status(404).json({ error: 'Participant introuvable.' });
        return;
      }
      participant.handRaised = false;
      participant.micEnabled = accept;
      saveDb(db);
      broadcastLivePresence(liveId);
      res.json({ participants: db.liveParticipants.filter((p) => p.liveId === liveId) });
    }
  );

  app.post(
    '/api/lives/:id/admin/mute-all',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const db = loadDb();
      const liveId = String(req.params.id);
      for (const p of db.liveParticipants) {
        if (p.liveId === liveId && p.role !== 'ADMIN') {
          p.micEnabled = false;
          p.handRaised = false;
        }
      }
      saveDb(db);
      broadcastLivePresence(liveId);
      res.json({ participants: db.liveParticipants.filter((p) => p.liveId === liveId) });
    }
  );

  app.post(
    '/api/lives/:id/admin/unmute-all',
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const db = loadDb();
      const liveId = String(req.params.id);
      for (const p of db.liveParticipants) {
        if (p.liveId === liveId && !p.isGuest) {
          p.micEnabled = true;
          p.handRaised = false;
        }
      }
      saveDb(db);
      broadcastLivePresence(liveId);
      res.json({ participants: db.liveParticipants.filter((p) => p.liveId === liveId) });
    }
  );

  // Archives
  app.get('/api/archives', (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const userId = req.auth?.userId;
    const archives = [...db.archives]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((item) => {
        const comments = db.comments
          .filter((c) => c.targetType === 'archive' && c.targetId === item.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return {
          ...item,
          likeCount: item.likes.length,
          likedByMe: userId ? item.likes.includes(userId) : false,
          comments,
        };
      });
    res.json({ archives });
  });

  app.post(
    '/api/archives',
    requireAdmin,
    upload.single('file'),
    (req: AuthenticatedRequest, res: Response) => {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const rawType = req.body?.mediaType;
      const mediaType: ArchiveMediaType =
        rawType === 'video' || rawType === 'text' || rawType === 'image' || rawType === 'other'
          ? rawType
          : 'other';
      const year = typeof req.body?.year === 'string' ? req.body.year.trim() : '';
      const description =
        typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const textContent =
        typeof req.body?.textContent === 'string' ? req.body.textContent.trim() : '';
      const rawExternalUrl =
        typeof req.body?.externalUrl === 'string' ? req.body.externalUrl.trim() : '';

      if (title.length < 3) {
        res.status(400).json({ error: "Le titre de l'archive doit contenir au moins 3 caractères." });
        return;
      }

      let externalUrl = '';
      if (rawExternalUrl) {
        const checked = validateExternalHttpUrl(rawExternalUrl);
        if (!checked) {
          res.status(400).json({ error: 'Lien externe invalide (HTTP/HTTPS requis).' });
          return;
        }
        externalUrl = checked;
      }

      const fileUrl = req.file ? `/uploads/archives/${req.file.filename}` : '';
      const mimeType = req.file ? req.file.mimetype : '';

      if (mediaType === 'text' && textContent.length < 10 && description.length < 10) {
        res.status(400).json({ error: 'Veuillez saisir un texte historique complet.' });
        return;
      }
      if ((mediaType === 'video' || mediaType === 'image') && !fileUrl && !externalUrl) {
        res.status(400).json({ error: 'Veuillez importer un fichier ou indiquer un lien valide.' });
        return;
      }

      const db = loadDb();
      const archive = {
        id: `arch-${crypto.randomUUID().slice(0, 8)}`,
        title,
        mediaType,
        year: year || 'Historique',
        description,
        textContent,
        fileUrl,
        externalUrl,
        mimeType,
        authorName: req.auth!.name,
        likes: [],
        createdAt: new Date().toISOString(),
      };
      db.archives.unshift(archive);
      saveDb(db);
      broadcastEvent('archives:updated', { ok: true });
      broadcastEvent('stats:updated', getStatsPayload());
      res.status(201).json({ archive: { ...archive, likeCount: 0, likedByMe: false, comments: [] } });
    }
  );

  app.delete('/api/archives/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const index = db.archives.findIndex((a) => a.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Archive introuvable.' });
      return;
    }
    const [removed] = db.archives.splice(index, 1);
    if (removed.fileUrl && removed.fileUrl.startsWith('/uploads/archives/')) {
      const filename = path.basename(removed.fileUrl);
      const targetPath = resolveConfinedPath(ARCHIVE_UPLOADS_DIR, filename);
      if (targetPath && fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
    }
    db.comments = db.comments.filter(
      (c) => !(c.targetType === 'archive' && c.targetId === removed.id)
    );
    saveDb(db);
    broadcastEvent('archives:updated', { ok: true });
    broadcastEvent('stats:updated', getStatsPayload());
    res.json({ ok: true });
  });

  app.post('/api/archives/:id/like', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const archive = db.archives.find((a) => a.id === req.params.id);
    if (!archive) {
      res.status(404).json({ error: 'Archive introuvable.' });
      return;
    }
    const uid = req.auth!.userId;
    const idx = archive.likes.indexOf(uid);
    if (idx === -1) {
      archive.likes.push(uid);
    } else {
      archive.likes.splice(idx, 1);
    }
    saveDb(db);
    broadcastEvent('archives:updated', { ok: true });
    res.json({ likeCount: archive.likes.length, likedByMe: idx === -1 });
  });

  app.post(
    '/api/archives/:id/comments',
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const db = loadDb();
      const archive = db.archives.find((a) => a.id === req.params.id);
      if (!archive) {
        res.status(404).json({ error: 'Archive introuvable.' });
        return;
      }
      const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
      if (content.length < 2 || content.length > 600) {
        res
          .status(400)
          .json({ error: 'Le commentaire doit contenir entre 2 et 600 caractères.' });
        return;
      }
      const comment = {
        id: `cmt-${crypto.randomUUID().slice(0, 8)}`,
        targetType: 'archive' as const,
        targetId: archive.id,
        userId: req.auth!.userId,
        userName: req.auth!.name,
        userRole: req.auth!.role,
        content,
        createdAt: new Date().toISOString(),
      };
      db.comments.unshift(comment);
      saveDb(db);
      broadcastEvent('archives:updated', { ok: true });
      broadcastEvent('community:updated', { ok: true });
      res.status(201).json({ comment });
    }
  );

  app.delete('/api/comments/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const index = db.comments.findIndex((c) => c.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'Commentaire introuvable.' });
      return;
    }
    const comment = db.comments[index];
    if (comment.userId !== req.auth!.userId && req.auth!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Action non autorisée.' });
      return;
    }
    db.comments.splice(index, 1);
    saveDb(db);
    broadcastEvent('news:updated', { ok: true });
    broadcastEvent('archives:updated', { ok: true });
    broadcastEvent('community:updated', { ok: true });
    res.json({ ok: true });
  });

  app.get('/api/community/feed', (_req: Request, res: Response) => {
    const db = loadDb();
    const feed = [...db.comments]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 40)
      .map((comment) => {
        let targetTitle = 'Publication Taraji';
        if (comment.targetType === 'news') {
          const found = db.news.find((n) => n.id === comment.targetId);
          if (found) targetTitle = found.title;
        } else {
          const found = db.archives.find((a) => a.id === comment.targetId);
          if (found) targetTitle = found.title;
        }
        return {
          ...comment,
          targetTitle,
        };
      });
    res.json({ feed, memberCount: db.users.length });
  });

  app.post('/api/user/favorites', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const itemType = req.body?.itemType;
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    if ((itemType !== 'news' && itemType !== 'archive') || !itemId) {
      res.status(400).json({ error: 'Paramètres de favori invalides.' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.userId);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    const existingIndex = user.favorites.findIndex(
      (f) => f.itemType === itemType && f.itemId === itemId
    );
    if (existingIndex === -1) {
      user.favorites.unshift({ itemType, itemId, savedAt: new Date().toISOString() });
    } else {
      user.favorites.splice(existingIndex, 1);
    }
    saveDb(db);
    res.json({ favorites: user.favorites });
  });

  app.post('/api/user/history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const itemType = req.body?.itemType;
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    if ((itemType !== 'news' && itemType !== 'archive' && itemType !== 'match') || !itemId || !title) {
      res.status(400).json({ error: 'Entrée historique invalide.' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.userId);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    user.history = user.history.filter((h) => !(h.itemType === itemType && h.itemId === itemId));
    user.history.unshift({ itemType, itemId, title, viewedAt: new Date().toISOString() });
    user.history = user.history.slice(0, 25);
    saveDb(db);
    res.json({ history: user.history });
  });

  app.use((err: Error, _req: Request, res: Response, _next: express.NextFunction) => {
    res.status(400).json({ error: err.message || 'Erreur de requête.' });
  });

  return app;
}
