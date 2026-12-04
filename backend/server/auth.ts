import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb, withTransaction } from './db';

export interface SessionRecord {
  id: string;
  userId: string;
  tenantId: string;
  role: 'student' | 'admin';
  email: string;
  fullName: string;
  program: string;
  csrfToken: string;
  expiresAt: number;
}

declare global {
  namespace Express {
    interface Request {
      session?: SessionRecord;
    }
  }
}

const SESSION_COOKIE = 'fl_sid';
const SESSION_TTL_SHORT_MS = 1000 * 60 * 60 * 12; // 12h
const SESSION_TTL_LONG_MS = 1000 * 60 * 60 * 24 * 14; // 14d

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(plain: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function verifyPlaintextConstantTime(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim() === 'https';
  }
  return false;
}

export function createSession(
  req: Request,
  res: Response,
  user: {
    id: string;
    tenantId?: string;
    role: 'student' | 'admin';
    email: string;
    fullName: string;
    program: string;
  },
  keepActive = true
): SessionRecord {
  // Regenerate: invalidate any previous session token from cookie or bearer
  const prevSid = extractSessionId(req);
  if (prevSid) {
    const prevHash = hashSessionToken(prevSid);
    withTransaction((db) => {
      db.sessions = db.sessions.filter((session) => session.tokenHash !== prevHash);
    });
  }

  const id = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const ttl = keepActive ? SESSION_TTL_LONG_MS : SESSION_TTL_SHORT_MS;

  const record: SessionRecord = {
    id,
    userId: user.id,
    tenantId: user.tenantId || 'tenant-default',
    role: user.role,
    email: user.email,
    fullName: user.fullName,
    program: user.program,
    csrfToken,
    expiresAt: Date.now() + ttl,
  };
  withTransaction((db) => {
    db.sessions = db.sessions.filter((session) => session.expiresAt > Date.now());
    db.sessions.push({
      tokenHash: hashSessionToken(id),
      userId: record.userId,
      tenantId: record.tenantId,
      role: record.role,
      email: record.email,
      fullName: record.fullName,
      program: record.program,
      csrfToken: record.csrfToken,
      expiresAt: record.expiresAt,
    });
  });

  const https = isHttpsRequest(req);
  const cookieAttrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(id)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(ttl / 1000)}`,
    https ? 'Secure' : '',
    https ? 'SameSite=None' : 'SameSite=Lax',
    https ? 'Partitioned' : '',
  ]
    .filter(Boolean)
    .join('; ');

  res.setHeader('Set-Cookie', cookieAttrs);
  return record;
}

export function destroySession(req: Request, res: Response): void {
  const sid = extractSessionId(req);
  if (sid) {
    const tokenHash = hashSessionToken(sid);
    withTransaction((db) => {
      db.sessions = db.sessions.filter((session) => session.tokenHash !== tokenHash);
    });
  }
  const https = isHttpsRequest(req);
  const clearAttrs = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    https ? 'Secure' : '',
    https ? 'SameSite=None' : 'SameSite=Lax',
    https ? 'Partitioned' : '',
  ]
    .filter(Boolean)
    .join('; ');
  res.setHeader('Set-Cookie', clearAttrs);
}

function extractSessionId(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE] || null;
}

export function resolveSession(req: Request): SessionRecord | null {
  const sid = extractSessionId(req);
  if (!sid) return null;
  const tokenHash = hashSessionToken(sid);
  const stored = getDb().sessions.find((session) => session.tokenHash === tokenHash);
  if (!stored) return null;
  if (Date.now() > stored.expiresAt) {
    withTransaction((db) => {
      db.sessions = db.sessions.filter((session) => session.tokenHash !== tokenHash);
    });
    return null;
  }
  const { tokenHash: _tokenHash, ...record } = stored;
  return { id: sid, ...record };
}

export function verifyCsrfOrOrigin(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  // If authenticated strictly via Bearer header, CSRF cookie attack doesn't apply
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) return true;

  // Custom header check + Origin check on cookie-authenticated mutations
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith === 'FocusLedger') return true;

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const session = resolveSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (!verifyCsrfOrOrigin(req)) {
    res.status(403).json({ error: 'Origin verification failed' });
    return;
  }
  req.session = session;
  next();
}

export function requireRole(role: 'student' | 'admin') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const session = resolveSession(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!verifyCsrfOrOrigin(req)) {
      res.status(403).json({ error: 'Origin verification failed' });
      return;
    }
    if (session.role !== role) {
      res.status(403).json({ error: 'Insufficient role permissions' });
      return;
    }
    req.session = session;
    next();
  };
}
