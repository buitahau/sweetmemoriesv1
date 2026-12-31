# Open questions: template-code-checks

Feature spec: ../features/template-code-checks.md

Topic: template-code-checks

### Q-tb-save-with-errors: When code checks fail, should Save still store the draft? US-template-wizard-5.4 and US-template-code-checks-4.1 depend on this answer.

Options:
- Yes, save with errors shown, and Submit stays blocked
- No, reject the save until errors are fixed

Recommended answer: Save with errors: Admins do not lose work mid-edit, and the security gate is at Submit (re-checked on the server).

Answer: Save with errors: Admins do not lose work mid-edit, and the security gate is at Submit (re-checked on the server). (accepted as recommended, 2026-12-31)

Status: answered.
