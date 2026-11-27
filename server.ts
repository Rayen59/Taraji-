import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  broadcastEvent,
  getPublicLivesPayload,
  getPublicMatchesPayload,
  getStatsPayload,
  setupRealtimeServer,
} from './server/realtime.ts';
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
} from './server/security.ts';
import { loadDb, saveDb, type ArchiveMediaType, type StoredUser } from './server/store.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
const ARCHIVE_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'archives');
fs.mkdirSync(ARCHIVE_UPLOADS_DIR, { recursive: true });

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
    fs.mkdirSync(ARCHIVE_UPLOADS_DIR, { recursive: true });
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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Scoped CORS for external Vercel frontend pointing to this Node server
  const allowedOrigin = process.env.CORS_ORIGIN?.trim();
  if (allowedOrigin) {
    app.use((req, res, next) => {
      if (req.headers.origin === allowedOrigin) {
        res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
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

  // Ensure initial blank DB exists on startup
  loadDb();

  // Confined upload serving route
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

  // Public stats (including public member counter)
  app.get('/api/stats', (_req: Request, res: Response) => {
    res.json(getStatsPayload());
  });

  // Auth: Register (always creates USER role)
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

  // Auth: Login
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

  // Auth: Logout
  app.post('/api/auth/logout', (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Auth: Current user profile
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    const user = db.users.find((u) => u.id === req.auth!.userId);
    if (!user) {
      res.status(401).json({ error: 'Session expirée.' });
      return;
    }
    res.json({ user: sanitizeUserResponse(user) });
  });

  // News: Public list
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

  // News: Admin create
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

  // News: Admin update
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

  // News: Admin delete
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

  // News: Like toggle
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

  // News: Comment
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

  // Matches & Chaîne Taraji: Public schedule (streamUrl NEVER exposed publicly)
  app.get('/api/matches', (_req: Request, res: Response) => {
    res.json({ matches: getPublicMatchesPayload() });
  });

  // Matches: Admin full list
  app.get('/api/admin/matches', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const db = loadDb();
    res.json({ matches: db.matches });
  });

  // Matches: Admin create (supports opponent logo upload or URL, score, minute, period)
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

  // Matches: Admin full update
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

  // Matches: Ultra-fast live score/time sync endpoint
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

  // Matches: Admin delete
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

  // Chaîne Taraji server-side stream embed wrapper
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
    const escapedUrl = escapeHtml(safeUrl);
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
    sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
    title="Diffusion ${escapedSource}"
  ></iframe>
</body>
</html>`);
  });

  // Ticker Band (Bande sous le live)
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

  // Live Audio & Ambiance Rooms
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
    saveDb(db);
    broadcastEvent('lives:updated', getPublicLivesPayload());
    broadcastEvent('stats:updated', getStatsPayload());
    res.status(201).json({ live });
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
    saveDb(db);
    broadcastEvent('lives:updated', getPublicLivesPayload());
    broadcastEvent('stats:updated', getStatsPayload());
    res.json({ ok: true });
  });

  // Archives: Public list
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

  // Archives: Admin upload / publish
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

  // Archives: Admin delete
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

  // Archives: Like toggle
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

  // Archives: Comment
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

  // Comments: Delete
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

  // Community Feed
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

  // User Favorites toggle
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

  // User Navigation History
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

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  setupRealtimeServer(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Serveur TARAJI HTTP + WebSocket actif sur http://0.0.0.0:${PORT}`);
  });
}

startServer();
