# FocusLedger

FocusLedger is a study planning and productivity app for students, with an administrator portal and a Learning Zone.

## Project structure

- `frontend/` contains the React/Vite application, screens, design references, and static assets.
- `backend/` contains the Express API, route modules, data access, and backend tests.
- `shared/types.ts` contains TypeScript contracts shared by the API and UI.
- The root `package.json` manages monorepo scripts and dependencies.
- The backend uses MongoDB Atlas when `MONGODB_URI` is set; local development can use the legacy JSON file store.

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

The backend keeps an in-memory working copy for existing synchronous routes and persists it to MongoDB Atlas when configured. JSON files remain the local fallback and one-time migration source. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

### Separate Vercel frontend and Render backend

- On Render, deploy the repository's backend with `npm install` as the build command and `npm start` as the start command. Render supplies `PORT`; the start script sets production mode.
- Set `MONGODB_URI` on Render to your Atlas connection string and optionally set `MONGODB_DB_NAME` (defaults to `digital_system`). The existing JSON state is imported once only when the MongoDB `application_state` collection has no `primary` document.
- The backend allows `https://digital-system-seven.vercel.app` by default. Set `CORS_ORIGINS` on Render only if you need to change it or allow additional exact origins (comma-separated, no trailing slashes).
- The frontend defaults to `https://digital-system-feky.onrender.com`. If the backend URL changes, set `VITE_API_BASE_URL` on Vercel to the new Render service origin (no trailing slash), then redeploy the frontend.
- The frontend appends its existing `/api/...` paths to `VITE_API_BASE_URL`. Leave it empty for local same-origin development.
- Attach a Render persistent disk mounted at `/var/data` and set `FOCUSLEDGER_DATA_DIR=/var/data` if report downloads must persist across restarts. MongoDB stores account and study records.
- Set `ADMIN_PASSCODE` in Render before enabling the admin portal. Production does not permit an unconfigured first-admin claim.
- Keep the Render service to one instance; the app uses an in-process working copy and process-local rate limits.
