# Open questions: template-wizard

Feature spec: ../features/template-wizard.md

Topic: template-wizard

### Q-tb-limits: Are the proposed limits acceptable?

Options:
- Name 80, description 500, classes 300 chars; 20 KB CSS, 20 KB script, 50 KB markup per field; 20 Blocks
- Smaller (10 KB each, 10 Blocks)
- Larger (50 KB each, 50 Blocks)

Recommended answer: The proposed limits: generous for memory pages, and they keep pages light and reviewable.

Answer: The proposed limits: generous for memory pages, and they keep pages light and reviewable. (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-next-saves: Should Next and Back also save the current step? (On a new Template Next always creates it, and add, remove and reorder always save immediately.) US-template-wizard-2.5 depends on this answer.

Options:
- Yes, Next and Back save, and Save stays as an explicit button
- No, only Save persists, with an unsaved-changes warning

Recommended answer: Yes: no lost work when moving between many Block steps.

Answer: Yes: no lost work when moving between many Block steps. (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-submit: Should 'Submit for review' be in scope now, with approve and reject as a later feature (template-review-queue)?

Options:
- Yes: Submit sets In review, and the review queue is a follow-up feature
- No: Save only for now
- Include the full review queue now

Recommended answer: Submit now, queue later: completes the authoring flow without growing scope, and nothing goes live without review.

Answer: Submit now, queue later: completes the authoring flow without growing scope, and nothing goes live without review. (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-approved-edit: Can an approved Template be edited?

Options:
- No, read-only (new versions come later)
- Yes, edits send it back to review
- Yes, edits apply immediately

Recommended answer: Read-only for now: applying edits immediately would bypass the review queue (rule 4).

Answer: Read-only for now: applying edits immediately would bypass the review queue (rule 4). (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-mockups: No mockups exist under docs/ui/ for the wizard, picker, error states or preview layout. Those front-end tasks are blocked on this answer. How should we proceed?

Options:
- Create mockups in docs/ui/template-wizard/, docs/ui/default-blocks/, docs/ui/template-code-checks/ and docs/ui/template-preview/ before those tasks
- Accept shadcn defaults in the existing dashboard style (tasks proceed, Mockup: none)

Recommended answer: Create mockups first for the wizard and preview layout (a two-pane editor plus preview is a layout decision). The list, picker and error states can use shadcn defaults.

Answer: Create mockups first for the wizard and preview layout (a two-pane editor plus preview is a layout decision). The list, picker and error states can use shadcn defaults. (accepted as recommended, 2026-12-31)

Note: the Add Block picker (default-blocks task 05) and `LeaveDialog` use the native `<dialog>` (shared `useModalDialog` in `src/components/modal-dialog.ts`) because the repo has no shadcn/Radix yet. When shadcn is added, migrate both dialogs together.

Status: answered.

### Q-tb-custom-block-stories: The spec lists custom Block fields and the markup editor in scope (line 18) but US-template-wizard-1 to 6 have no story for them. Which stories should cover them?

Options:
- Add stories (happy, failure, edge, security) for fields list and markup editor to the feature spec
- Keep the task 08 checklist as the only source

Recommended answer: Add stories, so e2e cases can be mapped to story IDs. Until then the task 08 e2e cases use the ID `T08-<n>`.

Answer: (open)

Status: open.
