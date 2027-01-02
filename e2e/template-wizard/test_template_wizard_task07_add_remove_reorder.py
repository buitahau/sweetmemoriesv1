"""US-template-wizard-4 (task 07, add, remove and reorder Blocks: docs/tasks/template-wizard/07-add-remove-reorder-blocks.md), one test per scenario.

Case list (ID, type, session, script).
    4.1  happy  admin  Add Block > Gallery saves the draft and opens "Block 1 · Gallery"
    4.2  happy  admin  Move up on Gallery saves the order: [Hero, Gallery, Text] after reload, URL keeps the Block id
    2.11 edge   admin  Move down on the open Hero, reload: same URL shows "Block 2 · Hero"
    4.3  happy  admin  Remove Text and confirm: saved, only Hero remains, step indicator updates
    4.3b edge   admin  Remove then Cancel: nothing changes, nothing saved
    4.5  edge   admin  20 Blocks: Add Block disabled with "A template can have up to 20 blocks"
    4.6  edge   admin  No Blocks, Next on Wrapper: "Add your first Block" step, Next disabled, no Submit for review
    COV  check  -      every task 07 scenario above has a test in this file
Scenarios 4.4 is covered in test_template_wizard_task06_block_step.py. Spec gap: no permission case for 4 (non-admin access is covered by admin-access).
Needs the seed variables and `pnpm build && pnpm start` (e2e/README.md); skips as BLOCKED otherwise. Screenshots: e2e/template-wizard/screenshots.
Run: E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/template-wizard/test_template_wizard_task07_add_remove_reorder.py -rs
"""
import os
import pathlib
import re
import uuid

import pytest
from playwright.sync_api import expect

from helpers import SeedRefused, delete_seeded_templates, modify_template, seed_template, template_row

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
SHOTS = pathlib.Path(__file__).parent / "screenshots"


def _bid(n):
    return f"00000000-0000-4000-8000-{n:012d}"


def _shot(page, name):
    SHOTS.mkdir(exist_ok=True)
    page.screenshot(path=str(SHOTS / f"task07_{name}.png"), full_page=True)


@pytest.fixture
def admin(auth_configured, seed, browser_with):
    ada = seed(role="admin", name="Ada Admin")
    yield ada, browser_with(ada)
    delete_seeded_templates(BASE, [ada["user_id"]])


def _template(admin, block_count, names=None):
    try:
        tid = seed_template(BASE, admin[0]["user_id"], f"Garden Party {uuid.uuid4().hex[:6]}", block_count=block_count)
    except SeedRefused as e:
        pytest.skip(f"BLOCKED: {e}")
    if names:
        modify_template(BASE, tid, rename_blocks=names)
    return tid


def _stored_names(tid):
    return [b["name"] for b in template_row(BASE, tid)[3]["blocks"]]


def _step(page, label):
    return page.get_by_role("navigation", name="Template steps").get_by_role("link", name=label, exact=True)


def test_US_template_wizard_4_1_add_block_gallery_saves_and_opens_step(admin):
    """US-template-wizard-4.1 (happy, admin): Given a draft with no Blocks, When Ada clicks "Add Block" and picks "Gallery", Then the draft is saved with the new Block, and the step "Block 1 · Gallery" opens."""
    tid = _template(admin, 0)
    page = admin[1].new_page()
    page.goto(f"{BASE}/admin/templates/{tid}/blocks", wait_until="networkidle")
    expect(page.get_by_role("heading", name="Add your first Block")).to_be_visible()
    page.get_by_role("button", name="Add Block", exact=True).click()
    dialog = page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    _shot(page, "4_1_picker")
    dialog.get_by_role("button", name=re.compile(r"^Gallery")).click()
    expect(_step(page, "Block 1 · Gallery")).to_have_attribute("aria-current", "step")
    expect(page).to_have_url(re.compile(rf"/admin/templates/{tid}/blocks/[0-9a-f-]{{36}}$"))
    _shot(page, "4_1_opened")
    blocks = template_row(BASE, tid)[3]["blocks"]
    assert [(b["type"], b["name"]) for b in blocks] == [("gallery", "Gallery")]


def test_US_template_wizard_4_2_move_up_saves_order_and_keeps_url(admin):
    """US-template-wizard-4.2 (happy, admin): Given Blocks [Hero, Text, Gallery], When Ada clicks "Move up" on Gallery, Then the order is saved, and after a reload it is [Hero, Gallery, Text]."""
    tid = _template(admin, 3, ["Hero", "Text", "Gallery"])
    page = admin[1].new_page()
    url = f"{BASE}/admin/templates/{tid}/blocks/{_bid(3)}"
    page.goto(url, wait_until="networkidle")
    page.get_by_role("button", name="Move up", exact=True).click()
    expect(_step(page, "Block 2 · Gallery")).to_have_attribute("aria-current", "step")
    assert page.url == url  # the URL keeps the Block id after the reorder
    _shot(page, "4_2_moved")
    assert _stored_names(tid) == ["Hero", "Gallery", "Text"]
    page.reload(wait_until="networkidle")
    for i, label in enumerate(["Block 1 · Hero", "Block 2 · Gallery", "Block 3 · Text"]):
        expect(_step(page, label)).to_be_visible()
    expect(_step(page, "Block 2 · Gallery")).to_have_attribute("aria-current", "step")
    _shot(page, "4_2_reloaded")


