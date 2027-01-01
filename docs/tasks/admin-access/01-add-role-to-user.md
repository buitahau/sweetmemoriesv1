# 01 Add role to User

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** ADR 0010 accepted ([0010](../../adr/0010-admin-role-and-template-surface.md))
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [x] Add `role` (`'user' | 'admin'`, not null, default `'user'`, `user_role_check` CHECK constraint) to the `user` schema
- [x] Generate and commit the migration
- [x] Make sure Better Auth never writes `role` from input

## Verification

- [x] Schema test: the default is `'user'`
- [x] The migration applies on PGlite
- [x] A fresh sign-in creates `role = 'user'`

## Summary

**Built:** `role` column on the `user` table (`'user' | 'admin'`, not null, default `'user'`, `user_role_check` CHECK constraint) in `src/server/db/schema/auth.ts`, migration `drizzle/0001_narrow_rhino.sql`, and a Better Auth config in `src/server/auth/auth.ts` that never accepts `role` from input (sign-up or update). Tests: `schema.test.ts` (default), `migrate.test.ts` (migration applies on PGlite), `role.session.test.ts` (real session path, role cannot be written from input), `auth.test.ts`.

**PRs:** [#205](https://github.com/buitahau/sweetmemoriesv1/pull/205) (feature), [#206](https://github.com/buitahau/sweetmemoriesv1/pull/206) (fix to the google-sign-in T03 static check so it matches the multi-line `user` pgTable export).

**Test on dev (attempt 2, 2027-01-01, deploy-dev run 53114380562 on d4a8c9d): PASS for this task's scope.** `pnpm test` 42 files / 478 tests passed, typecheck and lint clean. `/api/health` 200; `/api/auth/get-session` 200 null with no Set-Cookie; `POST /api/auth/sign-in/social` with `additionalFields: { role: "admin" }` returns only the Google redirect and a state cookie (no session, no role write). Playwright: `e2e/dashboard-home` 9 passed, `e2e/google-sign-in` 69 passed; signed-in cases skipped because the tester has no `E2E_SEED_*` credentials. Anonymous walkthrough at 1440, 768 and 375 px behaved as expected. `/admin` and `/admin/templates` return 404 instead of the redirect US-admin-access-2.1 specifies; expected until task 02.

**Evidence (tester machine, not committed):** `/tmp/sm-attempt2/evidence/` (`google-sign-in-dev.log`, `walkthrough-results.json`, `{desktop,tablet,mobile}-*.png`, `*-console-network.json`), `/tmp/sm-attempt2/walkthrough.py`.

**Fix cycles:** 1 (PR #206 after the T03 static check failed against the multi-line `user` export).
