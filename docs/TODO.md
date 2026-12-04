# Backend TODO

## Before production

- [ ] Confirm an authoritative PRD, business rules, and target deployment architecture.
- [ ] Choose and migrate to durable transactional database and shared session storage.
- [x] Add baseline rate limiting and security headers; switch the in-memory limiter to shared storage when deploying multiple instances.
- [x] Centralize unexpected API error handling while preserving the frontend error contract.
- [ ] Expand structured logging and operational monitoring for the target deployment.
- [ ] Add automated backend coverage for authentication, authorization, and core learning/report flows.
- [ ] Define backup, restore, secret, monitoring, and private report-storage procedures.

## Current

- [x] Map existing API and frontend calls.
- [x] Record current architecture and constraints.
- [ ] Verify frontend flows against a confirmed product requirements document.
