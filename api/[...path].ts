import express from 'express';
import { getDb } from '../backend/server/db';
import { apiErrorHandler, apiNotFoundHandler, corsHeaders, securityHeaders } from '../backend/server/http';
import { createApiRouter } from '../backend/server/routes';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders());
app.use(corsHeaders());
app.use(express.json({ limit: '1mb' }));

// The JSON store is initialized in the function's writable temporary directory.
getDb();

app.use('/api', createApiRouter());
app.use('/api', apiNotFoundHandler);
app.use('/api', apiErrorHandler);

export default app;
