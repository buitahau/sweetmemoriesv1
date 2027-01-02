# 02 Built-in Block markup

**Status:** done
**Side:** backend
**Size:** M
**Dependencies:** 01
**Feature spec:** [default-blocks](../../features/default-blocks.md)
**Mockup:** none

## Checklist

- [x] Code-owned markup and placeholder shapes for Text, Timeline, Gallery, Carousel (CSS scroll-snap, no script) and 3×3 Photo Grid, using only the ADR 0014 tags

## Verification

- [x] Unit tests: Gallery renders 6 images with non-empty alt, the Grid exactly 9, the Carousel has no script

## Follow-ups

- Carousel accessibility: the built-in Carousel has no accessible name and ADR 0014 allows no `aria-*` or `tabindex`. Amend or supersede ADR 0014 to allow `aria-label` on the built-in Carousel.
- Task 04: test that every Gallery photo field (all 6) gets a non-empty alt from its placeholder data.

## Summary

- **Built:** backend-only built-in Block markup, fields and CSS for Text, Timeline, Gallery, Carousel (CSS scroll-snap, no script) and 3×3 Photo Grid, using only the ADR 0014 tags. No route or UI yet.
- **PR:** [#251](https://github.com/buitahau/sweetmemoriesv1/pull/251), merge commit `fe82ead`.
- **Tested on dev (PASS):** `pnpm test` 781/781, typecheck and lint clean; task 02 e2e 11 passed (Gallery 6 images with alt, Grid exactly 9, Carousel no script and scroll-snap, no script, handler or style attributes, CSS scoped to the Block). Whole default-blocks folder: 24 passed, 10 skipped as blocked by tasks 03 to 05 and template-preview 02. These run the local source under Node, not the deployed Worker; no browser was opened. deploy-dev run 53249623766 succeeded on `fe82ead`; `/api/health` returned 200. Tests ran on Node 22, the project wants 24.
- **Evidence:** `/tmp/sm-tester-20270102-114431/logs/default-blocks-dev.log`, `/tmp/sm-tester-20270102-114431/headed_plugin.py`, no screenshots (no browser step).
- **Fix cycles:** 0
