# FocusLedger

FocusLedger is a study planning and productivity app for students, with an administrator portal and a Learning Zone.

## Project structure

- `frontend/` contains the React/Vite application, screens, design references, and static assets.
- `backend/` contains the Express API, route modules, data access, and backend tests.
- `shared/types.ts` contains TypeScript contracts shared by the API and UI.
- The root `package.json` manages monorepo scripts and dependencies.
- The current backend uses JSON file persistence and is designed for one server process.

## Run locally

Requirements: Node.js.

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and set any secrets needed for enabled integrations.
3. Start the app: `npm run dev`

The server serves the frontend and API at `http://localhost:3000` by default. The demo workspace is available from the login screen.

## Build and checks

- `npm run build` builds the frontend into the root `dist/` directory.
- `npm run lint` runs the TypeScript check.
- `npm test` runs backend HTTP middleware tests.

## Backend and API

The Express API is mounted at `/api`. Its current routes and access groups are summarized in [docs/API_CONTRACT.md](docs/API_CONTRACT.md). Persistent project context, data shape, security notes, and pending production work live under `docs/`.

## Environment

See `.env.example`. Configure secrets in the deployment environment and never commit `.env` files. `ADMIN_PASSCODE` configures administrator login. `GEMINI_API_KEY` is only needed for Gemini-backed functionality.

## Deployment status

The current JSON store and in-memory sessions require one server process and local persistent disk. Shared durable database/session storage, backups, monitoring, and production hardening remain prerequisites for a scaled production deployment; see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
