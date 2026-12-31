# 05 E2E admin-access

**Status:** todo
**Side:** front-end
**Size:** S
**Dependencies:** 03, 04, [template-list 02](../template-list/02-list-templates-server-function.md), [template-wizard 02](../template-wizard/02-save-draft-server-function-with-revision-concurrency.md)
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [ ] `e2e/admin-access/`: one test per scenario of US-admin-access-1 and US-admin-access-2. Scenario 2.3 calls only list and save (submit is in template-wizard 11)

## Verification

- [ ] Tests named `test_US_admin_access_<story>_<n>` pass locally against `pnpm start`
