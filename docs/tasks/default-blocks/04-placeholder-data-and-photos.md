# 04 Placeholder data and photos

**Status:** todo
**Side:** backend
**Size:** S
**Dependencies:** 01
**Feature spec:** [default-blocks](../../features/default-blocks.md)
**Mockup:** none

## Checklist

- [ ] Deterministic lorem per field type and per built-in type
- [ ] 9 small photos served under `/placeholders/`

## Verification

- [ ] Unit tests: deterministic output, every URL under `/placeholders/`
- [ ] Build check: `GET /placeholders/1.jpg` returns 200 from the Worker build
