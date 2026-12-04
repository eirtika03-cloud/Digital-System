# Error Handling

Current route errors and centralized API fallback errors return JSON bodies shaped as `{ "error": "Human-readable message" }`. Malformed JSON returns 400, oversized bodies return 413, and unmatched API paths return 404. Unexpected errors return a generic 500 message and log request ID, method, path, and error type without returning stack traces. The frontend displays `error` from non-2xx JSON responses. Preserve this shape unless the frontend is updated in the same change.

Common statuses: 400 invalid input, 401 unauthenticated, 403 forbidden/suspended/origin rejected, 404 missing or inaccessible resource, 409 duplicate/conflicting action, 413 oversized request, 429 rate limited, and 500 unexpected server error. Avoid exposing stack traces, credentials, or internal paths.
