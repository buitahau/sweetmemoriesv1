# 02 List Templates server function

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** 01, [admin-access 02](../admin-access/02-admin-guard-and-layout-route.md)
**Feature spec:** [template-list](../../features/template-list.md)
**Mockup:** none

## Checklist

- [x] Admin-only function returning `id`, `name`, `status`, `blockCount` and `updatedAt`, sorted by `updatedAt` descending

## Verification

- [x] Unit tests: sort order, exact key set (no `created_by`, no email), forbidden for a non-admin, empty list

## Unblocks

- [admin-access 05](../admin-access/05-e2e-admin-access.md): write the real e2e (2.3 and the 2.2 Template-name check) when this lands.

## Summary

**Built:** admin-only `listTemplates` server function returning `id`, `name`, `status`, `blockCount` and `updatedAt`, sorted by `updatedAt` descending. Forbidden for a non-admin; no `created_by` or email in the output. Covered by unit tests (sort order, exact key set, forbidden, empty list).

**PRs:** [#221](https://github.com/buitahau/sweetmemoriesv1/pull/221) (feature, merge 93105bc), [#222](https://github.com/buitahau/sweetmemoriesv1/pull/222) (follow-ups, merge 8019b5e).

**Test on dev (deploy-dev run 53139919170 on 8019b5e): PASS for this task's scope.** `pnpm test` 46 files / 533 tests passed, typecheck and lint clean. `/api/health` 200; `/admin` and `/admin/templates` 307 to `/sign-in` with no Set-Cookie; `get-session` 200 with no Set-Cookie. The function has no HTTP route yet, so it cannot be called on dev. e2e/template-list: 1 passed, 9 skipped (BLOCKED until tasks 03-05); e2e/admin-access: 9 passed, 7 skipped (2.3 needs the list function route and page). Anonymous walkthrough at 1280, 768 and 375 px: redirect to the sign-in page, no console errors or failed requests.

**Evidence (tester machine, not committed):** `/tmp/tester/evidence/walk-{desktop,tablet,mobile}-1-admin-templates-anon.png`, `/tmp/tester/evidence/walk-{desktop,tablet,mobile}-2-sign-in.png`, `/tmp/tester/scripts/walkthrough.py`, `/tmp/tester-build.log`.

**Fix cycles:** 1 (PR #222 follow-ups after review).
