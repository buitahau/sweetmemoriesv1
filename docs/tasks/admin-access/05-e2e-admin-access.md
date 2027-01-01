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
- [ ] Scenario 2.3, save half: waits on template-wizard 02

## Verification

- [ ] Tests named `test_US_admin_access_<story>_<n>` pass locally against `pnpm start`

## Notes

- Only the save half of 2.3 is blocked (template-wizard 02). The 2.2 Template-name check and the list half of 2.3 are written; the list half needs `pnpm build && pnpm start`, a migrated local database and the seed variables.
- Live run against `pnpm start` with a local DB: 14 passed, 2 skipped (BLOCKED).
- Do not mark done until the save half of 2.3 is real and the new 2.2/2.3 tests have been seen to pass (and 2.3 to fail with the guard broken). A tripwire test (`test_admin_access_blockers_tripwire`) fails once template-wizard 02 is `done`.
