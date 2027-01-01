# 05 E2E admin-access

**Status:** in progress
**Side:** front-end
**Size:** S
**Dependencies:** 03, 04, [template-wizard 02](../template-wizard/02-save-draft-server-function-with-revision-concurrency.md)
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [ ] `e2e/admin-access/`: one test per scenario of US-admin-access-1 and US-admin-access-2. Scenario 2.3 calls only list and save (submit is in template-wizard 11)
- [ ] Scenario 2.2: seeds a Template and asserts its name is absent from the 404 page; 2.2 and 2.5 target `/admin/templates` and `/admin` (written, not yet run)
- [ ] Scenario 2.3, list half: non-admin GET to the list server function gets 403 and no Template data (written, not yet run: needs the built Worker and seed variables)
- [ ] Scenario 2.3, save half: written (create and update as a non-admin, 403, database unchanged; verified passing once with the save function temporarily referenced from a route). It skips as BLOCKED until a route references `saveTemplateDraftFn` (template-wizard 04), because the build leaves an unreferenced server function out

## Verification

- [ ] Tests named `test_US_admin_access_<story>_<n>` pass locally against `pnpm start`

## Notes

- Only the save half of 2.3 is blocked (template-wizard 02). The 2.2 Template-name check and the list half of 2.3 are written; the list half needs `pnpm build && pnpm start`, a migrated local database and the seed variables.
- Live run against `pnpm start` with a local DB: 14 passed, 2 skipped (BLOCKED).
- Do not mark done until the save half of 2.3 runs for real (after template-wizard 04 references the save function) and 2.3 has been seen to fail with the guard broken. The tripwire test was removed: the skip in the save test ends by itself.
- Live run against `pnpm start` with a local DB: 27 passed, 1 skipped (BLOCKED, save half).
