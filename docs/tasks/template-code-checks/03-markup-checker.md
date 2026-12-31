# 03 Markup checker

**Status:** todo
**Side:** backend
**Size:** M
**Dependencies:** ADR 0012, 0014 accepted ([0014](../../adr/0014-custom-block-markup-checks.md))
**Feature spec:** [template-code-checks](../../features/template-code-checks.md)
**Mockup:** none

## Checklist

- [ ] Enumerated tag and attribute allowlist on decoded values
- [ ] URL scheme rules
- [ ] `id` pattern, digits-only `width` and `height`
- [ ] Placeholder position, quoting, field existence and type
- [ ] Static class token pattern

## Verification

- [ ] Unit tests for each scenario of US-template-code-checks-3
- [ ] Unit tests: one test per allowed tag (passes); `video`, `audio`, `picture`, `source`, `canvas`, `svg`, `form`, `button`, `dialog` rejected
- [ ] Unit tests: `target`, `rel`, `srcset`, `sizes`, `poster`, `popover`, `loading` rejected; allowed `aria-*` and `data-*` static values pass
- [ ] Unit tests: entity-encoded and whitespace-padded `javascript:`, a placeholder in a tag name, `.url` on a text field
