# 05 E2E template-list

**Status:** in progress
**Side:** front-end
**Size:** S
**Dependencies:** 03, 04, [template-wizard 04](../template-wizard/04-details-page.md)
**Feature spec:** [template-list](../../features/template-list.md)
**Mockup:** none

## Checklist

- [x] `e2e/template-list/`, using the seed helper for every status, with one test per scenario of US-template-list-1 and US-template-list-2

## Verification

- [x] 1.1 to 1.4 pass locally, named after their scenario IDs
- [ ] 2.1 to 2.5 run to the end once the wizard Details page (template-wizard 04) exists (BLOCKED skips until then). The seed helper is `helpers.seed_template` in `e2e/helpers.py` (task 04's TS helper is not needed by these Python tests)
