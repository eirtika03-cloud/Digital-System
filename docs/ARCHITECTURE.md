# Architecture

## Current design

The repository separates `frontend/` (React and Vite) from `backend/` (Express and route/data modules). `shared/types.ts` contains the API DTOs used by both. The root package scripts run the app and build the frontend. Express serves Vite middleware in development and the built frontend in production.

Requests flow from the React app to same-origin `/api` Express routes, then route-level validation and business logic, then `backend/server/db.ts` JSON storage in `data/focusledger.json`. Shared HTTP middleware adds request IDs and security headers, throttles authentication/setup routes, and returns consistent JSON errors for malformed API requests and unknown paths. PDF exports are written under `data/reports`. Learning seed content is defined in `backend/server/learningSeed.ts`. No cache, queue, object storage, or external service integration is configured.

The UI loads its session and workspace through `/api/auth/me` and `/api/workspace`. Mutations call feature routes and return updated workspace data. Learning routes return feature-specific DTOs. Admin routes check admin role before account or learning-content management.

## Boundaries and deployment

`backend/server.ts` serves the frontend from Vite middleware in development and the root `dist/` directory in production. The current JSON store and in-memory session map require one process and local persistent disk; horizontal scaling and restart-safe sessions are not supported. No authoritative PRD or architecture diagram was found. A shared database/session architecture requires an explicit deployment decision before implementation.
