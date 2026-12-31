# 01 Shared renderer with context-aware escaping

**Status:** todo
**Side:** backend
**Size:** M
**Dependencies:** ADR 0012 accepted ([0012](../../adr/0012-block-fields-markup-and-rendering.md)), [template-wizard 01](../template-wizard/01-template-definition-validator.md)
**Feature spec:** [default-blocks](../../features/default-blocks.md)
**Mockup:** none

## Checklist

- [ ] Pure TS `(definition, data) => { html, css, scripts: string[] }`
- [ ] Structure `div[data-sm-template] > section[data-sm-block=id] > div[data-sm-root]`, in position order
- [ ] Text and attribute escaping; `longText` newlines to `<br>`
- [ ] Photo URL scheme and prefix check; unknown placeholders render empty
- [ ] `rel="noopener noreferrer nofollow"` on every `<a>`
- [ ] Each script wrapped as `(function (root) {\n"use strict";\n…\n}).call(undefined, el)`: the wrapper first, then Blocks
- [ ] Base containment rule with `!important`

## Verification

- [ ] Unit tests: `<b>hi</b>` renders as text; `alt` value `" onerror="alert(1)` stays in the attribute; `javascript:`, `data:` and `https://evil.example` photo URLs give an empty `src`
- [ ] Unit tests: classes containing `"` are escaped; Block order; an unknown placeholder renders empty; one script entry per script, with strict mode and `root` bound to `div[data-sm-root]`
- [ ] Unit tests: anchors get `rel`; no `created_by` or User fields in the output; runs in a Workers-compatible environment
