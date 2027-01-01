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

## Notes

- The e2e suites are Python and seed through `helpers.seed_template`; `buildSeedContent` (TypeScript) and `build_seed_content` (Python) stay identical through the golden fixture `src/server/templates/seed.golden.json`, asserted by `seed.test.ts` and `e2e/admin-access/test_seed_content_parity.py`.
- The TypeScript guard matches `check_seed_allowed`: local host, or a Neon host whose endpoint id equals the allow-listed endpoint the caller passes in (the value of `E2E_SEED_NEON_ENDPOINT`).
- `SEED_SCRIPT_ERROR` is a placeholder until the ADR 0015 script checker lands; it must then match the checker's real output.

## Verification

- [x] Unit tests: it refuses a non-local database URL; it creates one Template per status with the requested Block count; seeded definitions pass the validator; `updatedAt` ordering is honoured

## Unblocks

- [admin-access 05](../admin-access/05-e2e-admin-access.md): write the real e2e (2.3 and the 2.2 Template-name check) when this lands.
