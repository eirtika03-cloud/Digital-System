# Business Rules

Rules visible in the current implementation:

- Only authenticated students can access their workspace and student learning routes.
- Admin routes require an administrator session; student status changes and learning-content management are admin-only.
- Student record access is scoped to the authenticated student and tenant.
- Suspended students cannot sign in; public demo access uses the seeded student account.
- Quiz and mock-test results are evaluated by the server; correct answers are omitted from active question payloads.
- Report downloads are limited to report records belonging to the requesting student and tenant.

These describe current behavior; no standalone PRD was available to confirm additional policies.
