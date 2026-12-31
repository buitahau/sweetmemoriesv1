# 02 Script checker

**Status:** todo
**Side:** backend
**Size:** M
**Dependencies:** ADR 0015 accepted ([0015](../../adr/0015-template-script-checks-and-csp.md))
**Feature spec:** [template-code-checks](../../features/template-code-checks.md)
**Mockup:** none

## Checklist

- [ ] Parse as a Program and enforce the size limit
- [ ] Reject `</script` and `<!--`
- [ ] Reject every `ThisExpression`
- [ ] Free-identifier allowlist with scope analysis (local bindings do not count)
- [ ] Member allowlists: `document`, `Object`, `createElement` (literal allowed tag), `setAttribute`, `toggleAttribute`, `removeAttribute` (literal allowed name)
- [ ] Denied member names (dot access and literal computed access): the full ADR 0015 list
- [ ] Dynamic `import()`, string timer arguments
- [ ] Messages with line and column
- [ ] Non-literal computed access (`root[k]`) is accepted as the documented residual

## Verification

- [ ] Unit tests for each scenario of US-template-code-checks-2
- [ ] One test per escape route: `this.document`, `this` inside a `setTimeout` callback, `this` inside a class method; `nextElementSibling`, `previousElementSibling`, `nextSibling`, `previousSibling`, `offsetParent`, `parentNode`, `closest`; `e.view`, `e.composedPath()`, `e.srcElement`, `e.relatedTarget`
- [ ] One test per escape route (continued): `contentWindow`, `click()`, `.href =`, `.src =`, `.style`, `setProperty`; `setAttribute('onclick', …)`, `setAttribute(name, …)`; `createElement('iframe')`, `createElement('style')`; `popover`, `showModal`, `Object.getPrototypeOf`, `root['innerHTML']`
- [ ] Unit test: `root[k]` passes, with a comment citing the ADR 0015 residual
- [ ] Unit tests: shadowed `location` passes; 20 KB boundary; safe scripts pass
- [ ] Unit test: a script that would close the wrapper (`}); x(); (function(){`) fails to parse
