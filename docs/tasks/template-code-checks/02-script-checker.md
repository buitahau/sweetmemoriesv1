# 02 Script checker

**Status:** done
**Side:** backend
**Size:** M
**Dependencies:** ADR 0015 accepted ([0015](../../adr/0015-template-script-checks-and-csp.md))
**Feature spec:** [template-code-checks](../../features/template-code-checks.md)
**Mockup:** none

## Checklist

- [x] Parse as a Program and enforce the size limit
- [x] Reject `</script` and `<!--`
- [x] Reject every `ThisExpression`
- [x] Free-identifier allowlist with scope analysis (local bindings do not count)
- [x] Member allowlists: `document`, `Object`, `createElement` (literal allowed tag), `setAttribute`, `toggleAttribute`, `removeAttribute` (literal allowed name)
- [x] Denied member names (dot access and literal computed access): the full ADR 0015 list
- [x] Dynamic `import()`, string timer arguments
- [x] Messages with line and column
- [x] Non-literal computed access (`root[k]`) is accepted as the documented residual

## Verification

- [x] Unit tests for each scenario of US-template-code-checks-2
- [x] One test per escape route: `this.document`, `this` inside a `setTimeout` callback, `this` inside a class method; `nextElementSibling`, `previousElementSibling`, `nextSibling`, `previousSibling`, `offsetParent`, `parentNode`, `closest`; `e.view`, `e.composedPath()`, `e.srcElement`, `e.relatedTarget`
- [x] One test per escape route (continued): `contentWindow`, `click()`, `.href =`, `.src =`, `.style`, `setProperty`; `setAttribute('onclick', …)`, `setAttribute(name, …)`; `createElement('iframe')`, `createElement('style')`; `popover`, `showModal`, `Object.getPrototypeOf`, `root['innerHTML']`
- [x] Unit test: `root[k]` passes, with a comment citing the ADR 0015 residual
- [x] Unit tests: shadowed `location` passes; 20 KB boundary; safe scripts pass
- [x] Unit test: a script that would close the wrapper (`}); x(); (function(){`) fails to parse
