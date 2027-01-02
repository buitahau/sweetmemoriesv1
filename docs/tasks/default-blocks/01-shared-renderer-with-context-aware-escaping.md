# 01 Shared renderer with context-aware escaping

**Status:** done
**Side:** backend
**Size:** M
**Dependencies:** ADR 0012 accepted ([0012](../../adr/0012-block-fields-markup-and-rendering.md)), [template-wizard 01](../template-wizard/01-template-definition-validator.md)
**Feature spec:** [default-blocks](../../features/default-blocks.md)
**Mockup:** none

## Checklist

- [x] Pure TS `(definition, data) => { html, css, scripts: string[] }`
- [x] Structure `div[data-sm-template] > section[data-sm-block=id] > div[data-sm-root]`, in position order
- [x] Text and attribute escaping; `longText` newlines to `<br>`
- [x] Photo URL scheme and prefix check; unknown placeholders render empty
- [x] `rel="noopener noreferrer nofollow"` on every `<a>`
- [x] Each script wrapped as `(function (root) {\n"use strict";\n…\n}).call(undefined, el)`: the wrapper first, then Blocks
- [x] Base containment rule with `!important`

## Verification

- [x] Unit tests: `<b>hi</b>` renders as text; `alt` value `" onerror="alert(1)` stays in the attribute; `javascript:`, `data:` and `https://evil.example` photo URLs give an empty `src`
- [x] Unit tests: classes containing `"` are escaped; Block order; an unknown placeholder renders empty; one script entry per script, with strict mode and `root` bound to `div[data-sm-root]`
- [x] Unit tests: anchors get `rel`; no `created_by` or User fields in the output; runs in a Workers-compatible environment (checked by a source scan for Node/DOM imports and globals; a real Workers-pool test is deferred)
