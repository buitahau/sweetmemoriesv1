# 01 Template definition validator

**Status:** todo
**Side:** backend
**Size:** M
**Dependencies:** ADR 0011, 0012 accepted
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** none

## Checklist

- [ ] Pure module: name (1 to 80), description (0 to 500), wrapper, Blocks
- [ ] Blocks: known `type`, unique UUID `id`, contiguous `position`, `name` 1 to 60, at most 20
- [ ] Classes: token pattern and 300-character cap
- [ ] Fields: unique, pattern-valid `name`, `label` 1 to 60, allowed type
- [ ] Size limits for CSS, script and markup
- [ ] Errors by field path

## Verification

- [ ] Boundary tests: 80/81 characters, 500/501, 20/21 Blocks, 300/301 class characters, 20 KB / 20 KB + 1
- [ ] Unit tests: class value `x" onmouseover="a` rejected, unknown type, duplicate field names, field name `Title!` rejected, a valid full example
