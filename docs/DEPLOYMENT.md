# Deployment

## Current local setup

- Node.js is required. Install dependencies with `npm install`.
- Copy `.env.example` to a local environment file and provide secrets as needed; do not commit it.
- `npm run dev` runs Express with Vite middleware. `npm run build` builds the frontend; `npm start` starts the production server.
- Set `PORT`, `NODE_ENV=production`, and `ADMIN_PASSCODE` through the hosting environment. Set `GEMINI_API_KEY` only if Gemini-backed behavior is enabled.

## Production requirements not yet met

Use durable shared database and session storage, configure persistent private report storage and backups, use HTTPS behind a trusted proxy, set operational health/monitoring and rate limits, and define migration/restore procedures. The current local JSON file and in-memory sessions constrain deployment to a single process with persistent local disk.
