# 03 Templates list page

**Status:** todo
**Side:** front-end
**Size:** M
**Dependencies:** 02
**Feature spec:** [template-list](../../features/template-list.md)
**Mockup:** none (shadcn defaults, Q-tb-mockups)

## Checklist

- [ ] `/admin/templates` table: name, status badge, Block count, updated date
- [ ] "New template" button and the empty state
- [ ] Edit for draft and rejected, View for the others

## Verification

- [ ] Vitest: rows, badges, empty state, the malicious name rendered as text, Edit vs View by status
- [ ] Manual: readable at 375 px, axe clean
