"""Task 08 (docs/tasks/template-wizard/08-custom-block-fields-and-markup-editor.md): custom Block fields list and markup editor.

The feature spec has no user story for custom Block fields (spec gap, recorded as Q-tb-custom-block-stories in
docs/decisions/template-wizard-feature.md); these cases come from the task's checklist and Verification section and use
the ID `T08-<n>`. Remap them to story IDs once the stories exist.

Case list (ID, type, session, script).
    T08-1  happy     admin  fields and markup of a custom Block are saved and shown again after reload
    T08-2  edge      admin  removing a field is saved; the hint no longer lists its placeholder
    T08-3  happy     admin  hint lists {{name}} for text fields and {{name.url}} and {{name.alt}} for photo fields, and updates
    T08-4  failure   admin  duplicate field names: "Field names must be unique", nothing saved
    T08-5  failure   admin  field name `Title!`: pattern error, nothing saved
    T08-6  edge      admin  a Gallery Block shows no fields list and no markup editor
    T08-7  edge      admin  an in-review Template shows the fields and markup read-only (no Add/Remove field)
    COV    check     -      every case above has a test in this file
Needs the seed variables and `pnpm build && pnpm start` (e2e/README.md); skips as BLOCKED otherwise. Screenshots: e2e/template-wizard/screenshots.
Run (see e2e/README.md for the venv): E2E_BASE_URL=http://localhost:3000 pytest e2e/template-wizard/test_template_wizard_task08_custom_block_fields.py -rs
"""
import os
import re
import pathlib
import uuid

import pytest
from playwright.sync_api import expect

from helpers import SeedRefused, delete_seeded_templates, seed_template, set_custom_block_fields, template_row

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
SHOTS = pathlib.Path(__file__).parent / "screenshots"
BLOCK_1 = "00000000-0000-4000-8000-000000000001"


def _shot(page, name):
    SHOTS.mkdir(exist_ok=True)
    page.screenshot(path=str(SHOTS / f"task08_{name}.png"), full_page=True)


@pytest.fixture
def admin(auth_configured, seed, browser_with):
    ada = seed(role="admin", name="Ada Admin")
    yield ada, browser_with(ada)
    delete_seeded_templates(BASE, [ada["user_id"]])


def _open(admin, block_types, status="draft", fields=None):
    try:
        tid = seed_template(BASE, admin[0]["user_id"], f"Garden Party {uuid.uuid4().hex[:6]}",
                            status=status, block_types=block_types)
        if fields:
            set_custom_block_fields(BASE, tid, fields)
    except SeedRefused as e:
        pytest.skip(f"BLOCKED: {e}")
    page = admin[1].new_page()
    page.goto(f"{BASE}/admin/templates/{tid}/blocks/{BLOCK_1}", wait_until="networkidle")
    _step_bar(page, status)
    return tid, page


def _step_bar(page, status):
    """Wizard convention: Back, Next and Save on every step. The Block step is the last step (one Block per seeded Template):
    a draft offers "Submit for review" and a disabled Next; a Template in review has no Submit and a disabled Save."""
    for name in ("Back", "Next", "Save"):
        expect(page.get_by_role("button", name=name, exact=True)).to_be_visible()
    submit = page.get_by_role("button", name="Submit for review", exact=True)
    next_ = page.get_by_role("button", name="Next", exact=True)
    expect(next_).to_be_disabled()
    expect(next_).to_have_accessible_description("This is the last step")
    if status == "draft":
        expect(submit).to_be_visible()
    else:
        expect(submit).to_have_count(0)
        expect(page.get_by_role("button", name="Save", exact=True)).to_be_disabled()


def _assert_not_saved(page, tid, revision, block):
    """Nothing was saved: same revision and the whole Block equals the value captured before Save."""
    expect(page.get_by_text("Saved", exact=True)).to_have_count(0)
    row = template_row(BASE, tid)
    assert row[1] == revision, "revision changed: something was saved"
    assert _block(tid) == block, "Block changed: something was saved"


