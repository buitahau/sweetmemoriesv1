# Feature: default-blocks

**Status:** in progress
**Side:** both
- backend (shared pure module): renderer, built-in markup, Hero preset, placeholder data and bundled photos served under `/placeholders/`.
- front-end: the Add Block picker.

**Mockup:** pending Q-tb-mockups, expected at `../ui/default-blocks/` (picker dialog). If shadcn defaults are accepted, the value becomes "none".

Tasks: [../tasks/default-blocks/](../tasks/default-blocks/) (01 to 06). Depends on [template-wizard](template-wizard.md) task 01. ADR: [0012](../adr/0012-block-fields-markup-and-rendering.md). Open questions: [../decisions/default-blocks-feature.md](../decisions/default-blocks-feature.md) (Q-tb-hero, Q-tb-field-types).

## Goal

Offer ready-made Blocks (Text, Timeline, Gallery, Carousel, 3×3 Photo Grid, a Hero starter) and a shared renderer that turns a Template plus data into safe HTML.

## Scope

**In scope:** the five built-ins, the Hero preset, Custom (blank), Text, Long text and Photo fields, deterministic placeholder data, 9 bundled placeholder photos.
**Out of scope:** Link, Date and list fields, S3 Photos, User data, a Hero built-in type.

## User stories

**US-default-blocks-1: Pick a default Block**
- **Story:** As an Admin, I want to start a Block from a default, so that I do not write common sections from scratch.
- **Scenarios:**
  1. Given Ada clicks "Add Block", Then the picker lists Text, Timeline, Gallery, Carousel, 3×3 Photo Grid, Hero and "Custom (blank)".
  2. Given she picks "Hero", Then the new Block has the fields Title (text), Subtitle (text) and Cover photo (photo), plus editable markup containing `{{title}}` and `{{coverPhoto.url}}`.
  3. Given she picks "3×3 Photo Grid", Then the step shows only name, classes, CSS and script (no fields or markup editor).
  4. Given she picks "Custom (blank)", Then the Block has no fields, empty markup, and an "Add field" control offering Text, Long text and Photo.
  5. Given a field `title` exists, When she adds another field named `title`, Then she sees "Field names must be unique".
  6. Given she adds a field named `Title!`, Then she sees "Field names start with a lowercase letter and use only letters and digits (up to 40)", and the save is rejected.

**US-default-blocks-2: Built-in Blocks render consistently**
- **Story:** As an Admin, I want default Blocks to render with placeholder content, so that I can judge the design.
- **Scenarios:**
  1. Given a Gallery Block, When previewed, Then it shows 6 placeholder photos, each with non-empty alt text.
  2. Given a 3×3 Photo Grid Block, When previewed, Then it shows exactly 9 photos.
  3. Given a Carousel Block with no Admin script, When previewed, Then its slides scroll horizontally.
  4. Given a Hero Block, When previewed, Then the title shows lorem text, and the cover image loads from the app's placeholder path with no third-party request.

## Acceptance criteria

- The picker offers 5 built-ins, Hero and a blank custom Block.
- Custom fields have unique, pattern-valid names, and the types Text, Long text and Photo.
- The renderer escapes per context, drops photo URLs with a disallowed scheme, wraps Block markup in `section[data-sm-block] > div[data-sm-root]`, emits one script element per script, and never outputs User data or `created_by`.
- Placeholder photos are bundled.

## References

Shopify Dawn presets (https://github.com/Shopify/dawn), Puck (https://github.com/puckeditor/puck).
