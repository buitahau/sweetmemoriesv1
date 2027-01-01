# 03 Wizard shell and routing

**Status:** in review
**Side:** front-end
**Size:** M
**Dependencies:** 02, Q-tb-mockups
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** pending Q-tb-mockups (`docs/ui/template-wizard/`, not created yet)

## Checklist

- [x] Routes `/admin/templates/new/details` and `/admin/templates/$templateId/{details,wrapper,blocks/$blockId}`
- [x] Not-found for a malformed or unknown `$templateId` or `$blockId`
- [x] Step indicator from the Block list ("Block N · name")
- [x] Back/Next/Save bar: Back disabled on Details, Next disabled with "This is the last step" on the last Block step and the "Add your first Block" step
- [x] Next and Back save per Q-tb-next-saves (Next on `/new/details` always creates)
- [x] Unsaved-changes guard (no e2e coverage until task 04 adds an editable field; scenario 2.6 is a BLOCKED stub)
- [x] Messages with a Reload action (both get Reload; reloading shows the read-only state from the server): "This template was changed elsewhere. Reload to get the latest version." for `conflict`, and "This template is in review and can no longer be edited" for `not_editable`
- [x] Read-only mode for `in_review` and `approved`: Save disabled, Back and Next navigate only
- [x] Keep the latest `revision` in client state after every write

## Verification

- [x] Vitest: step order from the Blocks; Back disabled on Details; Next disabled on the last step; the three buttons on every step; Submit only on the last Block step
- [x] Vitest: Next on `new` creates and navigates; each message shown for its result; read-only disables Save; the revision updates after a save
- [x] Route tests: an unknown UUID, `not-a-uuid` and an unknown block id each give not-found
- [ ] Manual: keyboard-only walk-through (not done yet; needs a browser session)
- [ ] Manual on dev by a person with an admin account (see [Verification on dev](#verification-on-dev-manual-real-admin-account); record who and the result there, then tick this line)

## Verification on dev (manual, real admin account)

The seed helper is local-only (ADR 0009), so the signed-in `e2e/template-wizard` scenarios skip as BLOCKED on dev. Anonymous requests to `/admin/templates/*` always redirect to `/sign-in` before the id is checked, so the 404 pages cannot be seen without a session. Verify by hand:

1. Sign in on the dev URL with a Google account whose `user.role` is `admin` (`docs/infra/admin-role.md`).
2. Open `/admin/templates`, create a Template with "New template", then walk Details, Wrapper and Blocks at 1440, 768 and 390 px. Check the step indicator, Back disabled on Details, Next disabled on the last step ("This is the last step"), and Save on every step.
3. Open `/admin/templates/not-a-uuid/wrapper` and `/admin/templates/00000000-0000-4000-8000-000000000000/details`: both show not-found.
4. Open a Template in two tabs, save in one, then save in the other: the "changed elsewhere" message with Reload appears.
5. Open a Template in review or approved: Save is disabled, Back and Next navigate.

Result: not yet done. Record who ran these steps, the date and the outcome here.
