# 05 Inline check errors in the wizard

**Status:** todo
**Side:** front-end
**Size:** S
**Dependencies:** 04, [template-wizard 03](../template-wizard/03-wizard-shell-and-routing.md), Q-tb-mockups
**Feature spec:** [template-code-checks](../../features/template-code-checks.md)
**Mockup:** pending Q-tb-mockups (`docs/ui/template-code-checks/`)

## Checklist

- [ ] Errors under the matching field
- [ ] Warning icon on the affected step
- [ ] Problem count next to Submit

## Verification

- [ ] Vitest: a mocked `check_result` renders on the right fields and steps; `aria-describedby` links; the summary uses `role="alert"`
