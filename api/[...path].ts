import express from 'express';
import { flushDatabaseWritesMiddleware, initializeDatabase } from '../backend/server/db';
import { apiErrorHandler, apiNotFoundHandler, corsHeaders, securityHeaders } from '../backend/server/http';
import { createApiRouter } from '../backend/server/routes';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders());
app.use(corsHeaders());
app.use(express.json({ limit: '1mb' }));

app.use(async (_req, _res, next) => {
  try {
    await initializeDatabase();
    next();
  } catch (error) {
    next(error);
  }
});

app.use(flushDatabaseWritesMiddleware);
app.use('/api', createApiRouter());
app.use('/api', apiNotFoundHandler);
app.use('/api', apiErrorHandler);

export default app;
