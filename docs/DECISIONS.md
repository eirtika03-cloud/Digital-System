# Decisions

## DEC-001

**Decision:** Keep the existing same-origin Express API and frontend response contracts.
**Why:** The React app already calls these routes and relies on their DTO shapes.
**Alternatives considered:** Replacing the API or redesigning response formats.
**Impact:** Backend changes should remain incremental and frontend-compatible.
**Date:** 2026-12-04

## DEC-002

**Decision:** Keep the existing JSON document store and persist hashed auth sessions alongside it for the single-instance Render deployment.
**Why:** The deployed application uses file-backed JSON and the user requested a minimal authentication fix without changing the data layer.
**Alternatives considered:** Replacing the current store with a database or shared session service.
**Impact:** Render needs a persistent disk; multi-instance scaling still requires shared database/session storage and a migration plan.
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
