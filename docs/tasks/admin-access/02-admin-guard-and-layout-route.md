# 02 Admin guard and /admin layout route

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** 01
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [x] `requireAdmin` helper: session plus a fresh role lookup on every request
- [x] `/admin` layout `beforeLoad`: anonymous -> `/sign-in`, non-admin -> not-found
- [x] Minimal `/admin` index (heading "Admin")
- [x] `no-store` and robots `noindex` on all `/admin/*`

## Verification

- [x] Unit tests: anonymous redirect, user 404, admin pass, role revoked mid-session gives 404
- [x] Server test with a real signed cookie (dashboard-home pattern) asserts the status and headers of `/admin`
