"""US-template-list-1.1 to 2.5 (docs/features/template-list.md), one test per scenario (task 05).

Templates come from helpers.seed_template (same local-only guard as the session seeding). Signed-in scenarios skip
as BLOCKED without the seed variables (e2e/README.md). The wizard Details page (template-wizard 04) does not exist
yet, so the 2.x scenarios check the list side (the link the row renders, the destination URL) and skip as BLOCKED
once they reach a wizard page that is not there.

Case list (ID, type, session, script):
    1.1  happy     admin  list order, name, status badge, Block count, updated date
    1.2  edge      admin  empty state "No templates yet" and "New template" button (BLOCKED if Templates exist)
    1.3  security  admin  another Admin's Template listed, no Admin email or User id on the page
    1.4  security  admin  hostile Template name shown as literal text, no script runs
    2.1  happy     admin  "New template" opens /admin/templates/new/details with an empty name
    2.2  happy     admin  "Edit" on a draft opens Details with the name filled in
    2.3  security  admin  approved: "View" is read-only, Save disabled, no Submit for review, notice
    2.4  security  admin  in review: "View" is read-only with the notice "This template is in review"
    2.5  edge      admin  rejected: row shows "Edit" and opens editable
Coverage gaps: no failure path for the list failing to load (spec does not define it); no non-admin case here
(covered by e2e/admin-access).

Run: E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/template-list -rs
Screenshots go to e2e/template-list/screenshots (git-ignored by e2e/*/screenshots/).
"""
import os
import pathlib
import re
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

import pytest
from playwright.sync_api import expect

from helpers import SeedRefused, _now, count_templates, delete_seeded_templates, seed_template

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
SHOTS = pathlib.Path(__file__).parent / "screenshots"
WIZARD_BLOCKED = "BLOCKED: the wizard Details page (template-wizard 04) does not exist yet"


def _shot(page, name):
    SHOTS.mkdir(exist_ok=True)
    page.screenshot(path=str(SHOTS / f"{name}.png"), full_page=True)


@pytest.fixture
def admin(auth_configured, seed, browser_with):
    """Ada, a seeded admin, and a browser context signed in as her."""
    ada = seed(role="admin", name="Ada Admin")
    return ada, browser_with(ada)


@pytest.fixture
def templates(admin):
    """Factory: templates(name, status=..., ...) seeds a Template owned by `owner` (default Ada); cleaned up before the Users."""
    ada, _ = admin
    owners = [ada["user_id"]]

    def make(name, owner=None, **kwargs):
        owner = owner or ada["user_id"]
        if owner not in owners:
            owners.append(owner)
        try:
            return seed_template(BASE, owner, name, **kwargs)
        except SeedRefused as e:
            pytest.skip(f"BLOCKED: {e}")

    yield make
    delete_seeded_templates(BASE, owners)


def _open_list(ctx, shot):
    page = ctx.new_page()
    page.goto(f"{BASE}/admin/templates", wait_until="networkidle")
    _shot(page, shot)
    return page


def _row(page, name):
    return page.get_by_role("row").filter(has=page.get_by_role("rowheader", name=name, exact=True))


def _skip_if_wizard_missing(page):
    if page.get_by_role("heading", name="Page not found").count():
        pytest.skip(WIZARD_BLOCKED)


def test_US_template_list_1_1_admin_sees_all_templates_newest_first(admin, templates):
    """US-template-list-1.1 (happy, admin): Given "Garden Party" (draft, 3 Blocks, updated today) and "First Day" (approved, 5 Blocks, updated yesterday), When Ada opens /admin/templates, Then Garden Party is first and First Day second, each with name, status badge (Draft, Approved), Block count and last updated date."""
    tag = uuid.uuid4().hex[:6]
    garden, first = f"Garden Party {tag}", f"First Day {tag}"
    today = _now()
    yesterday = today - timedelta(days=1)
    templates(first, status="approved", block_count=5, updated_at=yesterday)
    templates(garden, status="draft", block_count=3, updated_at=today)
    page = _open_list(admin[1], "1_1_list")

    expect(page.get_by_role("heading", name="Templates", level=1)).to_be_visible()
    names = [t.strip() for t in page.get_by_role("rowheader").all_inner_texts()]
    assert garden in names and first in names, names
    assert names.index(garden) < names.index(first), names

    def check(name, badge, blocks, when):
        row = _row(page, name)
        expect(row).to_have_count(1)
        expect(row.get_by_text(badge, exact=True)).to_be_visible()
        expect(row.get_by_role("cell", name=str(blocks), exact=True)).to_be_visible()
        # Locale-free: the visible text is non-empty and the <time datetime> is the seeded instant
        # (ICU month abbreviations such as "Sept" differ from Python's %b).
        expect(row.locator("time")).not_to_have_text(re.compile(r"^\s*$"))
        stamp = datetime.fromisoformat(row.locator("time").get_attribute("datetime").replace("Z", "+00:00"))
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=timezone.utc)
        ref = when if when.tzinfo else when.replace(tzinfo=timezone.utc)
        assert abs((stamp - ref).total_seconds()) < 60

    check(garden, "Draft", 3, today)
    check(first, "Approved", 5, yesterday)


