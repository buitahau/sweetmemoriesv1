# 05 E2E template-list

**Status:** in progress (2.1 to 2.5 not yet run)
**Side:** front-end
**Size:** S
**Dependencies:** 03, 04, [template-wizard 04](../template-wizard/04-details-page.md)
**Feature spec:** [template-list](../../features/template-list.md)
**Mockup:** none

## Checklist

- [x] `e2e/template-list/`, using the seed helper for every status, with one test per scenario of US-template-list-1 and US-template-list-2

## Verification

- [x] 1.1 to 1.4 pass locally, named after their scenario IDs
- [ ] 2.1 to 2.5 run to the end (the wizard Details page exists). The seed helper is `helpers.seed_template` in `e2e/helpers.py` (task 04's TS helper is not needed by these Python tests)
- [ ] Run `.venv-e2e/bin/pytest e2e/template-list -rs` against `pnpm start` with a migrated, seeded local database and record the result (1.2 may skip as BLOCKED)

## Notes

- This ticket also changed production behaviour: the wizard's default read-only notice now depends on status (`readOnlyNotice` in `src/lib/wizard-save.ts`), to match US-template-list-2.3 and 2.4. Covered by unit tests in `src/lib/wizard-save.test.ts` and `src/components/template-wizard.test.tsx`.
