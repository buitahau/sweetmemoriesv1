# ADR 0011: Template data model and lifecycle

## Status

accepted

Open questions: [../decisions/template-wizard-adr.md](../decisions/template-wizard-adr.md) (Q-tb-storage)

## Context

A Template has metadata, a wrapper and ordered Blocks. Review needs a stable snapshot. Two Admins, or two tabs, may edit the same Template. The Neon HTTP driver has no interactive transactions ([ADR 0007](0007-database-access-and-migrations.md)).

Options:

1. **One `template` row with a `definition` jsonb document**, validated in code on every write (the Puck approach). Gives an atomic whole-document save and an easy snapshot. There are no SQL constraints inside the document.
2. **Normalized `template` and `template_block` tables.** Gives SQL constraints. Costs reorder logic and multi-row writes without transactions.
3. **Files in S3.** Rejected: no querying.

## Decision

Option 1.

- **Columns:**
  - `id` (UUID), `name` (1 to 80), `description` (0 to 500)
  - `status` (`draft` | `in_review` | `approved` | `rejected`, default `draft`)
  - `definition` jsonb, `check_result` jsonb (errors by field path)
  - `revision` integer, not null, default 0
  - `created_by` (User id, never returned to the UI or rendered), `created_at`, `updated_at`, `submitted_at`
- **`definition` version 1:** `{ version: 1, wrapper: { classes, css, compiledCss, script }, blocks: Block[] }`.
  - `Block = { id (UUID), position, type ('text' | 'timeline' | 'gallery' | 'carousel' | 'photoGrid' | 'custom'), name (1 to 60, an Admin label, never rendered), classes, css, compiledCss, script, markup (custom only), fields (custom only) }`.
  - `Field = { name (^[a-z][a-zA-Z0-9]{0,39}$), label (1 to 60, never rendered on the page), type ('text' | 'longText' | 'photo') }`.
  - Hero is a `custom` Block created from a preset.
- **Compiled CSS:** `compiledCss` is always recomputed by the server. Any value from the client is ignored.
- **Optimistic concurrency:**
  - Every save and submit sends `expectedRevision`.
  - The server runs one statement: `UPDATE template SET …, revision = revision + 1, updated_at = now() WHERE id = $1 AND revision = $2 AND status IN ('draft','rejected') RETURNING revision`.
  - Every successful create, save or submit returns the new `revision`. The client uses it for the next write.
  - When zero rows are affected, a follow-up read decides which message to show (the read is only for messaging, so no transaction is needed):
    - row missing: not found
    - status is `in_review` or `approved`: "This template is in review and can no longer be edited" (or the approved variant)
    - otherwise: conflict, "This template was changed elsewhere. Reload to get the latest version."
  - An integer avoids the precision problem of timestamps (microseconds in Postgres against milliseconds in JS) and the problem of two saves in the same tick.
- **Status transitions:** a single helper owns them. Here, the only transition is `draft | rejected → in_review`. Nothing sets `approved`.

## Consequences

- Easier: atomic saves, no silent lost updates, a simple list query, an easy later move to `template_version` rows.
- Harder: the validator is critical and needs thorough tests. A stale tab must reload and loses its unsaved edits. Changes to the document shape need a `definition.version` bump.

## References

Puck (https://github.com/puckeditor/puck), one JSON document per page.

Related: features [template-wizard](../features/template-wizard.md), [template-list](../features/template-list.md).
