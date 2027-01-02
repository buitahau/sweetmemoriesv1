# 05 Wrapper page

**Status:** in progress
**Side:** front-end
**Size:** S
**Dependencies:** 03
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** pending Q-tb-mockups

## Checklist

- [x] Classes input with a token-pattern hint
- [x] CSS and script textareas with byte counters

## Verification

- [x] Vitest: values round-trip (mocked), the counter warns at 20 KB, a server class error is shown on the field
- [x] e2e run locally against the built Worker and a local Postgres: `e2e/template-wizard/test_template_wizard_task05_wrapper.py` 7 passed; whole `e2e/template-wizard` 41 passed, 13 skipped (BLOCKED on later tasks)
- [ ] Manual on dev by a person with an admin account: reload keeps the values and the error cases behave (see [Verification on dev](#verification-on-dev-manual-real-admin-account); record who and the result there, then tick this line). The e2e cases 3.1 to 3.4, 2.3 and 2.5 are local-only (ADR 0009) and skip as BLOCKED on dev; they passed locally (see below)

## Verification on dev (manual, real admin account)

The seed helper is local-only (ADR 0009), so `e2e/template-wizard/test_template_wizard_task05_wrapper.py` skips as BLOCKED on dev. Verify by hand:

1. Sign in on the dev URL with a Google account whose `user.role` is `admin` (`docs/infra/admin-role.md`), open a draft Template and go to its Wrapper step (`/admin/templates/<id>/wrapper`).
2. 3.1: enter classes `page cream` and CSS `h2 { color: rebeccapurple }`, Save, reload. Both values are still there.
3. 3.2: paste CSS of 20 KB plus 1 byte, Save. The field shows "CSS must be 20 KB or less" and nothing is saved (exactly 20 KB saves).
4. 3.3: classes `x" onmouseover="alert(1)`, Save. The field shows "Classes may contain only letters, digits and - _ : / [ ] . # %" and nothing is saved.
5. 3.4: 301-character classes, Save. The field shows "Classes must be 300 characters or fewer".
6. 2.3 and 2.5: edit the CSS without saving, click Next (Block 1), check the change is saved, click Back and check classes and CSS are intact; reload to confirm.
7. Signed out, `/admin/templates/<id>/wrapper` redirects to `/sign-in` (already confirmed anonymously by the tester at desktop, tablet and mobile widths).

Owner: the maintainer with an admin account on dev (open item: assign a name here). Result: not yet done on dev (local e2e passed, see Verification). Record who ran these steps, the date and the outcome here.
