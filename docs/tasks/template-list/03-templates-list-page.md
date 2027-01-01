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
- [ ] Manual (still to do by a person): readable at 375 px, axe clean
