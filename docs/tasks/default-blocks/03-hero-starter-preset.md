# 03 Hero starter preset

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** 01, Q-tb-hero ([../../decisions/default-blocks-feature.md](../../decisions/default-blocks-feature.md))
**Feature spec:** [default-blocks](../../features/default-blocks.md)
**Mockup:** none

## Checklist

- [x] `custom` preset with the fields `title`, `subtitle` and `coverPhoto`, plus starter markup and CSS

## Verification

- [x] Unit test: it passes the validator and renders with placeholder data
- [ ] It passes the markup checker and the CSS scoper (this test lands with code-checks 01 and 03 if they come later)
  - Pending: the markup checker and CSS scoper do not exist yet; the test lands with code-checks 01 and 03.

## Summary

- **Built:** backend-only Hero starter preset for custom Blocks: a `custom` preset in `src/server/render/presets.ts` with the fields `title`, `subtitle` and `coverPhoto`, plus starter markup and CSS. Pure data, no route or UI yet (the Add Block picker is task 05).
- **PRs:** [#253](https://github.com/buitahau/sweetmemoriesv1/pull/253) (task, merge commit `64be93c`), [#254](https://github.com/buitahau/sweetmemoriesv1/pull/254) (migrate script fix, `2729d84`, the deploy that put this code live after the first deploy of `64be93c` failed on migrate).
- **Tested on dev (PASS for the testable scope):** `pnpm test` 796/796, typecheck and lint clean; task 03 e2e: preset fields and markup, title rendered with same-origin `/placeholders/cover.jpg` and no third-party URL, no script, `section[data-sm-block] > div[data-sm-root]` wrapper, XSS escaping of title and dropped `javascript:` cover URL all passed. Markup checker and CSS scoper checks are blocked until code-checks 01 and 03 (tracked as pending in Verification). Whole default-blocks folder: 28 passed, 11 skipped as blocked (picker task 05, placeholder data task 04, preview panel, markup checker). `e2e/project-skeleton` against dev: 12 passed. deploy-dev run 53252445376 succeeded on `2729d84`; `/api/health` returned 200. No browser walkthrough (no UI yet).
- **Evidence:** `/tmp/sm-tester/evidence/e2e-default-blocks-dev.log`, `/tmp/sm-tester/evidence/e2e-project-skeleton-dev.log`, `/tmp/sm-tester/plugins/headed_plugin.py`.
- **Fix cycles:** 1 (attempt 2 passed after the migrate script fix in #254; the code itself needed no change).
