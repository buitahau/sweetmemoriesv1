"""US-template-wizard-2.1, 2.2, 2.4, 2.7 to 2.10, 4.6, 6.1 to 6.4 and the read-only mode (task 03, wizard shell and
routing: docs/tasks/template-wizard/03-wizard-shell-and-routing.md), one test per scenario.

Case list (ID, type, session, script). The step pages are placeholders until tasks 04 to 07, so scenarios that need a
form field (1.x, 2.3, 2.5, 2.6, 3.x), reorder (2.11) or Submit (5.x) are covered in test_template_wizard_task04_details.py (1.x, 2.6) or stay BLOCKED stubs in
test_template_wizard_task02_save.py, each naming the task it waits for.
    2.1  happy     admin  step indicator "Details, Wrapper, Block 1 · Hero, Block 2 · Gallery", Back disabled, Next and Save visible
    2.2  happy     admin  Next on Wrapper opens the first Block step
    2.4  edge      admin  Submit for review only on the last Block step; Next disabled with "This is the last step"
    2.7  happy     admin  keyboard: Back, Next and Save reachable with Tab and named
    2.8  failure   admin  unknown Template uuid gives not-found
    2.9  failure   admin  "not-a-uuid" gives not-found
    2.10 failure   admin  unknown Block uuid gives not-found
    4.6  edge      admin  no Blocks: Wrapper then Next shows "Add your first Block", Next disabled, no Submit for review
    6.1  failure   admin  stale revision: conflict message with Reload; stored Template keeps the other tab's change
    6.2  happy     admin  Reload after the conflict shows the 3 Blocks and Save works again
    6.3  failure   admin  Template submitted elsewhere: "in review" message with Reload, then read-only on reload
    6.4  happy     admin  two quick saves: both succeed, no conflict
    RO   security  admin  in review and approved Templates: Save disabled, Back and Next navigate only
Tab B's change is made straight in the database (helpers.modify_template), which is what the save function sees.
Needs the seed variables and `pnpm build && pnpm start` (e2e/README.md). Screenshots: e2e/template-wizard/screenshots.
Run: E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/template-wizard -rs
"""
import os
import pathlib
import re
import time
import uuid
from urllib.parse import urlparse

import pytest
from playwright.sync_api import expect

from helpers import SeedRefused, delete_seeded_templates, modify_template, seed_template, template_row

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
SHOTS = pathlib.Path(__file__).parent / "screenshots"
BLOCK_1 = "00000000-0000-4000-8000-000000000001"
BLOCK_2 = "00000000-0000-4000-8000-000000000002"
CONFLICT = "This template was changed elsewhere. Reload to get the latest version."
IN_REVIEW = "This template is in review and can no longer be edited"


def _shot(page, name):
    SHOTS.mkdir(exist_ok=True)
    page.screenshot(path=str(SHOTS / f"task03_{name}.png"), full_page=True)


def _path(page):
    return urlparse(page.url).path


def _btn(page, name):
    return page.get_by_role("button", name=name, exact=True)


@pytest.fixture
def admin(auth_configured, seed, browser_with):
    ada = seed(role="admin", name="Ada Admin")
    return ada, browser_with(ada)


@pytest.fixture
def templates(admin):
    """Factory: templates(name, **seed_template kwargs) -> id, owned by Ada and removed afterwards."""
    ada, _ = admin

    def make(name, **kwargs):
        try:
            return seed_template(BASE, ada["user_id"], f"{name} {uuid.uuid4().hex[:6]}", **kwargs)
        except SeedRefused as e:
            pytest.skip(f"BLOCKED: {e}")

    yield make
    delete_seeded_templates(BASE, [ada["user_id"]])


def _open(admin, path, shot):
    page = admin[1].new_page()
    page.goto(f"{BASE}{path}", wait_until="networkidle")
    _shot(page, shot)
    return page


def _garden(templates, **kwargs):
    """Draft with Blocks Hero and Gallery (the spec's data)."""
    tid = templates("Garden Party", block_count=2, **kwargs)
    modify_template(BASE, tid, rename_blocks=["Hero", "Gallery"])
    return tid


