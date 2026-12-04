# FocusLedger Context

FocusLedger is a student study-planning and productivity app with an admin portal. Students track subjects, topics, focus sessions, distractions, plans, goals, reports, and learning activities. Administrators manage accounts and learning content.

- **Users:** students and administrators; records currently use the single `tenant-default` tenant.
- **Stack:** React 19, TypeScript, Vite, Express 4, Node.js; JSON file storage in `data/focusledger.json`.
- **Backend:** Express API under `/api`; routes handle authorization and business logic, with synchronous JSON persistence and seeded demo data.
- **Authentication:** sessions persist as token hashes in the JSON store; HttpOnly cookie plus frontend tab-session bearer token; scrypt password hashes.
- **Status:** substantial API and frontend integration exist. No authoritative PRD or architecture diagram was found; the design HTML is UI reference material.
- **Phase:** document and harden the existing backend. Render requires a mounted persistent disk; multi-instance use still requires shared storage and session handling.
- **Constraints:** preserve the current frontend contract; avoid introducing product behavior unsupported by the UI or available requirements.