def _add_field(page, n, name, label, ftype):
    page.get_by_role("button", name="Add field").click()
    page.get_by_label(f"Field {n} name", exact=True).fill(name)
    page.get_by_label(f"Field {n} label", exact=True).fill(label)
    page.get_by_label(f"Field {n} type", exact=True).select_option(label={"text": "Text", "photo": "Photo"}[ftype])


def _save(page):
    page.get_by_role("button", name="Save", exact=True).click()


def _block(tid):
    return template_row(BASE, tid)[3]["blocks"][0]


def test_T08_1_fields_and_markup_persist(admin):
    """T08-1 (happy, admin): Given a custom Block, When Ada adds a text field and a photo field, enters markup and saves, Then both are shown again after a reload."""
    tid, page = _open(admin, ["custom"])
    _add_field(page, 1, "title", "Title", "text")
    _add_field(page, 2, "cover", "Cover photo", "photo")
    markup = '<h2>{{title}}</h2><img src="{{cover.url}}" alt="{{cover.alt}}">'
    page.get_by_label("Markup", exact=True).fill(markup)
    _save(page)
    expect(page.get_by_text("Saved", exact=True)).to_be_visible()
    _shot(page, "T08_1_saved")
    page.reload(wait_until="networkidle")
    expect(page.get_by_label("Field 1 name", exact=True)).to_have_value("title")
    expect(page.get_by_label("Field 1 label", exact=True)).to_have_value("Title")
    expect(page.get_by_label("Field 2 name", exact=True)).to_have_value("cover")
    expect(page.get_by_label("Field 2 type", exact=True)).to_have_value("photo")
    expect(page.get_by_label("Markup", exact=True)).to_have_value(markup)
    b = _block(tid)
    assert b["fields"] == [{"name": "title", "label": "Title", "type": "text"},
                           {"name": "cover", "label": "Cover photo", "type": "photo"}]
    assert b["markup"] == markup
    _shot(page, "T08_1_reloaded")


def test_T08_2_remove_field(admin):
    """T08-2 (edge, admin): Given two fields, When Ada removes Field 1 and saves, Then only the second remains, after reload too."""
    tid, page = _open(admin, ["custom"])
    _add_field(page, 1, "title", "Title", "text")
    _add_field(page, 2, "story", "Story", "text")
    _save(page)
    expect(page.get_by_text("Saved", exact=True)).to_be_visible()
    page.get_by_role("button", name="Remove field 1").click()
    expect(page.get_by_label("Field 2 name", exact=True)).to_have_count(0)
    expect(page.get_by_label("Field 1 name", exact=True)).to_have_value("story")
    expect(page.get_by_label("Markup", exact=True)).not_to_have_accessible_description(re.compile(r"\{\{title\}\}"))
    _save(page)
    expect(page.get_by_text("Saved", exact=True)).to_be_visible()
    page.reload(wait_until="networkidle")
    expect(page.get_by_label("Field 1 name", exact=True)).to_have_value("story")
    expect(page.get_by_label("Field 2 name", exact=True)).to_have_count(0)
    assert [f["name"] for f in _block(tid)["fields"]] == ["story"]
    _shot(page, "T08_2_removed")


def test_T08_3_hint_lists_placeholders_and_updates(admin):
    """T08-3 (happy, admin): the markup hint lists {{name}} for text and {{name.url}}, {{name.alt}} for photo, and follows edits."""
    _, page = _open(admin, ["custom"])
    hint = page.get_by_label("Markup", exact=True)
    expect(hint).to_have_accessible_description(re.compile(re.escape("Add a named field to get its placeholder.")))
    _add_field(page, 1, "title", "Title", "text")
    expect(hint).to_have_accessible_description(re.compile(re.escape("{{title}}")))
    expect(hint).to_have_accessible_description(re.compile(re.escape("in element text only")))
    expect(hint).not_to_have_accessible_description(re.compile(re.escape("{{title.url}}")))
    page.get_by_label("Field 1 type", exact=True).select_option(label="Photo")
    expect(hint).to_have_accessible_description(re.compile(re.escape("{{title.url}}")))
    expect(hint).to_have_accessible_description(re.compile(re.escape("{{title.alt}}")))
    expect(hint).not_to_have_accessible_description(re.compile(re.escape("{{title}}")))
    page.get_by_label("Field 1 name", exact=True).fill("cover")
    expect(hint).to_have_accessible_description(re.compile(re.escape("{{cover.url}}")))
    expect(hint).not_to_have_accessible_description(re.compile(re.escape("{{title.url}}")))
    _shot(page, "T08_3_hint")