def test_US_template_wizard_2_1_step_indicator_and_bar_on_details(admin, templates):
    """US-template-wizard-2.1 (happy, admin): Given a saved draft with Blocks "Hero" and "Gallery", When Ada is on Details, Then the step indicator reads "Details, Wrapper, Block 1 · Hero, Block 2 · Gallery", Back is disabled, and Next and Save are visible."""
    tid = _garden(templates)
    page = _open(admin, f"/admin/templates/{tid}/details", "2_1_details")
    steps = page.get_by_role("navigation", name="Template steps").get_by_role("listitem")
    assert [t.strip() for t in steps.all_inner_texts()] == ["Details", "Wrapper", "Block 1 · Hero", "Block 2 · Gallery"]
    expect(page.get_by_role("link", name="Details")).to_have_attribute("aria-current", "step")
    expect(_btn(page, "Back")).to_be_disabled()
    expect(_btn(page, "Next")).to_be_enabled()
    expect(_btn(page, "Save")).to_be_enabled()


def test_US_template_wizard_2_2_next_on_wrapper_opens_first_block(admin, templates):
    """US-template-wizard-2.2 (happy, admin): Given Ada is on Wrapper, When she clicks "Next", Then the URL is /admin/templates/<id>/blocks/<heroBlockId> and only the Hero editor is on the page."""
    tid = _garden(templates)
    page = _open(admin, f"/admin/templates/{tid}/wrapper", "2_2_wrapper")
    _btn(page, "Next").click()
    page.wait_for_url(re.compile(rf"/admin/templates/{tid}/blocks/{BLOCK_1}$"))
    page.wait_for_load_state("networkidle")
    expect(page.get_by_role("heading", level=1)).to_have_text("Block 1 · Text")  # type label, not the name
    expect(page.get_by_label("Name", exact=True)).to_have_count(1)  # one Block editor
    expect(page.get_by_label("Name", exact=True)).to_have_value("Hero")
    expect(_btn(page, "Save")).to_be_enabled()  # the save from Next has finished
    _shot(page, "2_2_hero")  # taken once the body has settled
    expect(page.locator(f'[data-block-editor="{BLOCK_2}"]')).to_have_count(0)
    expect(page.get_by_role("link", name="Block 1 · Hero")).to_have_attribute("aria-current", "step")


def test_US_template_wizard_2_4_submit_only_on_last_block_step(admin, templates):
    """US-template-wizard-2.4 (edge, admin): Given Ada is on the last Block step of a draft, Then "Submit for review" is visible, and Next is visible but disabled with the description "This is the last step". Submit for review is absent on every other step."""
    tid = _garden(templates)
    base = f"/admin/templates/{tid}"
    for i, path in enumerate(["/details", "/wrapper", f"/blocks/{BLOCK_1}"]):
        page = _open(admin, base + path, f"2_4_step{i}")
        expect(_btn(page, "Submit for review")).to_have_count(0)
        expect(_btn(page, "Next")).to_be_enabled()
        expect(_btn(page, "Save")).to_be_visible()
        expect(_btn(page, "Back")).to_be_visible()
        if i > 0:
            expect(_btn(page, "Back")).to_be_enabled()
    page = _open(admin, f"{base}/blocks/00000000-0000-4000-8000-000000000002", "2_4_last")
    expect(_btn(page, "Back")).to_be_enabled()
    expect(_btn(page, "Save")).to_be_visible()
    expect(_btn(page, "Submit for review")).to_be_visible()
    expect(_btn(page, "Next")).to_be_visible()
    expect(_btn(page, "Next")).to_be_disabled()
    expect(_btn(page, "Next")).to_have_accessible_description("This is the last step")


def test_US_template_wizard_2_7_keyboard_reaches_back_next_save(admin, templates):
    """US-template-wizard-2.7 (happy, admin): Given keyboard-only use, When Ada tabs through a step, Then Back, Next and Save are reachable and have accessible names."""
    tid = _garden(templates)
    page = _open(admin, f"/admin/templates/{tid}/wrapper", "2_7_wrapper")
    targets = {name: _btn(page, name) for name in ("Back", "Next", "Save")}  # found by role and exact name
    reached = []
    for _ in range(25):
        page.keyboard.press("Tab")
        for name, loc in targets.items():
            if name not in reached and loc.evaluate("el => el === document.activeElement"):
                reached.append(name)
        if len(reached) == 3:
            break
    _shot(page, "2_7_focus")
    assert reached == ["Back", "Next", "Save"], reached


