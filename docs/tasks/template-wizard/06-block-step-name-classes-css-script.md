# 06 Block step: name, classes, CSS and script

**Status:** in progress
**Side:** front-end
**Size:** S
**Dependencies:** 03
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** pending Q-tb-mockups

## Checklist

- [x] Block step addressed by `$blockId`, showing the type
- [x] Editable name, classes, CSS and script
- [x] Only the current Block is rendered

## Verification

- [x] Vitest: editing Block 2 leaves Block 1 unchanged, one Block editor in the DOM, the name shows in the indicator
- [x] e2e run locally against the built Worker and a local Postgres: `e2e/template-wizard/test_template_wizard_task06_block_step.py` (US-template-wizard-4.4) passed. Full `e2e/template-wizard` run before the 2.2 fix: 42 passed, 1 failed (2.2), 12 skipped (BLOCKED on later tasks); after the fix only `-k "2_2 or 4_4"` was re-run: 2 passed. The whole folder was not re-run afterwards. Local run used the system `python3`. Local-only (ADR 0009): skips as BLOCKED on dev
