# Changelog

## 2026-12-04

- Documented the existing FocusLedger backend, provisional requirements, frontend API surface, data model, security posture, and production gaps.
- Added baseline security headers, request IDs, per-IP authentication/setup throttles, JSON API 404 handling, and centralized safe parser/unexpected error responses.
- Verified TypeScript and production frontend build; HTTP smoke checks covered health, headers, malformed JSON, unknown paths, and login throttling.
- Added a focused Node test command and tests for the shared HTTP middleware.
- TypeScript check, production build, focused tests, and local HTTP smoke checks pass.
- Reorganized the repository into `backend/`, `frontend/`, and `shared/`, preserving the current GitHub main branch features.
