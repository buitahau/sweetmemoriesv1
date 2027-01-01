# 03 Grant procedure and e2e admin seeding

**Status:** in progress (two verification items not run)
**Side:** backend
**Size:** S
**Dependencies:** 01, 02
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [x] Document grant and revoke in `docs/infra/`
- [x] Extend the ADR 0009 seed helper with an admin-User option

## Verification

- [ ] Following the doc locally grants and revokes Admin (not run: no database available to the developer)
- [x] The helper still refuses non-local databases
- [ ] Smoke e2e: a seeded Admin gets 200 on `/admin`, a seeded user gets 404 (not run: skips as BLOCKED without `E2E_SEED_*`; run `pytest e2e/admin-access -rs -k '2_2 or 2_4'` against a local DB and `pnpm start`)

## Summary

**Built:** `docs/infra/admin-role.md` (grant, revoke, list, local verification, e2e seeding) linked from `docs/infra/README.md`; `role="user"|"admin"` option on `helpers.seed_signed_in_session` (inserted with the User, validated before any I/O), used by the `seed` fixture in `e2e/conftest.py`. Guard unchanged. Tests: `e2e/admin-access/test_admin_access_seed_helper.py`. Smoke e2e is covered by `test_admin_access.py` 2.2 (user 404) and 2.4 (admin 200); it skips as BLOCKED without seed variables.

**Run 2027-01-01 (no database):** `pnpm build`, then `with_server.py --server "pnpm start" --port 3000 -- pytest e2e/admin-access -rs`: 8 passed (2.1 anonymous redirect on `/admin` and `/admin/templates`, seed-helper unit checks), 3 skipped as BLOCKED (2.2, 2.4, 2.5: no `E2E_SEED_DATABASE_URL`). Screenshots (looked at, login page shown): `e2e/admin-access/screenshots/2_1_admin.png`, `2_1_admin_templates.png`. The signed-in items still need a database.

**Review follow-up:** the two unchecked verification items still need a run by someone with a local or allow-listed Neon branch (`pnpm start`, `E2E_SEED_*`, then `pytest e2e/admin-access -rs -k '2_2 or 2_4 or 2_5'` and `docs/infra/admin-role.md` "Verify locally"). Record result and screenshot paths here. The developer environment has no database or seed variables, so this was not run. Spec gaps for the business-analyst: US-admin-access-1 has no failure or edge case (for example a revoked Admin reloading `/dashboard`); US-admin-access-2 has no edge case for an unknown `/admin/*` child opened by an Admin.

**Dev test follow-up (2027-01-01):** the tester's BLOCKED results (2.2, 2.4, 2.5 and the local grant/revoke) are environmental, not code defects: no `E2E_SEED_*` and the seed guard correctly refuses the dev Worker. The grant, revoke and zero-row (unknown email) SQL from `docs/infra/admin-role.md` was run on a throwaway Postgres 16 (docker) against a minimal `user` table: grant returned one row with role `admin` (email matched case-insensitively), revoke returned role `user`, unknown email returned zero rows. Still open: the signed-in e2e (2.2, 2.4, 2.5) and the app-level `/admin` check, which need `pnpm start` plus a Neon developer branch with migrations. Unit tests 500/500, lint, typecheck and build pass.
