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
- `npm test` runs backend HTTP and authentication lifecycle tests.

## Backend and API

The Express API is mounted at `/api`. Its current routes and access groups are summarized in [docs/API_CONTRACT.md](docs/API_CONTRACT.md). Persistent project context, data shape, security notes, and pending production work live under `docs/`.

## Environment

See `.env.example`. Configure secrets in the deployment environment and never commit `.env` files. `ADMIN_PASSCODE` configures administrator login. `GEMINI_API_KEY` is only needed for Gemini-backed functionality.

## Deployment status

The backend stores application data and hashed session records in JSON files. It requires one server process and persistent disk; multi-instance deployment still requires shared database/session storage, backups, monitoring, and further production hardening. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

### Separate Vercel frontend and Render backend

- On Render, deploy the repository's backend with `npm install` as the build command and `npm start` as the start command. Render supplies `PORT`; the start script sets production mode.
- The backend allows `https://digital-system-seven.vercel.app` by default. Set `CORS_ORIGINS` on Render only if you need to change it or allow additional exact origins (comma-separated, no trailing slashes).
- The frontend defaults to `https://digital-system-feky.onrender.com`. If the backend URL changes, set `VITE_API_BASE_URL` on Vercel to the new Render service origin (no trailing slash), then redeploy the frontend.
- The frontend appends its existing `/api/...` paths to `VITE_API_BASE_URL`. Leave it empty for local same-origin development.
- Attach a Render persistent disk mounted at `/var/data` and set `FOCUSLEDGER_DATA_DIR=/var/data`. Startup copies the existing `data/focusledger.json` and report files to the disk if present.
- Set `ADMIN_PASSCODE` in Render before enabling the admin portal. Production does not permit an unconfigured first-admin claim.
- The backend uses JSON file storage, not MongoDB. Keep the Render service to one instance; the file store and rate limits are process-local.
