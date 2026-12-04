# Decisions

## DEC-001

**Decision:** Keep the existing same-origin Express API and frontend response contracts.
**Why:** The React app already calls these routes and relies on their DTO shapes.
**Alternatives considered:** Replacing the API or redesigning response formats.
**Impact:** Backend changes should remain incremental and frontend-compatible.
**Date:** 2026-12-04

## DEC-002

**Decision:** Treat the JSON document store and in-memory sessions as the current prototype architecture, not a production scaling target.
**Why:** No PRD or architecture diagram specifies a durable database/session service or deployment environment.
**Alternatives considered:** Selecting a database and session platform without deployment requirements.
**Impact:** Production deployment remains pending a storage/session decision.
**Date:** 2026-12-04

## DEC-003

**Decision:** Treat design HTML and UI API usage as provisional requirements.
**Why:** The only product prompt asks for screens to match references; it does not define backend business rules.
**Alternatives considered:** Inferring additional product behavior.
**Impact:** Requirements are labeled assumptions until an authoritative PRD is supplied.
**Date:** 2026-12-04

## DEC-004

**Decision:** Apply small in-memory per-IP rate limits to login, registration, demo-session, and admin credential setup routes; preserve the existing JSON `{ error }` response contract.
**Why:** These routes are exposed to credential guessing and automated account creation, and a dependency-free baseline is available within the current single-process design.
**Alternatives considered:** Adding a limiter dependency or shared rate-limit service before the deployment target is known.
**Impact:** Limits are process-local and reset on restart; multi-instance deployment needs shared storage and threshold review.
**Date:** 2026-12-04
