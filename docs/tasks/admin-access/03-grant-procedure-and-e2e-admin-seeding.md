# 03 Grant procedure and e2e admin seeding

**Status:** todo
**Side:** backend
**Size:** S
**Dependencies:** 01, 02
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [ ] Document grant and revoke in `docs/infra/`
- [ ] Extend the ADR 0009 seed helper with an admin-User option

## Verification

- [ ] Following the doc locally grants and revokes Admin
- [ ] The helper still refuses non-local databases
- [ ] Smoke e2e: a seeded Admin gets 200 on `/admin`, a seeded user gets 404
