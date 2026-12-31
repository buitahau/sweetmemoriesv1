# ADR

Architecture Decision Records: why key technical choices were made.

**Put here:** one file per real decision with trade-offs (data model, auth, storage, subdomain routing, script sandboxing).
**Not here:** open questions (`../decisions/`), feature specs (`../features/`), general design notes (`../architecture/`).

**File name:** `NNNN-short-title.md` (four-digit number, never reused).
**Sections:** Status (proposed/accepted/superseded), Context, Decision, Consequences.
Do not edit an accepted ADR. Supersede it with a new one.

## Index

| ADR | Title | Status |
| --- | --- | --- |
| [0010](0010-admin-role-and-template-surface.md) | Admin role and the Template management surface | proposed |
| [0011](0011-template-data-model-and-lifecycle.md) | Template data model and lifecycle | proposed |
| [0012](0012-block-fields-markup-and-rendering.md) | Block field definitions, markup syntax and rendering | proposed |
| [0013](0013-block-css-scoping-and-containment.md) | Block CSS scoping and containment | proposed |
| [0014](0014-custom-block-markup-checks.md) | Markup checks for custom Blocks | proposed |
| [0015](0015-template-script-checks-and-csp.md) | Template and Block script checks and CSP | proposed |
| [0016](0016-template-preview-sandboxed-iframe.md) | Preview rendering ("dangerous mode" confinement) | proposed |
