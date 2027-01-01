# 03 Templates list page

**Status:** done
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
- [ ] Manual: readable at 375 px, axe clean
