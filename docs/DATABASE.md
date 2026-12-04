# Database

## Current persistence

The application stores a versionless JSON document in `data/focusledger.json`. `backend/server/db.ts` seeds and migrates it at startup and replaces it through a temporary file on each transaction. Reports are stored separately under `data/reports`.

## Entity groups

- Identity: users, admin credential hash; sessions exist only in process memory.
- Study workspace: subjects, topics, study sessions, distractions, study tasks, goals, preferences, notifications.
- Reports and audit: report metadata, bounded audit log.
- Learning: quizzes/questions/options/attempts/responses; flashcard decks/cards/reviews; practice categories/questions/submissions/results; mock tests/questions/options/attempts/responses.

Records are associated with `tenantId`; student-owned records also carry `studentId`. Routes should derive both from the authenticated session and scope every lookup and mutation to owner and tenant. The JSON format has no database-enforced foreign keys, unique constraints, or indexes. Email uniqueness is checked in application code. No soft-delete policy is implemented; deletion is explicit for selected learning content.

## Migration need

Before production scaling, select a transactional shared database, define schema constraints and indexes from access patterns, and migrate the JSON seed/data shape. Session storage must also be shared and durable. These are deployment/product decisions, not assumed here.
