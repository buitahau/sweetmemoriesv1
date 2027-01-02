"""US-template-wizard-3.1 to 3.4, 2.3 and 2.5 (task 05, Wrapper page: docs/tasks/template-wizard/05-wrapper-page.md), one test per scenario.

Case list (ID, type, session, script). Every test is in this file.
    3.1  happy    admin  classes + CSS saved, reopening the step shows the same values
    3.2  edge     admin  20 KB + 1 byte CSS: "CSS must be 20 KB or less", nothing saved (exactly 20 KB saves)
    3.3  security admin  classes with a quote/attribute: character-set error, nothing saved
    3.4  failure  admin  301-char classes: "Classes must be 300 characters or fewer"
    2.3  happy    admin  Wrapper input, Next to Block 1, Back: on /wrapper with classes and CSS intact
    2.5  happy    admin  unsaved Wrapper CSS + Next (Q-tb-next-saves = yes): saved, reload shows it
    COV  check    -      every scenario above has a test in this file
Extra checks (not in the spec): 3.4 also asserts nothing is saved; 3.2 to 3.4 assert the revision is unchanged; 3.2 also checks that exactly 20 KB saves (boundary).
SPEC GAP for the business analyst: US-template-wizard-3 promises "classes, CSS and a script", but no scenario covers the
wrapper Script field (no round-trip, no over-the-limit failure). No tests are written for it here.
Needs the seed variables and `pnpm build && pnpm start` (e2e/README.md). Screenshots: e2e/template-wizard/screenshots.
Run: E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/template-wizard/test_template_wizard_task05_wrapper.py -rs
"""
import os
import pathlib
import re
import uuid

import pytest
from playwright.sync_api import expect

from helpers import SeedRefused, delete_seeded_templates, seed_template, template_row

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
SHOTS = pathlib.Path(__file__).parent / "screenshots"
KB20 = 20 * 1024


def _shot(page, name):
    SHOTS.mkdir(exist_ok=True)
    page.screenshot(path=str(SHOTS / f"task05_{name}.png"), full_page=True)


def _btn(page, name):
    return page.get_by_role("button", name=name, exact=True)


@pytest.fixture
def admin(auth_configured, seed, browser_with):
    ada = seed(role="admin", name="Ada Admin")
    yield ada, browser_with(ada)
    delete_seeded_templates(BASE, [ada["user_id"]])


@pytest.fixture
def wrapper(admin):
    """Open the Wrapper step of a fresh draft; returns (page, template id)."""
    try:
        tid = seed_template(BASE, admin[0]["user_id"], f"Garden Party {uuid.uuid4().hex[:6]}", block_count=1)
    except SeedRefused as e:
        pytest.skip(f"BLOCKED: {e}")
    page = admin[1].new_page()
    page.goto(f"{BASE}/admin/templates/{tid}/wrapper", wait_until="networkidle")
    return page, tid


def _revision(tid):
    return template_row(BASE, tid)[1]


def _stored(tid):
    return template_row(BASE, tid)[3]["wrapper"]


def test_US_template_wizard_3_1_wrapper_values_persist(wrapper):
    """US-template-wizard-3.1 (happy, admin): Given the Wrapper step, When Ada enters classes `page cream` and CSS `h2 { color: rebeccapurple }` and saves, Then reopening the step shows the same values."""
    page, tid = wrapper
    page.get_by_label("Classes", exact=True).fill("page cream")
    page.get_by_label("CSS", exact=True).fill("h2 { color: rebeccapurple }")
    _btn(page, "Save").click()
    expect(page.get_by_text("Saved", exact=True)).to_be_visible()
    _shot(page, "3_1_saved")
    page.goto(f"{BASE}/admin/templates/{tid}/wrapper", wait_until="networkidle")
    expect(page.get_by_label("Classes", exact=True)).to_have_value("page cream")
    expect(page.get_by_label("CSS", exact=True)).to_have_value("h2 { color: rebeccapurple }")
    _shot(page, "3_1_reopened")
    stored = _stored(tid)
    assert (stored["classes"], stored["css"]) == ("page cream", "h2 { color: rebeccapurple }")


def test_US_template_wizard_3_2_css_over_20kb_is_rejected(wrapper):
    """US-template-wizard-3.2 (edge, admin): Given wrapper CSS of 20 KB plus 1 byte, When she saves, Then the field shows "CSS must be 20 KB or less", and nothing is saved. Exactly 20 KB saves."""
    page, tid = wrapper
    rev = _revision(tid)
    css = page.get_by_label("CSS", exact=True)
    css.fill("a" * (KB20 + 1))
    _btn(page, "Save").click()
    expect(page.get_by_text("CSS must be 20 KB or less")).to_be_visible()
    expect(css).to_have_attribute("aria-invalid", "true")
    _shot(page, "3_2_over")
    assert _stored(tid)["css"] == ""
    assert _revision(tid) == rev
    css.fill("a" * KB20)
    _btn(page, "Save").click()
    expect(page.get_by_text("Saved", exact=True)).to_be_visible()
    assert len(_stored(tid)["css"]) == KB20


