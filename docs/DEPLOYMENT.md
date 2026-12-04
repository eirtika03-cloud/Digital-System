# Deployment

## Current local setup

- Node.js is required. Install dependencies with `npm install`.
- Copy `.env.example` to a local environment file and provide secrets as needed; do not commit it.
- `npm run dev` runs Express with Vite middleware. `npm run build` builds the frontend; `npm start` starts the production server.
- Render supplies `PORT`; the start script sets `NODE_ENV=production`. Set `ADMIN_PASSCODE` in Render before enabling admin access. Set `GEMINI_API_KEY` only if Gemini-backed behavior is enabled.
- For the Vercel frontend, set `VITE_API_BASE_URL=https://digital-system-feky.onrender.com` at build time. The backend allows `https://digital-system-seven.vercel.app` by default; configure additional exact origins with `CORS_ORIGINS`.
- Attach a Render persistent disk at `/var/data` and set `FOCUSLEDGER_DATA_DIR=/var/data`. On first startup, the app copies an existing `data/focusledger.json` and report files to the mounted disk without deleting the originals.

## Scaling and operations

The current JSON store, persistent sessions, reports, and rate limits are designed for one backend process on persistent disk. Multi-instance deployment needs shared storage and rate limiting. Configure backups and restore procedures before relying on the service as the only copy of user data. The health endpoint is `GET /api/health`.