def _assert_not_found(admin, path, shot):
    page = _open(admin, path, shot)
    expect(page.get_by_role("heading", name="Page not found")).to_be_visible()
    expect(_btn(page, "Save")).to_have_count(0)


def test_US_template_wizard_2_8_unknown_template_id_is_404(admin):
    """US-template-wizard-2.8 (failure, admin): Given Ada opens /admin/templates/<random-unknown-uuid>/details, Then she sees the not-found page."""
    _assert_not_found(admin, "/admin/templates/7f3f0a52-1c3b-4a0e-9d6a-2b6f5c1d8e44/details", "2_8_not_found")


def test_US_template_wizard_2_9_malformed_template_id_is_404(admin):
    """US-template-wizard-2.9 (failure, admin): Given Ada opens /admin/templates/not-a-uuid/wrapper, Then she sees the not-found page."""
    _assert_not_found(admin, "/admin/templates/not-a-uuid/wrapper", "2_9_not_found")


def test_US_template_wizard_2_10_unknown_block_id_is_404(admin, templates):
    """US-template-wizard-2.10 (failure, admin): Given a Template with 2 Blocks, When Ada opens /admin/templates/<id>/blocks/<unknown-uuid>, Then she sees the not-found page."""
    tid = _garden(templates)
    page = _open(admin, f"/admin/templates/{tid}/blocks/7f3f0a52-1c3b-4a0e-9d6a-2b6f5c1d8e44", "2_10_not_found")
    expect(page.get_by_role("heading", name="Page not found")).to_be_visible()


def test_US_template_wizard_4_6_no_blocks_shows_add_first_block_step(admin, templates):
    """US-template-wizard-4.6 (edge, admin): Given no Blocks, When Ada clicks Next on Wrapper, Then she sees an "Add your first Block" step: Next is disabled, and Submit for review is not offered."""
    tid = templates("Empty", block_count=0)
    page = _open(admin, f"/admin/templates/{tid}/wrapper", "4_6_wrapper")
    _btn(page, "Next").click()
    page.wait_for_url(re.compile(rf"/admin/templates/{tid}/blocks$"))
    page.wait_for_load_state("networkidle")
    expect(page.get_by_role("heading", level=1)).to_have_text("Add your first Block")
    expect(_btn(page, "Back")).to_be_enabled()  # the save from Next has finished
    _shot(page, "4_6_empty")  # taken once the body has settled
    expect(_btn(page, "Next")).to_be_disabled()
    expect(_btn(page, "Back")).to_be_enabled()
    expect(_btn(page, "Save")).to_be_visible()
    expect(_btn(page, "Submit for review")).to_have_count(0)


def test_US_template_wizard_6_1_stale_save_shows_conflict_with_reload(admin, templates):
    """US-template-wizard-6.1 (failure, admin): Given a Template (2 Blocks) open in tab A, When another tab adds a Gallery Block and tab A saves, Then tab A shows "This template was changed elsewhere. Reload to get the latest version." with a Reload action, and the stored Template has 3 Blocks."""
    tid = _garden(templates)
    page = _open(admin, f"/admin/templates/{tid}/details", "6_1_open")
    seeded_name = template_row(BASE, tid)[0]
    other_revision = modify_template(BASE, tid, add_block_named="Extra Gallery")
    _btn(page, "Save").click()
    expect(page.get_by_role("alert")).to_contain_text(CONFLICT)
    expect(page.get_by_role("alert").get_by_role("button", name="Reload")).to_be_visible()
    _shot(page, "6_1_conflict")
    row = template_row(BASE, tid)
    assert len(row[3]["blocks"]) == 3
    # The failed save wrote nothing: the other tab's revision and the old name stand.
    # TODO(task 04): change the name in tab A before saving, so this proves the name was not overwritten.
    assert (row[0], row[1]) == (seeded_name, other_revision)


