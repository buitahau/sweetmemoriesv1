# 01 Add role to User

**Status:** todo
**Side:** backend
**Size:** S
**Dependencies:** ADR 0010 accepted ([0010](../../adr/0010-admin-role-and-template-surface.md))
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [ ] Add `role` (`'user' | 'admin'`, not null, default `'user'`) to the `user` schema
- [ ] Generate and commit the migration
- [ ] Make sure Better Auth never writes `role` from input

## Verification

- [ ] Schema test: the default is `'user'`
- [ ] The migration applies on PGlite
- [ ] A fresh sign-in creates `role = 'user'`
