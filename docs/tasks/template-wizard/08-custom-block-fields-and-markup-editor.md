# 08 Custom Block fields and markup editor

**Status:** in progress
**Side:** front-end
**Size:** M
**Dependencies:** 06
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** pending Q-tb-mockups

## Checklist

- [x] Fields list for `custom` Blocks (name, label, type; add and remove)
- [x] Markup textarea with a hint listing the valid placeholders and where each may appear
- [x] Hidden for built-in Blocks

## Verification

- [x] Vitest: duplicate-name and `Title!` pattern errors; the hint updates (photo fields list `.url` and `.alt`); hidden for Gallery
- [x] E2E: `e2e/template-wizard/test_template_wizard_task08_custom_block_fields.py` (T08-1 to T08-7; the feature spec has no user story for custom Block fields, so cases come from this task). All 8 pass locally against the current suite (`pytest e2e/template-wizard -rs`: 51 passed, 12 BLOCKED by later tasks); screenshots checked. Needs the seed variables, see `docs/infra/local-development.md`.
