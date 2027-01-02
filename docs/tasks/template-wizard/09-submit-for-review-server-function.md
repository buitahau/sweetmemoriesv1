# 09 Submit for review server function

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** 02, [template-code-checks 04](../template-code-checks/04-wire-checks-into-save-and-submit.md)
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** none

## Checklist

- [x] Admin-only; takes `templateId` and `expectedRevision`
- [x] Re-runs validation and checks on the stored definition; requires at least 1 Block and zero errors
- [x] Sets `in_review` and `submitted_at` through the transition helper, in one conditional update that increments `revision`, and returns it
- [x] The helper allows only `draft | rejected -> in_review`

## Verification

- [x] Unit tests: success; blocked with errors; blocked with 0 Blocks; blocked from `in_review` and `approved`; stale revision gives conflict; forbidden for a non-admin; a save after submit is rejected
- [x] Unit test: no helper action yields `approved`
