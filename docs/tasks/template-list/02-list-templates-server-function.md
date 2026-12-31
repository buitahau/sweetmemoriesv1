# 02 List Templates server function

**Status:** todo
**Side:** backend
**Size:** S
**Dependencies:** 01, [admin-access 02](../admin-access/02-admin-guard-and-layout-route.md)
**Feature spec:** [template-list](../../features/template-list.md)
**Mockup:** none

## Checklist

- [ ] Admin-only function returning `id`, `name`, `status`, `blockCount` and `updatedAt`, sorted by `updatedAt` descending

## Verification

- [ ] Unit tests: sort order, exact key set (no `created_by`, no email), forbidden for a non-admin, empty list
