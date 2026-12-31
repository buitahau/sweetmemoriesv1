# Feature: template-wizard

**Status:** todo
**Side:** both
- backend: definition validator, save-draft function with `revision` concurrency, submit-for-review function, status transitions.
- front-end: wizard routes, step indicator, Back/Next/Save bar, Details, Wrapper and Block editors, add/remove/reorder, custom fields and markup editor, Submit for review.

**Mockup:** pending Q-tb-mockups, expected at `../ui/template-wizard/` (not created yet). If shadcn defaults are accepted, the value becomes "none".

Tasks: [../tasks/template-wizard/](../tasks/template-wizard/) (01 to 11). Depends on [admin-access](admin-access.md), [template-list](template-list.md), [default-blocks](default-blocks.md) (picker), [template-code-checks](template-code-checks.md) (submit). ADRs: [0011](../adr/0011-template-data-model-and-lifecycle.md), [0012](../adr/0012-block-fields-markup-and-rendering.md). Open questions: [../decisions/template-wizard-feature.md](../decisions/template-wizard-feature.md) (Q-tb-next-saves, Q-tb-submit, Q-tb-approved-edit, Q-tb-limits, Q-tb-mockups), [../decisions/template-wizard-adr.md](../decisions/template-wizard-adr.md) (Q-tb-storage, Q-tb-syntax).

## Goal

Create and edit a Template step by step: Details, Wrapper, then one step per Block, with Back, Next and Save on every step and Submit for review on the last Block step.

## Scope

**In scope:** Details; Wrapper (classes, CSS, script); Block steps (name, classes, CSS, script; fields and markup for custom Blocks); add, remove and reorder; unsaved-changes guard; conflict handling; read-only mode; 404 for unknown ids; Submit for review.
**Out of scope:** approve and reject, versioning, editing approved Templates, a rich code editor, timed autosave, the User-facing Template chooser.

## User stories

**US-template-wizard-1: Create a draft Template**
- **Story:** As an Admin, I want to name a new Template and save it as a draft, so that I can come back to it later.
- **Scenarios:**
  1. Given Ada is on `/admin/templates/new/details`, When she types "Garden Party" and clicks "Save", Then she sees "Saved", the URL becomes `/admin/templates/<id>/details`, and "Garden Party" is listed as Draft.
  2. Given an empty name, When she clicks "Save" or "Next", Then she sees "Name is required", and nothing is saved.
  3. Given an 81-character name, When she clicks "Save", Then she sees "Name must be 80 characters or fewer". An 80-character name saves.
  4. Given a 501-character description, When she clicks "Save", Then she sees "Description must be 500 characters or fewer".
  5. Given a new Template named "Garden Party", When she clicks "Next" without saving, Then the Template is created and she lands on `/admin/templates/<id>/wrapper`.

**US-template-wizard-2: Navigate the steps**
- **Story:** As an Admin, I want Back, Next and Save on every step, so that I can move through the Template without losing work.
- **Scenarios:**
  1. Given a saved draft with Blocks "Hero" and "Gallery", When Ada is on Details, Then the step indicator reads "Details, Wrapper, Block 1 · Hero, Block 2 · Gallery", Back is disabled, and Next and Save are visible.
  2. Given Ada is on Wrapper, When she clicks "Next", Then the URL is `/admin/templates/<id>/blocks/<heroBlockId>`, and only the Hero editor is on the page.
  3. Given Ada is on Block 1, When she clicks "Back", Then she is on Wrapper with her earlier input intact.
  4. Given Ada is on the last Block step of a draft, Then "Submit for review" is visible, and Next is visible but disabled with the description "This is the last step". Submit for review is absent on every other step.
  5. Given Ada edited the Wrapper CSS without saving, When she clicks "Next", Then the change is saved, and reloading the Wrapper step shows it. *(Tied to Q-tb-next-saves = yes. If the answer is no: Next keeps the edit in the form state without saving, reloading shows the old value, and leaving the Template triggers the unsaved-changes warning. The e2e test must follow the answer.)*
  6. Given unsaved changes, When Ada clicks the browser Back button or a nav link, Then she is warned before leaving.
  7. Given keyboard-only use, When Ada tabs through a step, Then Back, Next and Save are reachable and have accessible names.
  8. Given Ada opens `/admin/templates/<random-unknown-uuid>/details`, Then she sees the not-found page (404).
  9. Given Ada opens `/admin/templates/not-a-uuid/wrapper`, Then she sees the not-found page (404).
  10. Given "Garden Party" has 2 Blocks, When Ada opens `/admin/templates/<id>/blocks/<unknown-uuid>`, Then she sees the not-found page (404).
  11. Given Ada is on the Hero step and moves Hero below Gallery, When she reloads the page, Then the same URL still shows the Hero editor, now labelled "Block 2 · Hero".

