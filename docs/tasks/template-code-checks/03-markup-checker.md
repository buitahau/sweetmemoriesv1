# 03 Markup checker

**Status:** done
**Side:** backend
**Size:** M
**Dependencies:** ADR 0012, 0014 accepted ([0014](../../adr/0014-custom-block-markup-checks.md))
**Feature spec:** [template-code-checks](../../features/template-code-checks.md)
**Mockup:** none

## Checklist

- [x] Enumerated tag and attribute allowlist on decoded values
- [x] URL scheme rules
- [x] `id` pattern, digits-only `width` and `height`
- [x] Placeholder position, quoting, field existence and type
- [x] Static class token pattern

## Verification

- [x] Unit tests for each scenario of US-template-code-checks-3
- [x] Unit tests: one test per allowed tag (passes); `video`, `audio`, `picture`, `source`, `canvas`, `svg`, `form`, `button`, `dialog` rejected
- [x] Unit tests: `target`, `rel`, `srcset`, `sizes`, `poster`, `popover`, `loading` rejected; allowed `aria-*` and `data-*` static values pass
- [x] Unit tests: entity-encoded and whitespace-padded `javascript:`, a placeholder in a tag name, `.url` on a text field

## Summary

- **Built:** backend-only markup checker (ADR 0012, 0014) in `src/server/templates/markup-check.ts`: enumerated tag and attribute allowlist on decoded values, URL scheme rules, `id` pattern, digits-only `width` and `height`, placeholder position, quoting, field existence and type, static class token pattern. Not wired to any route or UI yet (tasks 04-06).
- **PRs:** [#264](https://github.com/buitahau/sweetmemoriesv1/pull/264) (merge commit `c10f495`).
- **Tested on dev (PASS for the testable scope):** `pnpm test` 1133 passed across 71 files (markup-check 138); typecheck and lint clean. Task e2e suite 16 of 16 scenarios pass under Node; regression `pytest e2e/template-code-checks`: 86 passed, 15 skipped as blocked on UI and wiring owned by tasks 04-06. deploy-dev run 53262787493 succeeded on `c10f495`; dev `/api/health` 200, `/` 200 with no Set-Cookie, no HTTP route for the checker (404s).
- **Evidence:** `e2e/template-code-checks/test_template_code_checks_task0{1,2,3}_*.py`, deploy run https://github.com/buitahau/sweetmemoriesv1/actions/runs/53262787493.
- **Fix cycles:** 0.
