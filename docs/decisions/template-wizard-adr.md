# Open questions: template-wizard

ADRs: ../adr/0011-template-data-model-and-lifecycle.md and ../adr/0012-block-fields-markup-and-rendering.md

Topic: ADR 0011 and ADR 0012: Template data model and Block markup

### Q-tb-storage: (ADR 0011) How should a Template's wrapper and Blocks be stored?

Options:
- One template row with a jsonb definition document and an integer revision
- Normalized template and template_block tables

Recommended answer: jsonb document with revision: atomic, conflict-safe saves without transactions on the Neon HTTP driver, and an easy snapshot for review.

Answer: jsonb document with revision: atomic, conflict-safe saves without transactions on the Neon HTTP driver, and an easy snapshot for review. (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-syntax: (ADR 0012) Which placeholder syntax should custom Block markup use?

Options:
- Logic-less {{field}} / {{photoField.url}}, only in text, img src and img alt, always escaped
- Liquid (liquidjs) with loops and conditions
- Admin-authored JSX or React

Recommended answer: Restricted logic-less placeholders: User text can never become a link or script, and one pure function runs on Workers and in the browser.

Answer: Restricted logic-less placeholders: User text can never become a link or script, and one pure function runs on Workers and in the browser. (accepted as recommended, 2026-12-31)

Status: answered.