def test_US_template_wizard_3_3_classes_with_attribute_injection_are_rejected(wrapper):
    """US-template-wizard-3.3 (security, admin): Given classes `x" onmouseover="alert(1)`, When she saves, Then the field shows "Classes may contain only letters, digits and - _ : / [ ] . # %", and nothing is saved."""
    page, tid = wrapper
    rev = _revision(tid)
    classes = page.get_by_label("Classes", exact=True)
    classes.fill('x" onmouseover="alert(1)')
    _btn(page, "Save").click()
    expect(page.get_by_text("Classes may contain only letters, digits and - _ : / [ ] . # %", exact=True)).to_be_visible()
    expect(classes).to_have_attribute("aria-invalid", "true")
    _shot(page, "3_3_rejected")
    assert _stored(tid)["classes"] == ""
    assert _revision(tid) == rev


def test_US_template_wizard_3_4_classes_over_300_are_rejected(wrapper):
    """US-template-wizard-3.4 (failure, admin): Given 301-character classes, When she saves, Then she sees "Classes must be 300 characters or fewer". Extra check beyond the spec: nothing is saved."""
    page, tid = wrapper
    rev = _revision(tid)
    classes = page.get_by_label("Classes", exact=True)
    classes.fill("a" * 301)
    _btn(page, "Save").click()
    expect(page.get_by_text("Classes must be 300 characters or fewer")).to_be_visible()
    expect(classes).to_have_attribute("aria-invalid", "true")
    _shot(page, "3_4_rejected")
    assert _stored(tid)["classes"] == ""
    assert _revision(tid) == rev


def test_US_template_wizard_2_3_back_from_block_keeps_wrapper_input(wrapper):
    """US-template-wizard-2.3 (happy, admin): Given Ada is on Block 1, When she clicks "Back", Then she is on Wrapper with her earlier input intact (Next saves, Q-tb-next-saves)."""
    # Depends on Q-tb-next-saves = yes: this cannot tell kept form state from a reload of the saved values (2.5 covers the save).
    page, tid = wrapper
    page.get_by_label("Classes", exact=True).fill("page cream")
    page.get_by_label("CSS", exact=True).fill("h2 { color: rebeccapurple }")
    _btn(page, "Next").click()
    page.wait_for_url(re.compile(r"/admin/templates/[^/]+/blocks/"))
    page.wait_for_load_state("networkidle")
    expect(_btn(page, "Save")).to_be_enabled()
    _btn(page, "Back").click()
    page.wait_for_url(re.compile(rf"/admin/templates/{tid}/wrapper$"))
    page.wait_for_load_state("networkidle")
    _shot(page, "2_3_back")
    expect(page.get_by_label("Classes", exact=True)).to_have_value("page cream")
    expect(page.get_by_label("CSS", exact=True)).to_have_value("h2 { color: rebeccapurple }")


def test_US_template_wizard_2_5_next_saves_unsaved_wrapper_css(wrapper):
    """US-template-wizard-2.5 (happy, admin; Q-tb-next-saves = yes): Given Ada edited the Wrapper CSS without saving, When she clicks "Next", Then the change is saved, and reloading the Wrapper step shows it."""
    page, tid = wrapper
    page.get_by_label("CSS", exact=True).fill("h1 { color: green }")
    _btn(page, "Next").click()
    page.wait_for_url(re.compile(r"/admin/templates/[^/]+/blocks/"))
    page.wait_for_load_state("networkidle")
    _shot(page, "2_5_next")
    assert _stored(tid)["css"] == "h1 { color: green }"
    page.goto(f"{BASE}/admin/templates/{tid}/wrapper", wait_until="networkidle")
    expect(page.get_by_label("CSS", exact=True)).to_have_value("h1 { color: green }")


def test_template_wizard_task05_every_scenario_has_a_test():
    """Coverage: scenarios 3.1 to 3.4, 2.3 and 2.5 each have a test in this file."""
    names = [n for n in globals() if n.startswith("test_US_template_wizard_")]
    for case in ["3_1", "3_2", "3_3", "3_4", "2_3", "2_5"]:
        assert any(n.startswith(f"test_US_template_wizard_{case}_") for n in names), case