def test_US_template_wizard_2_11_reorder_keeps_open_block_url_after_reload(admin):
    """US-template-wizard-2.11 (edge, admin): Given Ada is on the Hero step and moves Hero below Gallery, When she reloads the page, Then the same URL still shows the Hero editor, now labelled "Block 2 · Hero"."""
    tid = _template(admin, 3, ["Hero", "Gallery", "Text"])
    page = admin[1].new_page()
    url = f"{BASE}/admin/templates/{tid}/blocks/{_bid(1)}"
    page.goto(url, wait_until="networkidle")
    page.get_by_role("button", name="Move down", exact=True).click()
    expect(_step(page, "Block 2 · Hero")).to_have_attribute("aria-current", "step")
    _shot(page, "2_11_moved")
    assert _stored_names(tid) == ["Gallery", "Hero", "Text"]
    page.reload(wait_until="networkidle")
    assert page.url == url
    expect(_step(page, "Block 2 · Hero")).to_have_attribute("aria-current", "step")
    _shot(page, "2_11_reloaded")


def test_US_template_wizard_4_3_remove_block_confirmed(admin):
    """US-template-wizard-4.3 (happy, admin): Given Blocks [Hero, Text], When Ada removes Text and confirms, Then the removal is saved, only Hero remains, and the step indicator updates."""
    tid = _template(admin, 2, ["Hero", "Text"])
    page = admin[1].new_page()
    page.goto(f"{BASE}/admin/templates/{tid}/blocks/{_bid(2)}", wait_until="networkidle")
    page.get_by_role("button", name="Remove Block", exact=True).click()
    dialog = page.get_by_role("alertdialog")
    expect(dialog).to_be_visible()
    _shot(page, "4_3_confirm")
    dialog.get_by_role("button", name="Remove", exact=True).click()
    expect(_step(page, "Block 2 · Text")).to_have_count(0)
    expect(_step(page, "Block 1 · Hero")).to_be_visible()
    _shot(page, "4_3_removed")
    assert _stored_names(tid) == ["Hero"]


def test_US_template_wizard_4_3b_remove_block_cancelled(admin):
    """US-template-wizard-4.3 (edge, admin): Given Blocks [Hero, Text], When Ada starts removing Text and cancels, Then nothing changes."""
    tid = _template(admin, 2, ["Hero", "Text"])
    before = template_row(BASE, tid)[3]
    page = admin[1].new_page()
    page.goto(f"{BASE}/admin/templates/{tid}/blocks/{_bid(2)}", wait_until="networkidle")
    page.get_by_role("button", name="Remove Block", exact=True).click()
    page.get_by_role("alertdialog").get_by_role("button", name="Cancel", exact=True).click()
    expect(page.get_by_role("alertdialog")).to_have_count(0)
    expect(_step(page, "Block 2 · Text")).to_be_visible()
    _shot(page, "4_3b_cancelled")
    assert template_row(BASE, tid)[3] == before


def test_US_template_wizard_4_5_add_block_disabled_at_20(admin):
    """US-template-wizard-4.5 (edge, admin): Given 20 Blocks, Then "Add Block" is disabled with "A template can have up to 20 blocks"."""
    tid = _template(admin, 20)
    page = admin[1].new_page()
    page.goto(f"{BASE}/admin/templates/{tid}/blocks/{_bid(1)}", wait_until="networkidle")
    expect(page.get_by_role("button", name="Add Block", exact=True)).to_be_disabled()
    expect(page.get_by_text("A template can have up to 20 blocks")).to_be_visible()
    _shot(page, "4_5_limit")


def test_US_template_wizard_4_6_no_blocks_shows_add_first_block_step(admin):
    """US-template-wizard-4.6 (edge, admin): Given no Blocks, When Ada clicks Next on Wrapper, Then she sees an "Add your first Block" step: Next is disabled, and Submit for review is not offered."""
    tid = _template(admin, 0)
    page = admin[1].new_page()
    page.goto(f"{BASE}/admin/templates/{tid}/wrapper", wait_until="networkidle")
    page.get_by_role("button", name="Next", exact=True).click()
    expect(page.get_by_role("heading", name="Add your first Block")).to_be_visible()
    expect(page.get_by_role("button", name="Next", exact=True)).to_be_disabled()
    expect(page.get_by_role("button", name="Submit for review")).to_have_count(0)
    expect(page.get_by_role("button", name="Back", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Save", exact=True)).to_be_visible()
    _shot(page, "4_6_empty")


def test_template_wizard_task07_every_scenario_has_a_test():
    """Coverage: scenarios 2.11, 4.1, 4.2, 4.3, 4.5 and 4.6 have a test here; 4.4 lives in the task 06 file."""
    names = [n for n in globals() if n.startswith("test_US_template_wizard_")]
    for n in ("2_11", "4_1", "4_2", "4_3_", "4_3b", "4_5", "4_6"):
        assert any(x.startswith(f"test_US_template_wizard_{n}") for x in names), n
    t6 = (pathlib.Path(__file__).parent / "test_template_wizard_task06_block_step.py").read_text()
    assert "def test_US_template_wizard_4_4_" in t6
