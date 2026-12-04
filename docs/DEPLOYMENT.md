# Deployment

## Current local setup

- Node.js is required. Install dependencies with `npm install`.
- Copy `.env.example` to a local environment file and provide secrets as needed; do not commit it.
- `npm run dev` runs Express with Vite middleware. `npm run build` builds the frontend; `npm start` starts the production server.
- Render supplies `PORT`; the start script sets `NODE_ENV=production`. Set `MONGODB_URI` on Render to activate Atlas storage; optionally set `MONGODB_DB_NAME` (default `digital_system`). The Node driver pings MongoDB during startup. If the target collection is empty, the app imports the current JSON state once and leaves the source file untouched.
- Set `ADMIN_PASSCODE` in Render before enabling admin access. Set `GEMINI_API_KEY` only if Gemini-backed behavior is enabled.
- For the Vercel frontend, set `VITE_API_BASE_URL=https://digital-system-1.onrender.com` at build time. The backend allows `https://digital-system-seven.vercel.app` and the current preview origin; configure additional exact origins with `CORS_ORIGINS`.
- If report files must persist across Render restarts, attach a disk at `/var/data` and set `FOCUSLEDGER_DATA_DIR=/var/data`. Application records and sessions are stored in MongoDB when `MONGODB_URI` is configured.

## Scaling and operations

The current route layer keeps a working copy in process memory and persists one bounded state document to MongoDB before returning write responses. It is designed for one backend instance; multiple instances would require a shared cache/locking strategy and shared rate limiting. Configure Atlas backups and restore procedures. The health endpoint is `GET /api/health`.
