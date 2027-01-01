"""US-template-list-1.1 to 2.5 (docs/features/template-list.md), one test per scenario.

Written with task 01 (docs/tasks/template-list/01-template-table-and-migration.md). The scenarios drive the
/admin/templates page (task 03) with Templates from the local-only seed helper (task 04). Neither exists yet, so
every scenario is an explicit BLOCKED skip, not a silent pass. Each test carries the full Given/When/Then as
its docstring; fill in the body when tasks 03 and 04 land (task 05 is that work). The table and migration
themselves are covered by the unit tests in src/server/db/schema.test.ts and migrate.test.ts.

Case list (ID, type, session, script):
    1.1  happy     admin  list order, name, status badge, Block count, updated date
    1.2  edge      admin  empty state "No templates yet" and "New template" button
    1.3  security  admin  another Admin's Template listed, no Admin email or User id on the page
    1.4  security  admin  hostile Template name shown as literal text, no script runs
    2.1  happy     admin  "New template" opens /admin/templates/new/details with an empty name
    2.2  happy     admin  "Edit" on a draft opens Details with the name filled in
    2.3  security  admin  approved: "View" is read-only, Save disabled, no Submit for review, notice
    2.4  security  admin  in review: "View" is read-only with the in-review notice
    2.5  edge      admin  rejected: row shows "Edit" and opens editable
Coverage gaps: no failure path for the list failing to load (spec does not define it); no non-admin case here
(covered by e2e/admin-access).

Run: E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/template-list -rs
"""
import pathlib
import re

import pytest

BLOCKED = "BLOCKED: needs the /admin/templates page (template-list 03) and the Template seed helper (template-list 04)"


def _blocked():
    pytest.skip(BLOCKED)


def test_US_template_list_1_1_admin_sees_all_templates_newest_first():
    """US-template-list-1.1 (happy, admin): Given "Garden Party" (draft, 3 Blocks, updated today) and "First Day" (approved, 5 Blocks, updated yesterday), When Ada opens /admin/templates, Then Garden Party is first and First Day second, each with name, status badge (Draft, Approved), Block count and last updated date."""
    _blocked()


def test_US_template_list_1_2_empty_state():
    """US-template-list-1.2 (edge, admin): Given no Templates, When Ada opens the list, Then she sees "No templates yet" and a "New template" button."""
    _blocked()


def test_US_template_list_1_3_other_admins_template_without_identity():
    """US-template-list-1.3 (security, admin): Given a Template created by Admin Bob, When Ada opens the list, Then it is listed and no Admin email or User id appears on the page."""
    _blocked()


def test_US_template_list_1_4_hostile_name_is_escaped():
    """US-template-list-1.4 (security, admin): Given a Template named `<img src=x onerror=alert(1)>`, When the list renders, Then the name shows as literal text and no script runs."""
    _blocked()


def test_US_template_list_2_1_new_template_opens_empty_details():
    """US-template-list-2.1 (happy, admin): Given Ada is on the list, When she clicks "New template", Then she is on /admin/templates/new/details with an empty name field."""
    _blocked()


def test_US_template_list_2_2_edit_draft_opens_details_filled():
    """US-template-list-2.2 (happy, admin): Given "Garden Party" is a draft, When Ada clicks "Edit", Then she is on its Details step with "Garden Party" filled in."""
    _blocked()


def test_US_template_list_2_3_view_approved_is_read_only():
    """US-template-list-2.3 (security, admin): Given "First Day" is approved, When Ada clicks "View", Then Save is disabled, there is no Submit for review, and the notice reads "This template is approved and cannot be edited"."""
    _blocked()


def test_US_template_list_2_4_view_in_review_is_read_only():
    """US-template-list-2.4 (security, admin): Given a Template in review, When Ada clicks "View", Then the wizard is read-only with the notice "This template is in review"."""
    _blocked()


def test_US_template_list_2_5_rejected_template_is_editable():
    """US-template-list-2.5 (edge, admin): Given a rejected Template, Then its row shows "Edit" and it opens editable."""
    _blocked()


def test_every_spec_scenario_has_a_test():
    """Coverage: each numbered scenario of US-template-list-1 and -2 in the spec has a test named after its ID."""
    root = pathlib.Path(__file__).resolve().parents[2]
    spec = (root / "docs/features/template-list.md").read_text()
    expected = set()
    for story in re.split(r"\*\*US-template-list-", spec)[1:]:
        n = story[0]
        block = story.split("## ")[0]
        count = len(re.findall(r"^  \d+\. Given", block, re.M))
        expected |= {f"test_US_template_list_{n}_{m}_" for m in range(1, count + 1)}
    assert len(expected) == 9
    src = pathlib.Path(__file__).read_text()
    for prefix in expected:
        assert f"def {prefix}" in src, prefix