def test_US_template_list_1_2_empty_state(admin):
    """US-template-list-1.2 (edge, admin): Given no Templates, When Ada opens the list, Then she sees "No templates yet" and a "New template" button."""
    if count_templates(BASE) != 0:
        pytest.skip("BLOCKED: the seed database already holds Templates; the empty state needs a database with none")
    page = _open_list(admin[1], "1_2_empty")
    expect(page.get_by_text("No templates yet")).to_be_visible()
    expect(page.get_by_role("link", name="New template")).to_have_count(1)
    expect(page.get_by_role("table")).to_have_count(0)


def test_US_template_list_1_3_other_admins_template_without_identity(admin, templates, seed):
    """US-template-list-1.3 (security, admin): Given a Template created by Admin Bob, When Ada opens the list, Then it is listed and no Admin email or User id appears on the page."""
    bob = seed(role="admin")
    name = f"Bob's Template {uuid.uuid4().hex[:6]}"
    templates(name, owner=bob["user_id"])
    page = _open_list(admin[1], "1_3_other_admin")
    expect(_row(page, name)).to_have_count(1)
    html = page.content()
    for secret in (bob["email"], bob["user_id"], admin[0]["email"], admin[0]["user_id"]):
        assert secret not in html, f"{secret!r} leaked into the list page"


def test_US_template_list_1_4_hostile_name_is_escaped(admin, templates):
    """US-template-list-1.4 (security, admin): Given a Template named `<img src=x onerror=alert(1)>`, When the list renders, Then the name shows as literal text and no script runs."""
    hostile = "<img src=x onerror=alert(1)>"
    templates(hostile)
    ctx = admin[1]
    page = ctx.new_page()
    dialogs = []
    page_errors = []
    page.on("pageerror", lambda e: page_errors.append(str(e)))
    page.on("dialog", lambda d: (dialogs.append(d.message), d.dismiss()))
    page.goto(f"{BASE}/admin/templates", wait_until="networkidle")
    # Grace period after networkidle so an onerror handler from the injected <img> has time to fire.
    page.wait_for_timeout(500)
    _shot(page, "1_4_hostile_name")
    expect(page.get_by_role("rowheader", name=hostile, exact=True)).to_be_visible()
    expect(page.locator("main img")).to_have_count(0)
    assert dialogs == []
    assert page_errors == []


def test_US_template_list_2_1_new_template_opens_empty_details(admin, templates):
    """US-template-list-2.1 (happy, admin): Given Ada is on the list, When she clicks "New template", Then she is on /admin/templates/new/details with an empty name field."""
    templates(f"Anchor {uuid.uuid4().hex[:6]}")
    page = _open_list(admin[1], "2_1_list")
    page.get_by_role("link", name="New template").click()
    page.wait_for_load_state("networkidle")
    assert urlparse(page.url).path == "/admin/templates/new/details"
    _shot(page, "2_1_new_details")
    _skip_if_wizard_missing(page)
    expect(page.get_by_label("Name")).to_have_value("")


def test_US_template_list_2_2_edit_draft_opens_details_filled(admin, templates):
    """US-template-list-2.2 (happy, admin): Given "Garden Party" is a draft, When Ada clicks "Edit", Then she is on its Details step with "Garden Party" filled in."""
    name = f"Garden Party {uuid.uuid4().hex[:6]}"
    template_id = templates(name, status="draft", block_count=3)
    page = _open_list(admin[1], "2_2_list")
    page.get_by_role("link", name=f"Edit {name}").click()
    page.wait_for_load_state("networkidle")
    assert urlparse(page.url).path == f"/admin/templates/{template_id}/details"
    _shot(page, "2_2_details")
    _skip_if_wizard_missing(page)
    expect(page.get_by_label("Name")).to_have_value(name)


