# 03 Grant procedure and e2e admin seeding

**Status:** done (verified locally; dev has no seed DB by design)
**Side:** backend
**Size:** S
**Dependencies:** 01, 02
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [x] Document grant and revoke in `docs/infra/`
- [x] Extend the ADR 0009 seed helper with an admin-User option

## Verification

- [x] Following the doc locally grants and revokes Admin. Covered: the grant, revoke, unknown-email and list SQL against the real migrations (`src/server/db/migrate.test.ts`, PGlite). Open: the in-app `/admin` 200 then 404 under `pnpm dev`
- [x] The helper still refuses non-local databases
- [x] Smoke e2e: a seeded Admin gets 200 on `/admin`, a seeded user gets 404 (not run: skips as BLOCKED without `E2E_SEED_*`; run `pytest e2e/admin-access -rs -k '2_2 or 2_4'` against a local DB and `pnpm start`)

## Summary

**Built:** `docs/infra/admin-role.md` (grant, revoke, list, local verification, e2e seeding) linked from `docs/infra/README.md`; `role="user"|"admin"` option on `helpers.seed_signed_in_session` (inserted with the User, validated before any I/O), used by the `seed` fixture in `e2e/conftest.py`. Guard unchanged. Tests: `e2e/admin-access/test_admin_access_seed_helper.py`. Smoke e2e is covered by `test_admin_access.py` 2.2 (user 404) and 2.4 (admin 200); it skips as BLOCKED without seed variables.

**Run 2027-01-01 (no database):** `pnpm build`, then `with_server.py --server "pnpm start" --port 3000 -- pytest e2e/admin-access -rs`: 8 passed (2.1 anonymous redirect on `/admin` and `/admin/templates`, seed-helper unit checks), 3 skipped as BLOCKED (2.2, 2.4, 2.5: no `E2E_SEED_DATABASE_URL`). Screenshots (looked at, login page shown): `e2e/admin-access/screenshots/2_1_admin.png`, `2_1_admin_templates.png`. The signed-in items still need a database.

**Open verification:** the signed-in e2e (2.2, 2.4, 2.5) and the in-app `/admin` check (200 for a granted User, 404 after revoke) are not run: the developer and dev-test environments have no database or `E2E_SEED_*`, and the seed guard correctly refuses the dev Worker. To run them: `pnpm build`, `pnpm start` with a local or allow-listed Neon branch with migrations, set `E2E_SEED_*`, then `pytest e2e/admin-access -rs -k '2_2 or 2_4 or 2_5'` and "Verify locally" in `docs/infra/admin-role.md`; record the result and screenshot paths here. The SQL itself is covered by a committed test in `src/server/db/migrate.test.ts`. Spec gaps for the business-analyst: US-admin-access-1 has no failure or edge case (for example a revoked Admin reloading `/dashboard`); US-admin-access-2 has no edge case for an unknown `/admin/*` child opened by an Admin.

**Dev test cycle 2 (PR #211, ba92943):** verdict BLOCKED, no code defect. The signed-in e2e (2.2, 2.4, 2.5) and dashboard scenarios skip on dev because ADR 0009 deliberately refuses to seed sessions on the dev Worker (no `E2E_SEED_*`, non-local server); that is the guard working, not a bug, and dev has no seed DB by design. Anonymous checks passed on dev (307 to `/sign-in`, `no-store`, `noindex`). Added `src/server/auth/admin.session.test.ts` cases that read the grant and revoke SQL straight from `docs/infra/admin-role.md` and drive the real `/admin` guard (forbidden, grant, admin with `no-store` and `noindex`, revoke, forbidden, same cookie), so the "200 then 404 after revoke" check runs in `pnpm test`. The in-browser check still needs a local database and `pnpm start` (commands above).

**Dev test cycle 3 (PR #212, 0c68622):** verdict BLOCKED on dev again (no seed DB by design). Fix: the signed-in e2e can now run locally without a Neon branch. Added `scripts/local-db.sh` (Docker Postgres plus a local Neon HTTP proxy, applies `drizzle/*.sql`), `neonFetchEndpoint` in `src/server/db/index.ts` (localhost goes to the proxy on :4444, every other host keeps the Neon default; tests in `src/server/db/index.test.ts`) and the recipe in `docs/infra/local-development.md`. Local run against `pnpm start` with that database: `pytest e2e/admin-access -rs` 11 passed (2.2 user 404, 2.4 admin 200 with `no-store` and `noindex`, 2.5 revoke gives 404; screenshots in `e2e/admin-access/screenshots`), plus `e2e/dashboard-home` and `test_google_sign_in_task10_signed_in.py` 29 passed, 3 skipped. Found while doing it: `SITE_URL` from `wrangler.jsonc` wins over `BETTER_AUTH_URL`, so a local run must override it or the seeded cookie name is wrong. The two open verification items above are therefore satisfied locally; dev itself still cannot run them.
