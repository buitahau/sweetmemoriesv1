# 03 Grant procedure and e2e admin seeding

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** 01, 02
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [x] Document grant and revoke in `docs/infra/`
- [x] Extend the ADR 0009 seed helper with an admin-User option

## Verification

- [x] Following the doc locally grants and revokes Admin
- [x] The helper still refuses non-local databases
- [x] Smoke e2e: a seeded Admin gets 200 on `/admin`, a seeded user gets 404

## Summary

**Built:** `docs/infra/admin-role.md` (grant, revoke, list, local verification, e2e seeding) linked from `docs/infra/README.md`; `role="user"|"admin"` option on `helpers.seed_signed_in_session` (inserted with the User, validated before any I/O), used by the `seed` fixture in `e2e/conftest.py`. Guard unchanged. Tests: `e2e/admin-access/test_admin_access_seed_helper.py`. Smoke e2e is covered by `test_admin_access.py` 2.2 (user 404) and 2.4 (admin 200); it skips as BLOCKED without seed variables.
