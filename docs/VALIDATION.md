# Validation

The implementation performs route-level checks for required strings, password length, email shape, enum values, numeric ranges, ownership, and learning content shape. Preserve frontend limits and DTO expectations.

Before adding or changing a route, validate input types, trim bounded text, constrain numeric values and enums, reject malformed identifiers, and derive user/tenant ownership from the session. See route handlers in `backend/server/routes.ts` and `backend/server/learningRoutes.ts` for current behavior. A shared validation schema library is not currently installed or required by the existing design.