def test_US_template_wizard_6_2_reload_after_conflict_shows_latest_and_save_works(admin, templates):
    """US-template-wizard-6.2 (happy, admin): Given the conflict message in tab A, When Ada reloads, Then tab A shows 3 Blocks and Save works again."""
    tid = _garden(templates)
    page = _open(admin, f"/admin/templates/{tid}/details", "6_2_open")
    modify_template(BASE, tid, add_block_named="Extra Gallery")
    _btn(page, "Save").click()
    page.get_by_role("alert").get_by_role("button", name="Reload").click()
    page.wait_for_load_state("networkidle")
    steps = page.get_by_role("navigation", name="Template steps").get_by_role("listitem")
    expect(steps).to_have_count(5)
    expect(page.get_by_role("alert")).to_have_count(0)
    _btn(page, "Save").click()
    expect(page.get_by_role("status").filter(has_text="Saved")).to_be_visible()
    _shot(page, "6_2_saved")


def test_US_template_wizard_6_3_save_after_submit_elsewhere_says_in_review(admin, templates):
    """US-template-wizard-6.3 (failure, admin): Given another tab submitted the Template for review, When Ada clicks Save in tab A, Then she sees "This template is in review and can no longer be edited" with a Reload action; reloading shows the read-only state."""
    tid = _garden(templates)
    page = _open(admin, f"/admin/templates/{tid}/details", "6_3_open")
    modify_template(BASE, tid, status="in_review")
    _btn(page, "Save").click()
    expect(page.get_by_role("alert")).to_contain_text(IN_REVIEW)
    _shot(page, "6_3_in_review")
    page.get_by_role("alert").get_by_role("button", name="Reload").click()
    page.wait_for_load_state("networkidle")
    expect(_btn(page, "Save")).to_be_disabled()
    assert template_row(BASE, tid)[2] == "in_review"


def test_US_template_wizard_6_4_two_quick_saves_both_succeed(admin, templates):
    """US-template-wizard-6.4 (happy, admin): Given Ada saves twice in quick succession in one tab, Then both saves succeed, and no conflict is shown.

    UI level: Save is disabled while a save is in flight, so this checks serialized saves (each click waits for the
    previous one), not truly concurrent ones. The server-function variant is in test_template_wizard_task02_save.py.
    """
    tid = _garden(templates)
    page = _open(admin, f"/admin/templates/{tid}/details", "6_4_open")
    before = template_row(BASE, tid)[1]
    status = page.get_by_role("status").filter(has_text="Saved")
    _btn(page, "Save").click()
    expect(status).to_be_visible()
    _btn(page, "Save").click()
    # "Saved" from the first save may still be showing, so it proves nothing about the second save; the revision
    # poll below is what proves both saves went through.
    expect(_btn(page, "Save")).to_be_enabled()
    deadline = time.monotonic() + 15
    while template_row(BASE, tid)[1] < before + 2 and time.monotonic() < deadline:
        time.sleep(0.2)
    assert template_row(BASE, tid)[1] == before + 2
    expect(status).to_be_visible()
    expect(page.get_by_role("alert")).to_have_count(0)
    expect(page.get_by_text("changed elsewhere")).to_have_count(0)


@pytest.mark.parametrize("status", ["in_review", "approved"])
def test_US_template_wizard_read_only_for_locked_templates(admin, templates, status):
    """Task 03 read-only mode (security, admin): Given a Template that is in review or approved, When Ada opens it, Then Save is disabled, there is no Submit for review, and Back and Next still navigate."""
    tid = _garden(templates, status=status)
    revision = template_row(BASE, tid)[1]
    page = _open(admin, f"/admin/templates/{tid}/wrapper", f"ro_{status}")
    expect(_btn(page, "Save")).to_be_disabled()
    expect(_btn(page, "Submit for review")).to_have_count(0)
    _btn(page, "Next").click()
    page.wait_for_url(re.compile(rf"/admin/templates/{tid}/blocks/{BLOCK_1}$"))
    _btn(page, "Back").click()
    page.wait_for_url(re.compile(rf"/admin/templates/{tid}/wrapper$"))
    row = template_row(BASE, tid)
    assert (row[1], row[2]) == (revision, status)  # navigating wrote nothing
