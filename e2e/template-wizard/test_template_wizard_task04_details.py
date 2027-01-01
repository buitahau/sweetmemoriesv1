"""US-template-wizard-1.1 to 1.5 and 2.6 (task 04, Details page: docs/tasks/template-wizard/04-details-page.md), one test per scenario.

Case list (ID, type, session, script). Every test is in this file.
    1.1  happy    admin  "Garden Party" + Save: "Saved", URL gets the id, listed as Draft
    1.2  failure  admin  empty name + Save or Next: "Name is required", nothing saved
    1.3  edge     admin  81-char name is rejected, 80-char name saves
    1.4  failure  admin  501-char description: "Description must be 500 characters or fewer"
    1.5  happy    admin  new "Garden Party" + Next: created, lands on Wrapper
    2.6  edge     admin  unsaved change + browser Back: in-app "Leave this page?" dialog, Stay keeps the edit
    2.6b edge     admin  nav link half: BLOCKED stub, no nav link out of the wizard yet
    COV  check    -      every scenario 1.1 to 1.5 and 2.6 has a test in this file
Needs the seed variables and `pnpm build && pnpm start` (e2e/README.md). Screenshots: e2e/template-wizard/screenshots.
Run: E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/template-wizard/test_template_wizard_task04_details.py -rs
"""
import os
import pathlib
import re
from urllib.parse import urlparse

import pytest
from playwright.sync_api import expect

from helpers import delete_seeded_templates, templates_by_creator

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
SHOTS = pathlib.Path(__file__).parent / "screenshots"
UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"


def _shot(page, name):
    SHOTS.mkdir(exist_ok=True)
    page.screenshot(path=str(SHOTS / f"task04_{name}.png"), full_page=True)


def _btn(page, name):
    return page.get_by_role("button", name=name, exact=True)


@pytest.fixture
def admin(auth_configured, seed, browser_with):
    ada = seed(role="admin", name="Ada Admin")
    yield ada, browser_with(ada)
    delete_seeded_templates(BASE, [ada["user_id"]])


def _new(admin, shot):
    page = admin[1].new_page()
    page.goto(f"{BASE}/admin/templates/new/details", wait_until="networkidle")
    _shot(page, shot)
    return page


def _name(page):
    return page.get_by_label("Name", exact=True)


def _saved(page):
    """The new Template's id from the URL, once the first save has replaced `new`."""
    page.wait_for_url(re.compile(rf"/admin/templates/{UUID}/"))
    return re.search(UUID, urlparse(page.url).path).group(0)


def test_US_template_wizard_1_1_save_creates_draft_and_lists_it(admin):
    """US-template-wizard-1.1 (happy, admin): Given Ada is on /admin/templates/new/details, When she types "Garden Party" and clicks "Save", Then she sees "Saved", the URL becomes /admin/templates/<id>/details, and "Garden Party" is listed as Draft."""
    page = _new(admin, "1_1_empty")
    _name(page).fill("Garden Party")
    _btn(page, "Save").click()
    tid = _saved(page)
    assert urlparse(page.url).path == f"/admin/templates/{tid}/details"
    expect(page.get_by_text("Saved", exact=True)).to_be_visible()
    _shot(page, "1_1_saved")
    page.goto(f"{BASE}/admin/templates", wait_until="networkidle")
    row = page.get_by_role("listitem").filter(has_text="Garden Party").or_(
        page.get_by_role("row").filter(has_text="Garden Party")).first
    expect(row).to_contain_text("Draft")
    _shot(page, "1_1_list")
    assert [r[1:] for r in templates_by_creator(BASE, admin[0]["user_id"])] == [("Garden Party", "draft")]


@pytest.mark.parametrize("button", ["Save", "Next"])
def test_US_template_wizard_1_2_empty_name_is_rejected(admin, button):
    """US-template-wizard-1.2 (failure, admin): Given an empty name, When she clicks "Save" or "Next", Then she sees "Name is required", and nothing is saved."""
    page = _new(admin, f"1_2_{button}_before")
    _btn(page, button).click()
    expect(page.get_by_text("Name is required")).to_be_visible()
    assert urlparse(page.url).path == "/admin/templates/new/details"
    _shot(page, f"1_2_{button}_after")
    assert templates_by_creator(BASE, admin[0]["user_id"]) == []


