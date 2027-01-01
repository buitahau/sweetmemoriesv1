# 01 Template table and migration

**Status:** todo
**Side:** backend
**Size:** S
**Dependencies:** ADR 0011 accepted ([0011](../../adr/0011-template-data-model-and-lifecycle.md))
**Feature spec:** [template-list](../../features/template-list.md)
**Mockup:** none

## Checklist

- [ ] Drizzle `template` table with the ADR 0011 columns, including `revision integer not null default 0`, and the status enum
- [ ] `definition` default `{ version: 1, wrapper: { classes: '', css: '', compiledCss: '', script: '' }, blocks: [] }`
- [ ] Index on `updated_at`, plus the migration

## Verification

- [ ] The migration applies on PGlite
- [ ] Schema test: status `draft`, revision 0, default definition shape

## Unblocks

- [admin-access 05](../admin-access/05-e2e-admin-access.md): write the real e2e (2.3 and the 2.2 Template-name check) when this lands.
