# API Contract

All routes are same-origin and mounted at `/api`. JSON errors use `{ "error": "..." }`; successful response shapes are defined by the existing frontend DTOs and calls. Authenticated writes require the session and origin/custom-header check. Unknown API paths return JSON 404 responses. Authentication/setup routes can return 429 when their per-IP limit is exceeded.

## Core routes

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Service status |
| GET | `/auth/me` | Public | Current session and admin setup status |
| POST | `/auth/register`, `/auth/login`, `/auth/demo`, `/auth/logout` | Public/session | Student account and session lifecycle |
| GET | `/workspace` | Student | Student dashboard state |
| POST | `/subjects`, `/subjects/:id/topics`, `/sessions`, `/distractions` | Student | Create study data |
| PATCH | `/topics/:id`, `/planner/rules`, `/planner/tasks/:id`, `/preferences` | Student | Update study data |
| POST | `/planner/generate`, `/goals`, `/notifications/mark-read`, `/reports/export` | Student | Planner, goals, notifications, reports |
| GET | `/reports/:id/download` | Student owner | Download private report |
| GET/POST/PATCH | `/admin/status`, `/admin/claim`, `/admin/login`, `/admin/overview`, `/admin/health`, `/admin/students/:id/status` | Public for setup/login; admin otherwise | Admin portal |

## Learning routes

`GET /learning/summary`, `/quizzes`, `/quizzes/:id`, `/quizzes/attempts/:attemptId`, `/flashcards`, `/practice`, `/mock-tests`; quiz submission; flashcard deck/card/review mutations; practice submissions; mock-test start, response save, submit, and result retrieval. Admin learning CRUD is mounted under `/admin/learning/*` and requires an admin session.

Request and response details are intentionally summarized here; preserve the shared DTOs in `shared/types.ts` and the frontend calls in `frontend/src/context/FocusLedgerContext.tsx` and learning views when changing a route.
