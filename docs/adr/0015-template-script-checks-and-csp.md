# ADR 0015: Template and Block script checks and CSP

## Status

accepted

Open questions: [../decisions/template-code-checks-adr.md](../decisions/template-code-checks-adr.md) (Q-tb-script-check, Q-tb-libs)

## Context

- Rule 3 ([RULES.md](../architecture/RULES.md)) says scripts are checked before acceptance, and they run on public pages viewed by anyone.
- A wrapper function is only a convention. In sloppy mode `this` is `window`, and so it is inside timer callbacks even in strict mode, because the HTML spec calls them with the global object.
- DOM and Event members can walk to sibling Blocks, ancestors or the Window without any free identifier.
- CSP `connect-src` does not stop navigation.

Options:

1. **Strict mode, global allowlist, member allowlists and denylist, hash-based CSP, and human review** (the rules below).
2. **Denylist only, plus CSP and review.** Every new browser API is allowed by default.
3. **A sandboxed iframe per Block on public pages.** Real isolation, but it breaks layout, height and wrapper styling, and costs performance.

## Decision

Option 1, with no external libraries in v1 (Q-tb-libs).

- **Parse and size:** with acorn, as a standalone Program. The script must be valid and at most 20 KB.
- **Forbidden text:** `</script` and `<!--` (any case) are rejected, so the script cannot end its `<script>` element.
- **Wrapping:** each script is wrapped as `(function (root) {\n"use strict";\n<script>\n}).call(undefined, <element>)`.
  - Because the script must parse on its own, it cannot close the wrapper early.
  - Strict mode forbids `with` and sloppy `this`.
  - Block scripts get their Block's `div[data-sm-root]`. The wrapper script gets `div[data-sm-template]`: it is the page-level script and may touch Blocks by design.
- **`this`:** any `ThisExpression` is rejected ("this is not allowed; use root or a local variable").
- **Free identifiers allowlist:** `root`, `document`, `Math`, `Date`, `JSON`, `Number`, `String`, `Boolean`, `Array`, `Object`, `Map`, `Set`, `Promise`, `Intl`, `parseInt`, `parseFloat`, `isNaN`, `console`, `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval`, `requestAnimationFrame`, `cancelAnimationFrame`, `matchMedia`, `getComputedStyle`, `IntersectionObserver`, `ResizeObserver`, `Event`, `CustomEvent`. Anything else is an error.
- **Member allowlists:**
  - `document`: only `createElement`, `createTextNode` and `createDocumentFragment`.
  - `createElement`: needs a string literal argument that is in the [ADR 0014](0014-custom-block-markup-checks.md) tag list.
  - `Object`: only `keys`, `values`, `entries`, `assign`, `freeze`, `fromEntries`.
  - `setAttribute`, `toggleAttribute`, `removeAttribute`: need a string-literal first argument that is `class`, `id`, `title`, `role`, `alt`, `data-*` or `aria-*`. `setAttributeNS` and `setAttributeNode` are denied.
