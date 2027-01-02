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
