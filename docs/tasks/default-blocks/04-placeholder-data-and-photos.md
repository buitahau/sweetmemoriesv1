# 04 Placeholder data and photos

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** 01
**Feature spec:** [default-blocks](../../features/default-blocks.md)
**Mockup:** none

## Checklist

- [x] Deterministic lorem per field type and per built-in type
- [x] 9 small photos served under `/placeholders/`

## Verification

- [x] Unit tests: deterministic output, every URL under `/placeholders/`
- [x] Build check: `GET /placeholders/1.jpg` returns 200 from the Worker build
