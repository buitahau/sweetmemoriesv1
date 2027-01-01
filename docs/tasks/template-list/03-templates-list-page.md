# 03 Templates list page

**Status:** in progress
**Side:** front-end
**Size:** M
**Dependencies:** 02
**Feature spec:** [template-list](../../features/template-list.md)
**Mockup:** none (shadcn defaults, Q-tb-mockups)

## Checklist

- [x] `/admin/templates` table: name, status badge, Block count, updated date
- [x] "New template" button and the empty state
- [x] Edit for draft and rejected, View for the others

## Verification

- [x] Vitest: rows, badges, empty state, the malicious name rendered as text, Edit vs View by status
- [x] Vitest a11y: one h1, caption, row-header th, unique link names, badge contrast
- [ ] Manual on dev by a person with an admin account: list, 375 px, axe clean (see [Verification on dev](#verification-on-dev-manual-real-admin-account); record who and the result there, then tick this line)

## Verification on dev (manual, real admin account)

The seed helper is local-only (ADR 0009), so the `e2e/template-list` scenarios skip as BLOCKED on dev. Verify the list on dev by hand:

1. Sign in on the dev URL with a Google account whose `user.role` is `admin` (`docs/infra/admin-role.md`).
2. Open `/admin/templates`. Check: one row per Template, newest first; name, status badge, Block count, updated date; "New template" button; Edit for draft and rejected, View for the others; a Template name with markup shows as text.
3. With no Templates, check the empty state.
4. Resize to 375 px and run axe (browser extension): readable, no violations. This step is the single source for the 375 px / axe check.
5. Signed out or as a non-admin, `/admin/templates` redirects to `/sign-in` or gives 404.

Result: not yet done. Record who ran these steps, the date and the outcome here.
