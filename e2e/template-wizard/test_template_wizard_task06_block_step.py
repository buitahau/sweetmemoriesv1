"""US-template-wizard-4.4 (task 06, Block step: docs/tasks/template-wizard/06-block-step-name-classes-css-script.md), one test per scenario.

Case list (ID, type, session, script).
    4.4  happy  admin  Block 1 name, classes, CSS and script saved: persist for Block 1, Block 2 unchanged
    COV  check  -      every scenario above has a test in this file
Scenarios 2.2 (Next opens the first Block, only its editor) and 2.10 are already in test_template_wizard_task03_shell.py.
Needs the seed variables and `pnpm build && pnpm start` (e2e/README.md); skips as BLOCKED otherwise. Screenshots: e2e/template-wizard/screenshots.
Run: E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/template-wizard/test_template_wizard_task06_block_step.py -rs
"""
import os
import pathlib
import uuid

import pytest
from playwright.sync_api import expect

from helpers import SeedRefused, delete_seeded_templates, seed_template, template_row

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
SHOTS = pathlib.Path(__file__).parent / "screenshots"
BLOCK_1 = "00000000-0000-4000-8000-000000000001"
BLOCK_2 = "00000000-0000-4000-8000-000000000002"


def _shot(page, name):
    SHOTS.mkdir(exist_ok=True)
    page.screenshot(path=str(SHOTS / f"task06_{name}.png"), full_page=True)


@pytest.fixture
def admin(auth_configured, seed, browser_with):
    ada = seed(role="admin", name="Ada Admin")
    yield ada, browser_with(ada)
    delete_seeded_templates(BASE, [ada["user_id"]])


def test_US_template_wizard_4_4_block_fields_persist_for_block_1_only(admin):
    """US-template-wizard-4.4 (happy, admin): Given Block 1, When Ada sets name "Intro", classes `rounded`, CSS `p { margin: 0 }` and script `root.dataset.ready = "1"` and saves, Then they persist for Block 1, and Block 2 is unchanged."""
    try:
        tid = seed_template(BASE, admin[0]["user_id"], f"Garden Party {uuid.uuid4().hex[:6]}", block_count=2)
    except SeedRefused as e:
        pytest.skip(f"BLOCKED: {e}")
    page = admin[1].new_page()
    page.goto(f"{BASE}/admin/templates/{tid}/blocks/{BLOCK_1}", wait_until="networkidle")
    name = page.get_by_label("Name", exact=True)
    name.fill("Intro")
    page.get_by_label("Classes", exact=True).fill("rounded")
    page.get_by_label("CSS", exact=True).fill("p { margin: 0 }")
    page.get_by_label("Script", exact=True).fill('root.dataset.ready = "1"')
    page.get_by_role("button", name="Save", exact=True).click()
    expect(page.get_by_text("Saved", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Save", exact=True)).to_be_enabled()
    expect(page.get_by_role("button", name="Back", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Next", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Submit for review")).to_have_count(0)  # Block 1 is not the last step
    expect(page.get_by_role("link", name="Block 1 · Intro")).to_have_attribute("aria-current", "step")
    _shot(page, "4_4_saved")

    page.goto(f"{BASE}/admin/templates/{tid}/blocks/{BLOCK_1}", wait_until="networkidle")
    expect(page.get_by_label("Name", exact=True)).to_have_value("Intro")
    expect(page.get_by_label("Classes", exact=True)).to_have_value("rounded")
    expect(page.get_by_label("CSS", exact=True)).to_have_value("p { margin: 0 }")
    expect(page.get_by_label("Script", exact=True)).to_have_value('root.dataset.ready = "1"')
    _shot(page, "4_4_block1_reopened")

    blocks = template_row(BASE, tid)[3]["blocks"]
    b1 = next(b for b in blocks if b["id"] == BLOCK_1)
    b2 = next(b for b in blocks if b["id"] == BLOCK_2)
    assert (b1["name"], b1["classes"], b1["css"], b1["script"]) == (
        "Intro", "rounded", "p { margin: 0 }", 'root.dataset.ready = "1"')
    assert (b2["name"], b2["classes"], b2["css"], b2["script"]) == ("Block 2", "", "", "")

    page.goto(f"{BASE}/admin/templates/{tid}/blocks/{BLOCK_2}", wait_until="networkidle")
    expect(page.get_by_label("Name", exact=True)).to_have_value("Block 2")
    expect(page.get_by_label("Classes", exact=True)).to_have_value("")
    expect(page.get_by_label("CSS", exact=True)).to_have_value("")
    expect(page.get_by_label("Script", exact=True)).to_have_value("")
    _shot(page, "4_4_block2_unchanged")


def test_template_wizard_task06_every_scenario_has_a_test():
    """Coverage: scenario 4.4 has a test in this file."""
    names = [n for n in globals() if n.startswith("test_US_template_wizard_")]
    assert any(n.startswith("test_US_template_wizard_4_4_") for n in names)
    shell = (pathlib.Path(__file__).parent / "test_template_wizard_task03_shell.py").read_text()
    for prefix in ("test_US_template_wizard_2_2_", "test_US_template_wizard_2_10_"):
        assert f"def {prefix}" in shell, f"{prefix}* missing from task 03 file"