def test_US_template_wizard_1_3_name_length_boundary(admin):
    """US-template-wizard-1.3 (edge, admin): Given an 81-character name, When she clicks "Save", Then she sees "Name must be 80 characters or fewer". An 80-character name saves."""
    page = _new(admin, "1_3_before")
    _name(page).fill("a" * 81)
    expect(page.get_by_text("81 / 80")).to_be_visible()
    _btn(page, "Save").click()
    expect(page.get_by_text("Name must be 80 characters or fewer")).to_be_visible()
    _shot(page, "1_3_81")
    assert templates_by_creator(BASE, admin[0]["user_id"]) == []
    _name(page).fill("a" * 80)
    _btn(page, "Save").click()
    _saved(page)
    expect(page.get_by_text("Saved", exact=True)).to_be_visible()
    _shot(page, "1_3_80")
    assert [r[1] for r in templates_by_creator(BASE, admin[0]["user_id"])] == ["a" * 80]


def test_US_template_wizard_1_4_description_over_500_is_rejected(admin):
    """US-template-wizard-1.4 (failure, admin): Given a 501-character description, When she clicks "Save", Then she sees "Description must be 500 characters or fewer"."""
    page = _new(admin, "1_4_before")
    _name(page).fill("Garden Party")
    page.get_by_label("Description", exact=True).fill("d" * 501)
    expect(page.get_by_text("501 / 500")).to_be_visible()
    _btn(page, "Save").click()
    expect(page.get_by_text("Description must be 500 characters or fewer")).to_be_visible()
    _shot(page, "1_4_after")
    assert urlparse(page.url).path == "/admin/templates/new/details"
    assert templates_by_creator(BASE, admin[0]["user_id"]) == []


def test_US_template_wizard_1_5_next_creates_and_opens_wrapper(admin):
    """US-template-wizard-1.5 (happy, admin): Given a new Template named "Garden Party", When she clicks "Next" without saving, Then the Template is created and she lands on /admin/templates/<id>/wrapper."""
    page = _new(admin, "1_5_before")
    _name(page).fill("Garden Party")
    _btn(page, "Next").click()
    page.wait_for_url(re.compile(rf"/admin/templates/{UUID}/wrapper$"))
    page.wait_for_load_state("networkidle")
    _shot(page, "1_5_wrapper")
    rows = templates_by_creator(BASE, admin[0]["user_id"])
    assert [r[1:] for r in rows] == [("Garden Party", "draft")]
    assert str(rows[0][0]) == re.search(UUID, urlparse(page.url).path).group(0)


def test_US_template_wizard_2_6_unsaved_changes_warn_before_leaving(admin):
    """US-template-wizard-2.6 (edge, admin): Given unsaved changes, When Ada clicks the browser Back button or a nav link, Then she is warned before leaving.

    Back half only (the nav-link half is a BLOCKED stub below). The in-app "Leave this page?" guard is a router
    blocker, so it only fires on a router history move. Ada therefore reaches Details by router navigation (Next,
    then the wizard's Back) instead of a full document load, edits the name, and presses the browser Back button,
    which pops the router history to Wrapper. The alertdialog is asserted specifically.
    """
    page = _new(admin, "2_6_before")
    _name(page).fill("Unsaved Party")
    _btn(page, "Next").click()
    page.wait_for_url(re.compile(rf"/admin/templates/{UUID}/wrapper$"))
    _btn(page, "Back").click()
    page.wait_for_url(re.compile(rf"/admin/templates/{UUID}/details$"))
    details_path = urlparse(page.url).path
    _name(page).fill("Unsaved Party edited")
    page.evaluate("history.back()")  # not page.go_back(): it waits for a navigation that Stay cancels
    dialog = page.get_by_role("alertdialog", name="Leave this page?")
    expect(dialog).to_be_visible()
    _shot(page, "2_6_back_warned")
    dialog.get_by_role("button", name="Stay").click()
    expect(dialog).to_have_count(0)
    assert urlparse(page.url).path == details_path
    expect(_name(page)).to_have_value("Unsaved Party edited")
    assert [r[1] for r in templates_by_creator(BASE, admin[0]["user_id"])] == ["Unsaved Party"]


def test_US_template_wizard_2_6_nav_link_warns():
    """US-template-wizard-2.6, nav-link half (edge, admin): BLOCKED, the wizard has no nav link out of the Template yet."""
    pytest.skip("BLOCKED: US-template-wizard-2.6 nav link half: no nav link out of the wizard yet")


def test_template_wizard_task04_every_scenario_has_a_test():
    """Coverage: scenarios 1.1 to 1.5 and 2.6 each have a test in this file."""
    names = [n for n in globals() if n.startswith("test_US_template_wizard_")]
    for case in ["1_1", "1_2", "1_3", "1_4", "1_5", "2_6"]:
        assert any(n.startswith(f"test_US_template_wizard_{case}_") for n in names), case
