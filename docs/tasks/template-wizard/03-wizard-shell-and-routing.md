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
