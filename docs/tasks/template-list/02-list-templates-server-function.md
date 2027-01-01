# 02 List Templates server function

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** 01, [admin-access 02](../admin-access/02-admin-guard-and-layout-route.md)
**Feature spec:** [template-list](../../features/template-list.md)
**Mockup:** none

## Checklist

- [x] Admin-only function returning `id`, `name`, `status`, `blockCount` and `updatedAt`, sorted by `updatedAt` descending
- [x] Reachable over HTTP as `GET /api/admin/templates` (401 signed out, 403 non-admin, no-store), so it ships in the build and can be checked on dev

## Verification

- [x] Unit tests: sort order, exact key set (no `created_by`, no email), forbidden for a non-admin, empty list

## Unblocks

- [admin-access 05](../admin-access/05-e2e-admin-access.md): write the real e2e (2.3 and the 2.2 Template-name check) when this lands.
