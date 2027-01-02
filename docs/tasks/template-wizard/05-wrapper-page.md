# 05 Wrapper page

**Status:** in progress
**Side:** front-end
**Size:** S
**Dependencies:** 03
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** pending Q-tb-mockups

## Checklist

- [x] Classes input with a token-pattern hint
- [x] CSS and script textareas with byte counters

## Verification

- [x] Vitest: values round-trip (mocked), the counter warns at 20 KB, a server class error is shown on the field
- [ ] Manual: reload keeps the values
