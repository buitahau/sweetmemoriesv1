# 04 Templates link on dashboard

**Status:** todo
**Side:** front-end
**Size:** S
**Dependencies:** 02, [template-list 03](../template-list/03-templates-list-page.md)
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [ ] The dashboard loader returns `isAdmin` (boolean only)
- [ ] Render the "Templates" link when `isAdmin`

## Verification

- [ ] Vitest: link present for `true`, absent from the markup for `false`
- [ ] Loader test asserts the exact returned keys