- **Denied member names** (dot access, computed access with a string literal, destructuring keys, and object-literal keys including computed literals and shorthand, so `Object.assign(root, { innerHTML: '...' })` is rejected):
  - escape and navigation: `cookie`, `location`, `ownerDocument`, `defaultView`, `getRootNode`, `parentNode`, `parentElement`, `closest`, `offsetParent`, `assignedSlot`, `contentWindow`, `contentDocument`, `frameElement`
  - siblings: `nextSibling`, `previousSibling`, `nextElementSibling`, `previousElementSibling`
  - Event to Window or outside the Block: `view`, `composedPath`, `srcElement`, `relatedTarget`, `toElement`, `fromElement`
  - ARIA element reflection (resolves ids document-wide): `ariaLabelledByElements`, `ariaDescribedByElements`, `ariaControlsElements`, `ariaOwnsElements`, `ariaFlowToElements`, `ariaDetailsElements`, `ariaErrorMessageElements`, `ariaActiveDescendantElement`
  - prototype access: `constructor`, `prototype`, `__proto__`
  - HTML injection: `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `setHTML`, `setHTMLUnsafe`, `srcdoc`, `write`, `writeln`
  - link, source and activation: `href`, `src`, `srcset`, `action`, `formAction`, `poster`, `click`, and the URL setters `host`, `hostname`, `protocol`, `port`, `pathname`, `username`, `password` (`search` and `hash` stay allowed: they cannot change the link target)
  - styles that could undo containment: `style`, `cssText`, `setProperty`, `attributeStyleMap`, `styleSheets`, `adoptedStyleSheets`, `sheet`, `insertRule`, `animate`, `getAnimations`. Scripts change appearance through `classList` and `dataset`.
  - top layer: `popover`, `showPopover`, `togglePopover`, `showModal`, `requestFullscreen`, `requestPointerLock`
  - messaging: `sendBeacon`, `postMessage`, `open`, `importScripts`
  - attribute escape hatches: `setAttributeNS`, `setAttributeNode`, `getAttributeNode`, `getAttributeNodeNS`, `attributes`, `setNamedItem`
  - legacy accessors that take a property name as a string: `__lookupGetter__`, `__lookupSetter__`, `__defineGetter__`, `__defineSetter__`
- **Open question (Q-tb-script-placement):** `insertAdjacentElement`, `before`, `after` and `replaceWith` can place nodes outside the Block root. They are not a read escape and are not denied yet.
- **Denied names as keys** apply to object patterns, object literals, class fields or methods (private `#names` excepted) and a denied string literal as the first element of an entry pair nested in an array literal (so `Object.fromEntries([['href', v]])` and `new Map([["href", v]])` are rejected; a plain `["open", "closed"]` is allowed). `Object.assign` or `Object.fromEntries` fed by `JSON.parse`, a runtime-built entry list or a class instance built in another way can still reach denied names; this joins the computed-key residual below and is left to review.
- **Also denied:** dynamic `import()`, and a non-function first argument to `setTimeout` or `setInterval`.
- **CSP** on the preview, and required later on the public origin:
  - `default-src 'none'`
  - `script-src 'sha256-<hash>' …`: one hash per script element, with no `'unsafe-inline'` and no `'unsafe-eval'`
  - `style-src 'unsafe-inline'`
  - `img-src data: <SITE_URL origin>/placeholders/`
  - `connect-src 'none'`, `form-action 'none'`, `base-uri 'none'`
  - The CSP makes string-eval, `new Function`, inline handlers and `javascript:` URLs fail at runtime.
- **Computed member access with a non-literal key** (`root[k]`) is allowed, because arrays and maps need it. It is an accepted residual, not a warning.
- **Human review:** the reviewer sees every script.

## Consequences

- Easier: cookie access, exfiltration, document-wide queries, sibling and ancestor walking, Window access through `this` or events, redirects, link rewriting and containment escape through `style` are all rejected early, with clear errors.
- Harder: no `window.*`, no `style`, no libraries, no `this`. Some legitimate code must be rewritten to use `classList`.
- **Residual risk, stated accurately:**
  - Computed keys built at runtime (`root['parent'+'Node']`) can still reach denied members, and through them the rest of the document or the Window, and from there top-level navigation on the public origin.
  - Scripts share one realm, so a script can alter shared built-ins (for example through `Object.getPrototypeOf({})`) and affect other scripts on the same page. All of these are from the same Template.
  - Both are left to human review. The review-queue checklist must ask about obfuscation, computed keys built from strings, and navigation.
  - The preview blocks top navigation through its sandbox ([ADR 0016](0016-template-preview-sandboxed-iframe.md)).

## References

GrapesJS component scripts (https://grapesjs.com/docs/modules/Components-js.html), acorn (https://github.com/acornjs/acorn), Webstudio iframe notes as the counter-example (https://help.webstudio.is/webstudios-use-of-iframes-and-security-considerations-XlwnMB8HkPgv).

Related: features [template-code-checks](../features/template-code-checks.md), [template-preview](../features/template-preview.md).
