import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { apiErrorHandler, apiNotFoundHandler, createRateLimiter, securityHeaders } from '../server/http';

function mockRequest(overrides: Record<string, unknown> = {}): Request {
  return {
    ip: '192.0.2.10',
    socket: { remoteAddress: '192.0.2.10' },
    secure: false,
    method: 'GET',
    path: '/api/test',
    ...overrides,
  } as unknown as Request;
}

function mockResponse(): Response & { statusCode: number; body: unknown; headers: Map<string, string> } {
  const response = {
    statusCode: 200,
    body: undefined as unknown,
    headers: new Map<string, string>(),
    setHeader(name: string, value: string) {
      this.headers.set(name.toLowerCase(), value);
      return this;
    },
    getHeader(name: string) {
      return this.headers.get(name.toLowerCase());
    },
    status(status: number) {
      this.statusCode = status;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  return response as unknown as Response & typeof response;
}

test('security headers include request ID and transport protections', () => {
  const res = mockResponse();
  securityHeaders()(mockRequest({ secure: true }), res, () => undefined);

  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('strict-transport-security'), 'max-age=31536000; includeSubDomains');
  assert.match(res.headers.get('x-request-id') ?? '', /^[0-9a-f-]{36}$/);
});

test('rate limiter rejects requests above its configured limit', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 1 });
  const firstResponse = mockResponse();
  let firstNextCalled = false;
  limiter(mockRequest(), firstResponse, () => { firstNextCalled = true; });
  assert.equal(firstNextCalled, true);

  const secondResponse = mockResponse();
  let secondNextCalled = false;
  limiter(mockRequest(), secondResponse, () => { secondNextCalled = true; });
  assert.equal(secondNextCalled, false);
  assert.equal(secondResponse.statusCode, 429);
  assert.deepEqual(secondResponse.body, { error: 'Too many requests. Please try again later.' });
  assert.ok(secondResponse.headers.has('retry-after'));
});

test('API not-found handler returns the frontend error contract', () => {
  const res = mockResponse();
  apiNotFoundHandler(mockRequest(), res, () => undefined);
  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { error: 'API endpoint not found.' });
});

test('central API error handler hides internal details and classifies parser errors', () => {
  const malformed = mockResponse();
  apiErrorHandler({ type: 'entity.parse.failed', message: 'private parser detail' }, mockRequest(), malformed, () => undefined);
  assert.equal(malformed.statusCode, 400);
  assert.deepEqual(malformed.body, { error: 'Request body contains invalid JSON.' });

  const unexpected = mockResponse();
  apiErrorHandler(new Error('database credential detail'), mockRequest(), unexpected, () => undefined);
  assert.equal(unexpected.statusCode, 500);
  assert.deepEqual(unexpected.body, { error: 'An unexpected server error occurred.' });
});
