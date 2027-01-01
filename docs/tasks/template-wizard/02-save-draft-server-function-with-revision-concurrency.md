# 02 Save draft server function with revision concurrency

**Status:** done
**Side:** backend
**Size:** M
**Dependencies:** 01, [template-list 01](../template-list/01-template-table-and-migration.md), [admin-access 02](../admin-access/02-admin-guard-and-layout-route.md)
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** none

## Checklist

- [x] Admin-only create-or-update. Create returns `id` and `revision`
- [x] Update takes `expectedRevision` and runs one conditional `UPDATE … SET revision = revision + 1, updated_at = now() WHERE id AND revision AND status IN (draft, rejected) RETURNING revision`
- [x] Every success returns the new `revision`
- [x] On zero rows, a follow-up read returns `not_found`, `not_editable` (with the status) or `conflict`
- [x] Ignore client `compiledCss`
- [x] The loader for the wizard returns `revision`

## Verification

- [x] Unit tests: create returns revision 0
- [x] Unit tests: update returns revision + 1; two sequential saves with the returned tokens both succeed
- [x] Unit tests: a stale revision gives `conflict` with the row unchanged; `in_review` or `approved` gives `not_editable`; an unknown id gives `not_found`
- [x] Unit tests: forbidden for a non-admin; validation errors write nothing

## Unblocks

- [admin-access 05](../admin-access/05-e2e-admin-access.md): write the real e2e (2.3 and the 2.2 Template-name check) when this lands.
