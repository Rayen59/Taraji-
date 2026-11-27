import http from 'node:http';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { createApp } from './server/app.ts';
import { setupRealtimeServer } from './server/realtime.ts';

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const app = createApp();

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