**US-template-wizard-3: Style the wrapper**
- **Story:** As an Admin, I want to give the wrapper classes, CSS and a script, so that the whole page shares a look.
- **Scenarios:**
  1. Given the Wrapper step, When Ada enters classes `page cream` and CSS `h2 { color: rebeccapurple }` and saves, Then reopening the step shows the same values.
  2. Given wrapper CSS of 20 KB plus 1 byte, When she saves, Then the field shows "CSS must be 20 KB or less", and nothing is saved.
  3. Given classes `x" onmouseover="alert(1)`, When she saves, Then the field shows "Classes may contain only letters, digits and - _ : / [ ] . # %", and nothing is saved.
  4. Given 301-character classes, When she saves, Then she sees "Classes must be 300 characters or fewer".

**US-template-wizard-4: Add, edit, reorder and remove Blocks**
- **Story:** As an Admin, I want each Block as its own step that I can add, reorder and remove, so that the Template has the sections I need.
- **Scenarios:**
  1. Given a draft with no Blocks, When Ada clicks "Add Block" and picks "Gallery", Then the draft is saved with the new Block, and the step "Block 1 · Gallery" opens.
  2. Given Blocks [Hero, Text, Gallery], When Ada clicks "Move up" on Gallery, Then the order is saved, and after a reload it is [Hero, Gallery, Text].
  3. Given Blocks [Hero, Text], When Ada removes Text and confirms, Then the removal is saved, only Hero remains, and the step indicator updates. If she cancels, nothing changes.
  4. Given Block 1, When Ada sets name "Intro", classes `rounded`, CSS `p { margin: 0 }` and script `root.dataset.ready = "1"` and saves, Then they persist for Block 1, and Block 2 is unchanged.
  5. Given 20 Blocks, Then "Add Block" is disabled with "A template can have up to 20 blocks".
  6. Given no Blocks, When Ada clicks Next on Wrapper, Then she sees an "Add your first Block" step: Next is disabled, and Submit for review is not offered.

**US-template-wizard-5: Submit for review**
- **Story:** As an Admin, I want to submit a finished Template for review, so that it can go live only after approval.
- **Scenarios:**
  1. Given draft "Garden Party" with 3 Blocks and no check errors, When Ada clicks "Submit for review" on Block 3, Then she sees "Submitted for review", the wizard becomes read-only, and the list shows "In review".
  2. Given a draft with a stored script check error on Block 2 (seeded if Q-tb-save-with-errors = no), When she clicks "Submit for review", Then she sees "Fix 1 problem before submitting" with a link to Block 2, and the status stays Draft.
  3. Given an unsaved CSS change `h1 { color: green }` on the last step, When Ada clicks "Submit for review", Then it is saved and then submitted, and reopening the Template (read-only) shows `h1 { color: green }`.
  4. Given an unsaved script change `fetch('/x')` on the last step, When she clicks "Submit for review", Then the change is saved, submission is blocked with "Fix 1 problem before submitting", and the status stays Draft. *(Tied to Q-tb-save-with-errors = yes. If the answer is no: the save is rejected with "fetch is not allowed" under the Script field, nothing is submitted, and the stored script is unchanged.)*
  5. Given "Garden Party" is in review, When the save function is called for it, Then the call is rejected and the stored definition is unchanged.
  6. Given Ada has submitted "Garden Party", Then neither the list nor the wizard has an "Approve" or "Publish" control.
  7. Given signed-in Sam (role user), When he calls the submit function for draft "Garden Party" directly, Then it fails with a forbidden error and the status stays Draft.

**US-template-wizard-6: Concurrent edits do not overwrite each other**
- **Story:** As an Admin, I want to be told when a Template changed elsewhere, so that I do not silently erase someone else's work.
- **Scenarios:**
  1. Given "Garden Party" (2 Blocks) is open in tabs A and B, When Ada adds a Gallery Block in tab B, then changes the name in tab A and saves, Then tab A shows "This template was changed elsewhere. Reload to get the latest version.", and the stored Template has 3 Blocks and the old name.
  2. Given the conflict message in tab A, When Ada reloads, Then tab A shows 3 Blocks and Save works again.
  3. Given tab B submitted "Garden Party" for review, When Ada clicks Save in tab A, Then she sees "This template is in review and can no longer be edited".
  4. Given Ada saves twice in quick succession in one tab, Then both saves succeed, and no conflict is shown.

## Acceptance criteria

- The Details, Wrapper and Blocks pages exist. One Block is open at a time, and each Block is a step addressed by its id.
- Back, Next and Save are on every step. Back is disabled on Details. Next is disabled on the last step and on the "Add your first Block" step.
- Submit for review appears only on the last Block step of a draft or rejected Template.
- Unknown or malformed ids give a 404.
- Saves are validated on the server. Add, remove and reorder save immediately.
- Writes use `expectedRevision`. A stale write is rejected with nothing written, and each success returns the new revision.
- Submit saves first, then sets `in_review` only when all checks pass. Only Admins can submit.
- Nothing in this feature sets `approved`.

## References

Puck (https://github.com/puckeditor/puck), Shopify section schema (https://shopify.dev/docs/storefronts/themes/architecture/sections/section-schema).
