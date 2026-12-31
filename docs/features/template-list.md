# Feature: template-list

**Status:** todo
**Side:** both
- backend: `template` table, list query, local-only Template seed helper for e2e.
- front-end: the `/admin/templates` page.

**Mockup:** none (shadcn defaults in the existing dashboard style, unless Q-tb-mockups says otherwise).

Tasks: [../tasks/template-list/](../tasks/template-list/) (01 to 05). Depends on [admin-access](admin-access.md). ADR: [0011](../adr/0011-template-data-model-and-lifecycle.md). Open questions: [../decisions/template-list-feature.md](../decisions/template-list-feature.md) (Q-tb-list-actions), plus Q-tb-storage in [../decisions/template-wizard-adr.md](../decisions/template-wizard-adr.md).

## Goal

One page listing all Templates with their status, and an entry point to create or edit one.

## Scope

**In scope:** name, status, Block count and updated date; empty state; New template; Edit for draft and rejected Templates; View (read-only) for the others; seed helper for e2e.
**Out of scope:** delete, duplicate, search, filter, pagination, the review queue.

## User stories

**US-template-list-1: Admin sees all Templates**
- **Story:** As an Admin, I want to see every Template with its status, so that I know what exists and what needs work.
- **Scenarios:**
  1. Given "Garden Party" (draft, 3 Blocks, updated today) and "First Day" (approved, 5 Blocks, updated yesterday), When Ada opens `/admin/templates`, Then "Garden Party" is listed first and "First Day" second, each with its name, a status badge ("Draft", "Approved"), its Block count and its last updated date.
  2. Given no Templates, When Ada opens the list, Then she sees "No templates yet" and a "New template" button.
  3. Given a Template created by another Admin "Bob", When Ada opens the list, Then it is listed, and no Admin email or User id appears on the page.
  4. Given a Template named `<img src=x onerror=alert(1)>`, When the list renders, Then the name shows as literal text and no script runs.

**US-template-list-2: Admin opens a Template from the list**
- **Story:** As an Admin, I want to start a new Template or open an existing one, so that I can author or inspect it.
- **Scenarios:**
  1. Given Ada is on the list, When she clicks "New template", Then she is on `/admin/templates/new/details` with an empty name field.
  2. Given "Garden Party" is a draft, When Ada clicks "Edit", Then she is on its Details step with "Garden Party" filled in.
  3. Given "First Day" is approved, When Ada clicks "View", Then the wizard opens read-only: Save is disabled, there is no Submit for review, and the notice reads "This template is approved and cannot be edited".
  4. Given a Template in review, When Ada clicks "View", Then the wizard is read-only with the notice "This template is in review".
  5. Given a rejected Template, Then its row shows "Edit", and it opens editable.

## Acceptance criteria

- Name, status, Block count and updated date are shown, sorted by most recently updated, with an empty state.
- Only draft and rejected Templates open editable.
- Names are escaped, and no email or User id is shown.
- E2E data for every status comes from a local-only seed helper.
