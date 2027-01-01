# 05 E2E admin-access

**Status:** in progress
**Side:** front-end
**Size:** S
**Dependencies:** 03, 04, [template-list 01](../template-list/01-template-table-and-migration.md), [template-list 02](../template-list/02-list-templates-server-function.md), [template-list 04](../template-list/04-local-only-template-seed-helper.md), [template-wizard 02](../template-wizard/02-save-draft-server-function-with-revision-concurrency.md)
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [ ] `e2e/admin-access/`: one test per scenario of US-admin-access-1 and US-admin-access-2. Scenario 2.3 calls only list and save (submit is in template-wizard 11)
- [ ] Scenario 2.2: seed a Template and assert its name is absent from the 404 page; retarget 2.2 and 2.5 at `/admin/templates` (it is a 404 for every role until the template-list route lands, so task 02 asserts on `/admin` too)

## Verification

- [ ] Tests named `test_US_admin_access_<story>_<n>` pass locally against `pnpm start`

## Notes

- Blocked on the dependency tasks above: scenario 2.3 and the Template-name check in 2.2 cannot be written until they are done.
- Live run against `pnpm start` with a local DB: 14 passed, 2 skipped (BLOCKED).
- Do not mark done until the 2.3 test is real and the seeded Template-name check is folded into 2.2. A tripwire test (`test_admin_access_blockers_tripwire`) fails once template-list 01/02/04 and template-wizard 02 are all `done`.
