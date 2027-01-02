# 02 Script checker

**Status:** done
**Side:** backend
**Size:** M
**Dependencies:** ADR 0015 accepted ([0015](../../adr/0015-template-script-checks-and-csp.md))
**Feature spec:** [template-code-checks](../../features/template-code-checks.md)
**Mockup:** none

## Checklist

- [x] Parse as a Program and enforce the size limit
- [x] Reject `</script` and `<!--`
- [x] Reject every `ThisExpression`
- [x] Free-identifier allowlist with scope analysis (local bindings do not count)
- [x] Member allowlists: `document`, `Object`, `createElement` (literal allowed tag), `setAttribute`, `toggleAttribute`, `removeAttribute` (literal allowed name)
- [x] Denied member names (dot access and literal computed access): the full ADR 0015 list
- [x] Dynamic `import()`, string timer arguments
- [x] Messages with line and column
- [x] Non-literal computed access (`root[k]`) is accepted as the documented residual

## Verification

- [x] Unit tests for each scenario of US-template-code-checks-2
- [x] One test per escape route: `this.document`, `this` inside a `setTimeout` callback, `this` inside a class method; `nextElementSibling`, `previousElementSibling`, `nextSibling`, `previousSibling`, `offsetParent`, `parentNode`, `closest`; `e.view`, `e.composedPath()`, `e.srcElement`, `e.relatedTarget`
- [x] One test per escape route (continued): `contentWindow`, `click()`, `.href =`, `.src =`, `.style`, `setProperty`; `setAttribute('onclick', …)`, `setAttribute(name, …)`; `createElement('iframe')`, `createElement('style')`; `popover`, `showModal`, `Object.getPrototypeOf`, `root['innerHTML']`
- [x] Unit test: `root[k]` passes, with a comment citing the ADR 0015 residual
- [x] Unit tests: shadowed `location` passes; 20 KB boundary; safe scripts pass
- [x] Unit test: a script that would close the wrapper (`}); x(); (function(){`) fails to parse

## Summary

- **Built:** backend-only script checker (ADR 0015): parses as a Program with a 20 KB limit, rejects `</script` and `<!--`, every `ThisExpression`, free identifiers outside the allowlist (scope-aware), denied member names and unsafe `createElement` / `setAttribute` arguments, dynamic `import()` and string timers. Errors carry line and column. Not wired to any route or UI yet.
- **PRs:** [#262](https://github.com/buitahau/sweetmemoriesv1/pull/262) (merge commit `3e573fe`).
- **Tested on dev (PASS for the testable scope):** `pnpm test` 995 passed across 70 files; typecheck and lint clean. The 18 US-template-code-checks-2 scenarios pass under Node; dev verification is not applicable because the checker has no route or UI. deploy-dev run 53261235492 succeeded on `3e573fe`; dev `/api/health` 200. Task 01 e2e regression: 48 passed, 14 skipped (blocked until preview and Save UI exist). Task 02 e2e has one blocked UI test.
- **Evidence:** `/tmp/tester-02/evidence/health.txt`, `/tmp/tester-02/evidence/dev-home-desktop.png`, `/tmp/tester-02/evidence/dev-home-mobile.png`, `/tmp/tester-02/scripts/dev_smoke_headed.py`, `e2e/template-code-checks/test_template_code_checks_task02_script_checker.py`, `e2e/template-code-checks/test_template_code_checks_task01_css_scoper.py`.
- **Fix cycles:** 0.
