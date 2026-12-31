# 02 Admin guard and /admin layout route

**Status:** todo
**Side:** backend
**Size:** S
**Dependencies:** 01
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [ ] `requireAdmin` helper: session plus a fresh role lookup on every request
- [ ] `/admin` layout `beforeLoad`: anonymous -> `/sign-in`, non-admin -> not-found
- [ ] Minimal `/admin` index (heading "Admin")
- [ ] `no-store` and robots `noindex` on all `/admin/*`

## Verification

- [ ] Unit tests: anonymous redirect, user 404, admin pass, role revoked mid-session gives 404
- [ ] Server test with a real signed cookie (dashboard-home pattern) asserts the status and headers of `/admin`
