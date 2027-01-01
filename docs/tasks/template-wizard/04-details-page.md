# 04 Details page

**Status:** todo
**Side:** front-end
**Size:** S
**Dependencies:** 03
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** pending Q-tb-mockups

## Checklist

- [x] Name (required, at most 80) and description (at most 500) with counters
- [x] The first save replaces `new` with the id in the URL

## Verification

- [x] Vitest: required and length errors at the boundaries, the URL change after save (mocked)
- [x] E2E: `e2e/template-wizard/test_template_wizard_task04_details.py` (US-template-wizard-1.1 to 1.5 and 2.6)
- [ ] Manual: create "Garden Party" and see it listed
