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
- [x] e2e run locally against the built Worker and a local Postgres (`scripts/local-db.sh up`, `pnpm build`, `pnpm start`), after the review fixes to the committed tests: whole `e2e/template-wizard` folder, `python3 -m pytest e2e/template-wizard -rs`: 43 passed, 0 failed, 12 skipped (BLOCKED on later tasks). That includes US-template-wizard-2.2 and US-template-wizard-4.4. The run used the system `python3` because `python3-venv` is not installed on this machine, so `.venv-e2e` could not be created. Local-only (ADR 0009): skips as BLOCKED on dev