def test_T08_4_duplicate_field_names_rejected(admin):
    """T08-4 (failure, admin): Given two fields named "title", When Ada saves, Then "Field names must be unique" is shown and nothing is saved."""
    tid, page = _open(admin, ["custom"])
    revision, block = template_row(BASE, tid)[1], _block(tid)
    _add_field(page, 1, "title", "Title", "text")
    _add_field(page, 2, "title", "Other", "text")
    _save(page)
    expect(page.get_by_text("Field names must be unique")).to_be_visible()
    _shot(page, "T08_4_duplicate")
    _assert_not_saved(page, tid, revision, block)


def test_T08_5_invalid_field_name_rejected(admin):
    """T08-5 (failure, admin): Given a field named "Title!", When Ada saves, Then the name pattern error is shown and nothing is saved."""
    tid, page = _open(admin, ["custom"])
    revision, block = template_row(BASE, tid)[1], _block(tid)
    _add_field(page, 1, "Title!", "Title", "text")
    _save(page)
    expect(page.get_by_text("Field name must start with a lowercase letter, use only letters and digits, and be at most 40 characters")).to_be_visible()
    expect(page.get_by_label("Field 1 name", exact=True)).to_have_attribute("aria-invalid", "true")
    _shot(page, "T08_5_pattern")
    _assert_not_saved(page, tid, revision, block)


def test_T08_6_hidden_for_built_in_block(admin):
    """T08-6 (edge, admin): Given a Gallery Block, Then there is no Fields list, no Markup editor and no Add field button."""
    _, page = _open(admin, ["gallery"])
    expect(page.get_by_label("Name", exact=True)).to_be_visible()
    expect(page.get_by_role("group", name="Fields", exact=True)).to_have_count(0)
    expect(page.get_by_role("button", name="Add field")).to_have_count(0)
    expect(page.get_by_label("Markup", exact=True)).to_have_count(0)
    expect(page.get_by_text("Placeholders you can use")).to_have_count(0)
    _shot(page, "T08_6_gallery")


def test_T08_7_read_only_in_review(admin):
    """T08-7 (edge, admin): Given a Template in review with a field, Then the browser controls for the custom Block's fields and markup are read-only. The server refusing such a save is covered by the task 02 and 03 suites."""
    fields = [{"name": "title", "label": "Title", "type": "text"}]
    tid, page = _open(admin, ["custom"], status="in_review", fields=fields)
    before = template_row(BASE, tid)
    expect(page.get_by_label("Markup", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Add field")).to_have_count(0)
    expect(page.get_by_role("button", name="Remove field 1")).to_have_count(0)
    expect(page.get_by_label("Field 1 name", exact=True)).to_have_value("title")
    expect(page.get_by_label("Field 1 name", exact=True)).to_have_js_property("readOnly", True)
    expect(page.get_by_label("Field 1 label", exact=True)).to_have_js_property("readOnly", True)
    expect(page.get_by_label("Field 1 type", exact=True)).to_be_disabled()
    expect(page.get_by_label("Markup", exact=True)).to_have_js_property("readOnly", True)
    _shot(page, "T08_7_read_only")
    after = template_row(BASE, tid)
    assert (after[1], after[3]) == (before[1], before[3]), "stored definition changed"


def test_template_wizard_task08_every_case_has_a_test():
    """Coverage: every case in the module docstring has a test."""
    names = [n for n in globals() if n.startswith("test_T08_")]
    ids = sorted({int(n) for n in re.findall(r"T08-(\d+)  ", __doc__)})
    assert ids, "no case IDs parsed from the docstring"
    for i in ids:
        assert any(n.startswith(f"test_T08_{i}_") for n in names), f"T08-{i} missing"
