# 01 Preview document builder

**Status:** todo
**Side:** front-end
**Size:** S
**Dependencies:** [default-blocks 01](../default-blocks/01-shared-renderer-with-context-aware-escaping.md) and [04](../default-blocks/04-placeholder-data-and-photos.md), [template-code-checks 01](../template-code-checks/01-css-scoper-with-containment.md) and [02](../template-code-checks/02-script-checker.md)
**Feature spec:** [template-preview](../../features/template-preview.md)
**Mockup:** none

## Checklist

- [ ] Build the `srcdoc`: rendered HTML, scoped CSS, one `<script>` per script plus the scroll-to-Block helper
- [ ] CSP meta with one sha256 per script (Web Crypto)
- [ ] Absolute `SITE_URL` `/placeholders/` in `img-src`, with image paths rewritten

## Verification

- [ ] Unit tests: `default-src 'none'`, `connect-src 'none'`, no `'unsafe-inline'` or `'unsafe-eval'`, one hash per script that matches its content
- [ ] Unit tests: `img-src` is correct for `http://localhost:3000` and the dev URL; the scroll target is the requested Block id
- [ ] Manual: photos load locally, and a syntax error in Block 1 leaves Block 2's script working
