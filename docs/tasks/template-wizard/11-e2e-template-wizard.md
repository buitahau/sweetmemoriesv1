# 11 E2E template-wizard

**Status:** todo
**Side:** front-end
**Size:** M
**Dependencies:** 04 to 10, [template-list 04](../template-list/04-local-only-template-seed-helper.md)
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** none

## Checklist

- [ ] `e2e/template-wizard/` covering US-template-wizard-1 to US-template-wizard-6
- [ ] Two browser pages for the 6.x scenarios
- [ ] 5.7 is a direct non-admin call
- [ ] Replace the BLOCKED stubs in `e2e/template-wizard/test_template_wizard_task02_save.py` with real UI tests, and add the UI half of 6.1, 6.3 and 6.4; 5.5 and the server halves already exist Task 11 also owns splitting the parametrized `test_US_template_wizard_blocked_stub` into one `test_<case_id>_<short_title>` per scenario with Given/When/Then docstrings.
- [ ] Run the admin-access 2.3 save test and the task 02 tests for real once 04 references `saveTemplateDraftFn`, and see 2.3 fail with the `requireAdmin` guard temporarily broken (tracked in admin-access 05)
- [ ] The scenarios marked "tied to Q-tb-*" follow the recorded answer

## Verification

- [ ] One test per scenario ID, all passing locally
