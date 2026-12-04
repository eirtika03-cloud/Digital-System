# PROJECT MEMORY

## Current State
- FocusLedger has a broad Express API integrated with the React UI.
- Backend and frontend are separated into top-level folders, with shared contracts under `shared/`.
- Current phase: verify the split and push without removing the latest GitHub features.
- Production readiness is blocked by process-local JSON storage and sessions.

## Completed
- Auth, study workspace, planner, reports, admin, and Learning Zone routes exist.
- Project context and API contracts are documented under `docs/`.
- Baseline HTTP security and safe API errors are implemented and covered by focused tests.

## In Progress
- Verify folder paths, build, and tests before pushing.

## Important Decisions
- Preserve same-origin API paths, current DTOs, and `{ error }` error bodies.
- Do not choose a production database/session service without deployment requirements.

## Important Constraints
- UI is the only source of provisional backend requirements; no PRD or architecture diagram was found.
- The app is currently single-process and local-disk oriented.

## Known Issues
- Sessions are memory-only; JSON writes are not a multi-instance storage solution.
- Focused HTTP hardening tests now exist; auth/ownership and feature flows still lack automated coverage.

## Next Actions
- Decide durable database and shared session storage before production scaling.
- Add automated tests for authorization, validation, and critical flows.
- Confirm rate limits against expected public traffic and use a shared limiter if scaling.

## Important Files
- `backend/server.ts`: Express startup and middleware order.
- `backend/server/routes.ts`: core, auth, report, and admin API routes.
- `backend/server/learningRoutes.ts`: Learning Zone routes.
- `backend/server/db.ts`: JSON persistence and seed/migration logic.
- `frontend/src/`: React application and views.
- `shared/types.ts`: contracts shared by frontend and backend.
- `docs/API_CONTRACT.md`, `docs/SECURITY.md`, `docs/TODO.md`: API and implementation context.
