# 01 Add role to User

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** ADR 0010 accepted ([0010](../../adr/0010-admin-role-and-template-surface.md))
**Feature spec:** [admin-access](../../features/admin-access.md)
**Mockup:** none

## Checklist

- [x] Add `role` (`'user' | 'admin'`, not null, default `'user'`, `user_role_check` CHECK constraint) to the `user` schema
- [x] Generate and commit the migration
- [x] Make sure Better Auth never writes `role` from input

## Verification

- [x] Schema test: the default is `'user'`
- [x] The migration applies on PGlite
- [x] A fresh sign-in creates `role = 'user'`
