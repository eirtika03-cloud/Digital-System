# Backend Requirements

No standalone PRD was present. The following requirements are derived from the implemented frontend and marked as assumptions until confirmed by a product specification.

| ID | Description | Source | Priority | Backend impact | Status |
|---|---|---|---|---|---|
| REQ-001 | Students can register, sign in, sign out, and enter the demo workspace. | ASSUMPTION: Login UI and API calls | High | Account validation, password hashing, sessions | Implemented |
| REQ-002 | Students manage subjects, topics, study sessions, and distractions. | ASSUMPTION: Student views and API calls | High | Student-owned records and workspace API | Implemented |
| REQ-003 | Students manage planner rules, generated tasks, goals, and focus preferences. | ASSUMPTION: Planner and preferences views | High | Persisted student workspace | Implemented |
| REQ-004 | Students view analytics, export private PDF reports, and manage notifications. | ASSUMPTION: Reports view and API calls | Medium | Aggregation, private report storage, ownership checks | Implemented |
| REQ-005 | Students use quizzes, flashcards, practice, and mock tests. | ASSUMPTION: Learning views and API routes | Medium | Learning records and attempt evaluation | Implemented |
| REQ-006 | Administrators manage student status and learning content. | ASSUMPTION: Admin portal and API calls | High | Role-restricted admin routes and audit records | Implemented |
| REQ-007 | Backend data and sessions remain available across restarts and multiple instances. | ASSUMPTION: Production operation | High | Shared durable database and session store | Pending |
