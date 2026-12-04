# FocusLedger Context

FocusLedger is a student study-planning and productivity app with an admin portal. Students track subjects, topics, focus sessions, distractions, plans, goals, reports, and learning activities. Administrators manage accounts and learning content.

- **Users:** students and administrators; records currently use the single `tenant-default` tenant.
- **Stack:** React 19, TypeScript, Vite, Express 4, Node.js, MongoDB Atlas; JSON file fallback for local development and migration.
- **Backend:** Express API under `/api`; routes preserve the synchronous in-process data contract and persist state to MongoDB when configured.
- **Authentication:** session token hashes are stored with the MongoDB application state; HttpOnly cookie plus frontend tab-session bearer token; scrypt password hashes.
- **Status:** substantial API and frontend integration exist. No authoritative PRD or architecture diagram was found; the design HTML is UI reference material.
- **Phase:** migrate existing JSON state into MongoDB Atlas and validate the configured production connection; the current process-local cache/rate limiter is designed for a single backend instance.
- **Constraints:** preserve the current frontend contract; avoid introducing product behavior unsupported by the UI or available requirements.
