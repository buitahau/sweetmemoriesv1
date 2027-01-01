# 04 Local-only Template seed helper

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** 01, [template-wizard 01](../template-wizard/01-template-definition-validator.md), [admin-access 03](../admin-access/03-grant-procedure-and-e2e-admin-seeding.md)
**Feature spec:** [template-list](../../features/template-list.md)
**Mockup:** none

## Checklist

- [x] Extend the ADR 0009 e2e seed helper with `seedTemplate({ name, status, blockCount, blockTypes?, scriptErrorOnBlock?, createdBy, updatedAt })`
- [x] Writes valid definitions (simple Text Blocks by default) and the matching `check_result`
- [x] Can create any status, including `in_review`, `approved` and `rejected`
- [x] Reconcile with `helpers.seed_template` in `e2e/helpers.py` (Python, used by task 05, leaves `check_result` NULL): either point that helper at this one or have it write the same `check_result` and validator-approved definitions, so there is one seeding path
- [x] Shares the existing refusal of non-local databases. It is never reachable from a production route

## Verification

- [x] Unit tests: it refuses a non-local database URL; it creates one Template per status with the requested Block count; seeded definitions pass the validator; `updatedAt` ordering is honoured

## Unblocks

- [admin-access 05](../admin-access/05-e2e-admin-access.md): write the real e2e (2.3 and the 2.2 Template-name check) when this lands.
