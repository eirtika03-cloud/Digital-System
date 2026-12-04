import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { flushDatabaseWritesMiddleware, initializeDatabase } from './server/db';
import { createApiRouter } from './server/routes';
import { apiErrorHandler, apiNotFoundHandler, corsHeaders, securityHeaders } from './server/http';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  await initializeDatabase();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeaders());
  app.use(corsHeaders());
  app.use(express.json({ limit: '1mb' }));

  // Mount API routes
  app.use(flushDatabaseWritesMiddleware);
  app.use('/api', createApiRouter());
  app.use('/api', apiNotFoundHandler);
  app.use('/api', apiErrorHandler);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found.');
      }
    });
  } else {
    const vite = await createViteServer({
      configFile: path.resolve(process.cwd(), 'frontend/vite.config.ts'),
      root: path.resolve(process.cwd(), 'frontend'),
      plugins: [
        {
          name: 'disable-hmr-client-ws',
          enforce: 'post',
          transform(code, id) {
            const cleanId = id.split('?')[0].replace(/\\/g, '/');
            if (cleanId.endsWith('/vite/dist/client/client.mjs')) {
              return {
                code: code
                  .replace('console.debug("[vite] connecting...");', '')
                  .replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* HMR disabled: WebSocket connection suppressed */',
                  ),
                map: null,
              };
            }
          },
        },
      ],
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FocusLedger server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  const safeErrorType = err instanceof Error ? err.name : 'UnknownError';
  console.error('Failed to start FocusLedger server:', safeErrorType);
  process.exit(1);
});
