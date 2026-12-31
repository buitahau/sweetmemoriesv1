# Open questions: default-blocks

Feature spec: ../features/default-blocks.md

Topic: default-blocks

### Q-tb-hero: 'Hero' is not a built-in Block type. How should it be offered?

Options:
- Starter custom Block preset (fields plus editable markup)
- New built-in type (changes the domain model in CLAUDE.md)
- Skip Hero

Recommended answer: Starter preset: delivers Hero without changing the domain model.

Answer: Starter preset: delivers Hero without changing the domain model. (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-field-types: Which field types should custom Blocks support in v1?

Options:
- Text, Long text, Photo
- Also Link (needs URL validation and an href placeholder rule) and Date
- Also repeatable lists

Recommended answer: Text, Long text and Photo: enough for Hero and simple sections, with no User-supplied URLs to validate yet.

Answer: Text, Long text and Photo: enough for Hero and simple sections, with no User-supplied URLs to validate yet. (accepted as recommended, 2026-12-31)

Status: answered.
