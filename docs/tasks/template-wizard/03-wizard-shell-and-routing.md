# 03 Wizard shell and routing

**Status:** todo
**Side:** front-end
**Size:** M
**Dependencies:** 02, Q-tb-mockups
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** pending Q-tb-mockups (`docs/ui/template-wizard/`, not created yet)

## Checklist

- [ ] Routes `/admin/templates/new/details` and `/admin/templates/$templateId/{details,wrapper,blocks/$blockId}`
- [ ] Not-found for a malformed or unknown `$templateId` or `$blockId`
- [ ] Step indicator from the Block list ("Block N · name")
- [ ] Back/Next/Save bar: Back disabled on Details, Next disabled with "This is the last step" on the last Block step and the "Add your first Block" step
- [ ] Next and Back save per Q-tb-next-saves (Next on `/new/details` always creates)
- [ ] Unsaved-changes guard
- [x] Messages with a Reload action (both get Reload; reloading shows the read-only state from the server): "This template was changed elsewhere. Reload to get the latest version." for `conflict`, and "This template is in review and can no longer be edited" for `not_editable`
- [ ] Read-only mode for `in_review` and `approved`: Save disabled, Back and Next navigate only
- [ ] Keep the latest `revision` in client state after every write

## Verification

- [x] Vitest: step order from the Blocks; Back disabled on Details; Next disabled on the last step; the three buttons on every step; Submit only on the last Block step
- [x] Vitest: Next on `new` creates and navigates; each message shown for its result; read-only disables Save; the revision updates after a save
- [x] Route tests: an unknown UUID, `not-a-uuid` and an unknown block id each give not-found
- [ ] Manual: keyboard-only walk-through (not done yet; needs a browser session)