def test_US_template_list_2_3_view_approved_is_read_only(admin, templates):
    """US-template-list-2.3 (security, admin): Given "First Day" is approved, When Ada clicks "View", Then Save is disabled, there is no Submit for review, and the notice reads "This template is approved and cannot be edited"."""
    name = f"First Day {uuid.uuid4().hex[:6]}"
    template_id = templates(name, status="approved", block_count=5)
    page = _open_list(admin[1], "2_3_list")
    expect(_row(page, name).get_by_role("link", name="Edit")).to_have_count(0)
    page.get_by_role("link", name=f"View {name}").click()
    page.wait_for_load_state("networkidle")
    assert urlparse(page.url).path == f"/admin/templates/{template_id}/details"
    _shot(page, "2_3_view_approved")
    _skip_if_wizard_missing(page)
    expect(page.get_by_text("This template is approved and cannot be edited")).to_be_visible()
    expect(page.get_by_role("button", name="Save")).to_be_disabled()
    expect(page.get_by_role("button", name="Submit for review")).to_have_count(0)


def test_US_template_list_2_4_view_in_review_is_read_only(admin, templates):
    """US-template-list-2.4 (security, admin): Given a Template in review, When Ada clicks "View", Then the wizard is read-only with the notice "This template is in review"."""
    name = f"In Review {uuid.uuid4().hex[:6]}"
    template_id = templates(name, status="in_review", block_count=2)
    page = _open_list(admin[1], "2_4_list")
    expect(_row(page, name).get_by_role("link", name="Edit")).to_have_count(0)
    page.get_by_role("link", name=f"View {name}").click()
    page.wait_for_load_state("networkidle")
    assert urlparse(page.url).path == f"/admin/templates/{template_id}/details"
    _shot(page, "2_4_view_in_review")
    _skip_if_wizard_missing(page)
    expect(page.get_by_text("This template is in review")).to_be_visible()
    expect(page.get_by_role("button", name="Save")).to_be_disabled()
    expect(page.get_by_role("button", name="Submit for review")).to_have_count(0)


def test_US_template_list_2_5_rejected_template_is_editable(admin, templates):
    """US-template-list-2.5 (edge, admin): Given a rejected Template, Then its row shows "Edit" and it opens editable."""
    name = f"Rejected {uuid.uuid4().hex[:6]}"
    template_id = templates(name, status="rejected", block_count=1)
    page = _open_list(admin[1], "2_5_list")
    row = _row(page, name)
    expect(row.get_by_text("Rejected", exact=True)).to_be_visible()
    expect(row.get_by_role("link", name="View")).to_have_count(0)
    row.get_by_role("link", name=f"Edit {name}").click()
    page.wait_for_load_state("networkidle")
    assert urlparse(page.url).path == f"/admin/templates/{template_id}/details"
    _shot(page, "2_5_rejected_details")
    _skip_if_wizard_missing(page)
    expect(page.get_by_label("Name")).to_have_value(name)
    expect(page.get_by_role("button", name="Save")).to_be_enabled()


def test_every_spec_scenario_has_a_test():
    """Coverage: each numbered scenario of US-template-list-1 and -2 in the spec has a test named after its ID."""
    root = pathlib.Path(__file__).resolve().parents[2]
    spec = (root / "docs/features/template-list.md").read_text()
    expected = set()
    for story in re.split(r"\*\*US-template-list-", spec)[1:]:
        m_id = re.match(r"(\d+):", story)
        assert m_id, f"cannot read the story number from {story[:30]!r}"
        n = m_id.group(1)
        block = story.split("## ")[0]
        count = len(re.findall(r"^  \d+\. Given", block, re.M))
        expected |= {f"test_US_template_list_{n}_{m}_" for m in range(1, count + 1)}
    assert expected, "no scenarios parsed from docs/features/template-list.md"
    src = pathlib.Path(__file__).read_text()
    for prefix in expected:
        assert f"def {prefix}" in src, prefix
