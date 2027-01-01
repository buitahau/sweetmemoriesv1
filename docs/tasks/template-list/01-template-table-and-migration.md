# 01 Template table and migration

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** ADR 0011 accepted ([0011](../../adr/0011-template-data-model-and-lifecycle.md))
**Feature spec:** [template-list](../../features/template-list.md)
**Mockup:** none

## Checklist

- [x] Drizzle `template` table with the ADR 0011 columns, including `revision integer not null default 0`, and the status enum
- [x] `definition` default `{ version: 1, wrapper: { classes: '', css: '', compiledCss: '', script: '' }, blocks: [] }`
- [x] Index on `updated_at`, plus the migration

## Verification

- [x] The migration applies on PGlite
- [x] Schema test: status `draft`, revision 0, default definition shape

## Unblocks

- [admin-access 05](../admin-access/05-e2e-admin-access.md): write the real e2e (2.3 and the 2.2 Template-name check) when this lands.

## Summary

**Built:** Drizzle `template` table with the ADR 0011 columns (`revision integer not null default 0`, status enum defaulting to `draft`, `definition` default `{ version: 1, wrapper: { classes: '', css: '', compiledCss: '', script: '' }, blocks: [] }`), an index on `updated_at`, and the migration. Covered by PGlite unit tests (migration applies; schema defaults).

**PRs:** [#219](https://github.com/buitahau/sweetmemoriesv1/pull/219) (merge 7593693).

**Test on dev (deploy-dev run 53137967579 on 7593693): PASS for this task's backend scope.** `pnpm test` 45 files / 526 tests passed, typecheck and lint clean. `/api/health` 200; protected routes 307 to `/sign-in` with no cookies; `get-session` null. The task has no HTTP surface, so schema checks are the PGlite unit tests. The template-list e2e scenarios (9) are BLOCKED until front-end tasks 03-05 land. Regression: admin-access and dashboard-home suites 18 passed, 18 skipped (skips BLOCKED: no seed env vars, non-local `E2E_BASE_URL`, template server functions not built). No console errors or failed requests.

**Evidence (tester machine, not committed):** `/tmp/tester/logs/template-list-dev.log`, `/tmp/tester/logs/admin-dashboard-dev.log`, `/tmp/tester/shots/anon-admin-templates-1280.png`, `/tmp/tester/headed_plugin.py`, `/tmp/tester/anon_admin_templates.py`.

**Fix cycles:** 0
