# 10 Submit for review button (save then submit)

**Status:** todo
**Side:** front-end
**Size:** S
**Dependencies:** 09, 03, Q-tb-mockups
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** pending Q-tb-mockups

## Checklist

- [ ] Button on the last Block step only
- [ ] If the form is dirty: save with the current revision, then submit with the revision that save returned
- [ ] Problem count with links to the steps that have errors, the success message, read-only afterwards

## Verification

- [ ] Vitest (mocked): only on the last step; save is called before submit with the returned revision; a save with errors then a blocked submit shows the summary; read-only after success; no Approve or Publish control
