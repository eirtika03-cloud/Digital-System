# Security

## Implemented

- Passwords and admin passcodes are stored as salted scrypt hashes; comparison uses constant-time checks.
- Sessions use random identifiers, HttpOnly cookies, expiration, session regeneration at login, and origin/custom-header checks for cookie-authenticated writes.
- Authorization distinguishes student and admin routes and scopes student resources to the session identity.
- JSON request bodies are limited to 1 MB. Report paths are resolved from generated filenames and downloads check ownership.
- Baseline security headers are set, `X-Powered-By` is disabled, and request IDs are attached to responses.
- Login, registration, demo-session, and administrator setup/login endpoints have per-IP throttles.
- `.env*` and `data/` are ignored by Git; `.env.example` contains placeholders only.

## Production gaps

- Session records are in process memory, so restart invalidates sessions and multiple instances cannot share them.
- The rate limiter is in-process; use a shared limiter for multi-instance deployment and review thresholds against real traffic.
- Structured logs are currently emitted for unexpected API errors only; broader operational logging/monitoring is still needed.
- `trust proxy` is set to one hop; deployment must ensure only a trusted proxy can reach the app.
- JSON persistence is not suitable for concurrent multi-instance writes or operational backup/restore guarantees.
- Review account enumeration, demo-account exposure, and admin first-claim behavior against the intended public deployment policy.

Never log passwords, session tokens, passcodes, or secrets. Keep production secrets outside source control.
