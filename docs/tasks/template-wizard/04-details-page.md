# 04 Details page

**Status:** in progress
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
- [x] E2E: `e2e/template-wizard/test_template_wizard_task04_details.py` (US-template-wizard-1.1 to 1.5 and 2.6 back half)
- [ ] Manual: create "Garden Party" and see it listed

**Spec gaps found by the e2e suite:**
- US-template-wizard-2.6 nav-link half: no nav link out of the wizard exists, so it is a BLOCKED stub (`test_US_template_wizard_2_6_nav_link_warns`). A later task picks it up once a nav link exists.
- US-template-wizard-1 has no security scenario (for example a signed-in non-admin opening `/admin/templates/new/details`). That access check belongs to the admin-access feature and its tests; the BA should confirm and either add a scenario here or reference it.
