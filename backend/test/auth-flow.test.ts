import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'digital-system-auth-'));
process.env.FOCUSLEDGER_DATA_DIR = dataDir;
process.env.FOCUSLEDGER_SKIP_LEGACY_MIGRATION = '1';
process.env.CORS_ORIGINS = 'https://digital-system-seven.vercel.app';
process.env.NODE_ENV = 'production';
process.env.ADMIN_PASSCODE = '';

const [{ default: express }, { flushDatabaseWritesMiddleware, getDb, initializeDatabase }, { createApiRouter }, http] = await Promise.all([
  import('express'),
  import('../server/db'),
  import('../server/routes'),
  import('../server/http'),
]);

const app = express();
await initializeDatabase();
app.set('trust proxy', 1);
app.use(http.securityHeaders());
app.use(http.corsHeaders());
app.use(express.json());
app.use(flushDatabaseWritesMiddleware);
getDb();
app.use('/api', createApiRouter());
app.use('/api', http.apiNotFoundHandler);
app.use('/api', http.apiErrorHandler);

const server = app.listen(0, '127.0.0.1');
await new Promise<void>((resolve) => server.once('listening', resolve));
const address = server.address();
assert.ok(address && typeof address !== 'string');
const baseUrl = `http://127.0.0.1:${address.port}`;
const origin = 'https://digital-system-seven.vercel.app';

async function call(pathname: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  headers.set('Origin', origin);
  headers.set('X-Requested-With', 'FocusLedger');
  if (options.body) headers.set('Content-Type', 'application/json');
  return fetch(`${baseUrl}${pathname}`, { ...options, headers });
}

after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('registration, login, refresh persistence, logout, CORS and role permissions', async () => {
  const preflight = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,x-requested-with',
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');

  const previewOrigin = 'https://digital-system-9lj2iqzre-digital-system1.vercel.app';
  const previewPreflight = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'OPTIONS',
    headers: {
      Origin: previewOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,authorization,x-requested-with',
    },
  });
  assert.equal(previewPreflight.status, 204);
  assert.equal(previewPreflight.headers.get('access-control-allow-origin'), previewOrigin);

  const health = await call('/api/health');
  assert.equal(health.status, 200);
  assert.equal((await health.json() as { database: string }).database, 'json');

  const missingRegistrationFields = await call('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  assert.equal(missingRegistrationFields.status, 400);

  const duplicateRegistration = await call('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Duplicate Demo',
      email: 'elena.rostova@university.edu',
      password: 'secure-pass-123',
    }),
  });
  assert.equal(duplicateRegistration.status, 409);

  const missingLoginFields = await call('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  assert.equal(missingLoginFields.status, 400);

  const invalidLogin = await call('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'missing-user@example.edu', password: 'not-a-password' }),
  });
  assert.equal(invalidLogin.status, 401);

  const email = `auth-test-${Date.now()}@example.edu`;
  const registration = await call('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName: 'Auth Test Student', email, password: 'secure-pass-123' }),
  });
  assert.equal(registration.status, 201);
  const registered = (await registration.json()) as { sessionToken: string; workspace: unknown };
  assert.ok(registered.sessionToken);
  assert.ok(registered.workspace);
  assert.equal(JSON.stringify(registered).includes('secure-pass-123'), false);
  assert.equal(JSON.stringify(registered).includes('passwordHash'), false);

  const persistedDb = JSON.parse(fs.readFileSync(path.join(dataDir, 'focusledger.json'), 'utf8')) as {
    sessions: Array<{ tokenHash: string }>;
  };
  assert.ok(persistedDb.sessions.some((session) => session.tokenHash.length === 64));
  assert.ok(!JSON.stringify(persistedDb.sessions).includes(registered.sessionToken));

  const bearer = { Authorization: `Bearer ${registered.sessionToken}` };
  const meAfterRegistration = await call('/api/auth/me', { headers: bearer });
  assert.equal((await meAfterRegistration.json() as { authenticated: boolean }).authenticated, true);

  const refreshedMe = await call('/api/auth/me', { headers: bearer });
  assert.equal((await refreshedMe.json() as { authenticated: boolean }).authenticated, true);
  const workspace = await call('/api/workspace', { headers: bearer });
  assert.equal(workspace.status, 200);
  const studentCannotUseAdminApi = await call('/api/admin/overview', { headers: bearer });
  assert.equal(studentCannotUseAdminApi.status, 403);

  const logout = await call('/api/auth/logout', { method: 'POST', headers: bearer });
  assert.equal(logout.status, 200);
  const meAfterLogout = await call('/api/auth/me', { headers: bearer });
  assert.equal((await meAfterLogout.json() as { authenticated: boolean }).authenticated, false);
  const workspaceAfterLogout = await call('/api/workspace', { headers: bearer });
  assert.equal(workspaceAfterLogout.status, 401);

  const unconfiguredAdminClaim = await call('/api/admin/claim', {
    method: 'POST',
    body: JSON.stringify({ passcode: 'test-admin-passcode-123' }),
  });
  assert.equal(unconfiguredAdminClaim.status, 503);

  const login = await call('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'secure-pass-123' }),
  });
  assert.equal(login.status, 200);
  const loggedIn = (await login.json()) as { sessionToken: string };
  const studentBearer = { Authorization: `Bearer ${loggedIn.sessionToken}` };
  assert.equal(
    (await call('/api/auth/me', { headers: studentBearer }).then((response) => response.json()) as { authenticated: boolean }).authenticated,
    true,
  );

  process.env.ADMIN_PASSCODE = 'test-admin-passcode-123';
  const adminLogin = await call('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ passcode: 'test-admin-passcode-123' }),
  });
  assert.equal(adminLogin.status, 200);
  const admin = (await adminLogin.json()) as { sessionToken: string; role: string };
  assert.equal(admin.role, 'admin');
  const adminBearer = { Authorization: `Bearer ${admin.sessionToken}` };
  assert.equal((await call('/api/admin/overview', { headers: adminBearer })).status, 200);
  assert.equal((await call('/api/workspace', { headers: adminBearer })).status, 403);
});
