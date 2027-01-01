"""US-template-wizard-5.5, 6.1, 6.3, 6.4 (docs/features/template-wizard.md), server side, for task 02
(docs/tasks/template-wizard/02-save-draft-server-function-with-revision-concurrency.md), plus BLOCKED stubs for the rest.

Case list (ID, type, session, script). Every scenario has one test; UI scenarios are BLOCKED until their task lands.
    5.5  security  admin  save on an in_review Template is rejected (not_editable), stored definition unchanged
    6.1  failure   admin  stale revision gives conflict; stored Template keeps the other tab's change (server half)
    6.3  failure   admin  save on a Template submitted elsewhere gives not_editable (server half)
    6.4  happy     admin  two quick saves in a row, each with the revision the last returned, both succeed (server half)
    Other scenarios (1.x, 2.x, 3.x, 4.x, 5.1-5.4, 5.6, 5.7, 6.2, and the UI half of 6.1, 6.3, 6.4) are BLOCKED stubs
    at the bottom of this file, each naming the task it waits for. Suite task: template-wizard 11.

The save function has no route that references it until template-wizard 04, so the built Worker leaves it out and the
real tests skip as BLOCKED ("this skip ends by itself"). They need `pnpm build && pnpm start` and the seed variables
(e2e/README.md). Run: E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/template-wizard -rs
"""
import os
import pathlib

import pytest

from helpers import SeedRefused, build_seed_content, delete_seeded_templates, seed_template, template_row
from server_fn import (decode_result, find_save_fn_ids, post_fn, save_fn_referenced, save_payload,
                       server_fn_ids)

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
ROOT = pathlib.Path(__file__).resolve().parents[2]


@pytest.fixture
def save_env(auth_configured, seed, browser_with):
    """(admin request context, save function id, admin user id); cleans up the Templates the admin created."""
    ada = seed(role="admin", name="Ada Admin")
    try:
        req = browser_with(ada).request
        ids, is_dev, n_chunks, _ = server_fn_ids(req, BASE)
        if not ids and is_dev:
            pytest.skip("BLOCKED: Vite dev server detected; its server function ids are not hex (run against pnpm start)")
        assert ids, f"no server function ids found in {n_chunks} chunks of the built bundle"
        save_ids = find_save_fn_ids(req, BASE, ids)
        if not save_ids and not save_fn_referenced(ROOT):
            pytest.skip("BLOCKED: no route or component references saveTemplateDraftFn yet (template-wizard 04 is the "
                        "first UI that calls it); this skip ends by itself")
        assert save_ids, "the save Template server function was not found"
        yield req, save_ids[0], ada["user_id"]
    finally:
        delete_seeded_templates(BASE, [ada["user_id"]])


def _seed(user_id, name, **kw):
    try:
        return seed_template(BASE, user_id, name, **kw)
    except SeedRefused as e:
        pytest.skip(f"BLOCKED: {e}")


def _save(req, fn_id, name, definition=None, **extra):
    r = post_fn(req, BASE, fn_id, save_payload(name, definition, **extra))
    assert r.ok, f"save answered {r.status}"
    return decode_result(r.text())


def test_US_template_wizard_5_5_save_on_in_review_template_is_rejected(save_env):
    """US-template-wizard-5.5 (security, session: admin): a save on an in_review Template is rejected and the stored definition is unchanged."""
    req, fn_id, ada = save_env
    tid = _seed(ada, "Garden Party", status="in_review", block_count=2)
    before = template_row(BASE, tid)
    res = _save(req, fn_id, "Renamed While In Review", id=tid, expectedRevision=before[1])
    assert res == {"ok": False, "error": "not_editable", "status": "in_review"}
    assert template_row(BASE, tid) == before


def test_US_template_wizard_6_1_stale_revision_gives_conflict(save_env):
    """Server-function check; the UI check of this scenario is in test_template_wizard_task03_shell.py. US-template-wizard-6.1 (failure, session: admin), server half: tab A saves with a stale revision and gets conflict; the stored Template keeps tab B's change. The UI message is BLOCKED on template-wizard 04."""
    req, fn_id, ada = save_env
    tid = _seed(ada, "Garden Party", block_count=2)
    three_blocks, _ = build_seed_content(3, ["text", "text", "gallery"])  # the 2 seeded Blocks plus a Gallery Block
    tab_b = _save(req, fn_id, "Garden Party", three_blocks, id=tid, expectedRevision=0)  # tab B saved first
    assert tab_b["ok"] is True and tab_b["revision"] == 1
    stored = template_row(BASE, tid)
    tab_a = _save(req, fn_id, "Tab A Name", id=tid, expectedRevision=0)  # tab A still holds revision 0
    assert tab_a == {"ok": False, "error": "conflict"}
    assert template_row(BASE, tid) == stored
    assert stored[0] == "Garden Party" and len(stored[3]["blocks"]) == 3


def test_US_template_wizard_6_3_save_after_submit_elsewhere_gives_not_editable(save_env):
    """Server-function check; the UI check of this scenario is in test_template_wizard_task03_shell.py. US-template-wizard-6.3 (failure, session: admin), server half: a save on a Template that another tab submitted gets not_editable. The UI message is BLOCKED on template-wizard 04."""
    req, fn_id, ada = save_env
    tid = _seed(ada, "Garden Party", status="in_review")
    res = _save(req, fn_id, "Tab A Name", id=tid, expectedRevision=0)
    assert res == {"ok": False, "error": "not_editable", "status": "in_review"}
    assert template_row(BASE, tid)[0] == "Garden Party"


def test_US_template_wizard_6_4_two_quick_saves_both_succeed(save_env):
    """Server-function check; the UI check of this scenario is in test_template_wizard_task03_shell.py. US-template-wizard-6.4 (happy, session: admin), server half: two saves in a row, each with the revision the previous one returned, both succeed and no conflict appears. The single-tab UI behavior is BLOCKED on template-wizard 04."""
    req, fn_id, ada = save_env
    tid = _seed(ada, "Garden Party")
    first = _save(req, fn_id, "First Save", id=tid, expectedRevision=0)
    second = _save(req, fn_id, "Second Save", id=tid, expectedRevision=first["revision"])
    assert (first["ok"], first["revision"]) == (True, 1)
    assert (second["ok"], second["revision"]) == (True, 2)
    row = template_row(BASE, tid)
    assert (row[0], row[1]) == ("Second Save", 2)


_BLOCKED = {
    "1_1": "template-wizard 04 (Details page)", "1_2": "template-wizard 04", "1_3": "template-wizard 04",
    "1_4": "template-wizard 04", "1_5": "template-wizard 04",
    "2_3": "template-wizard 05 (Wrapper field to type into)",
    "2_5": "template-wizard 05 (Wrapper page)",
    "2_6": "template-wizard 04 (an editable field to make unsaved changes; task 04 e2e must replace this stub with a real test of the guard)", "2_11": "template-wizard 07 (reorder Blocks)",
    "3_1": "template-wizard 05", "3_2": "template-wizard 05", "3_3": "template-wizard 05", "3_4": "template-wizard 05",
    "4_1": "template-wizard 07", "4_2": "template-wizard 07", "4_3": "template-wizard 07",
    "4_4": "template-wizard 06 (Block step)", "4_5": "template-wizard 07",
    "5_1": "template-wizard 09 and 10 (submit function and button)", "5_2": "template-wizard 09 and 10",
    "5_3": "template-wizard 10", "5_4": "template-wizard 10", "5_6": "template-wizard 10",
    "5_7": "template-wizard 09 (submit server function does not exist yet)",
}


@pytest.mark.parametrize("case", sorted(_BLOCKED, key=lambda c: tuple(map(int, c.split("_")))))
def test_US_template_wizard_blocked_stub(case):
    """US-template-wizard-<case> (UI scenario): BLOCKED until its task lands; task 11 writes the real test."""
    pytest.skip(f"BLOCKED: US-template-wizard-{case.replace('_', '.')} waits for {_BLOCKED[case]}")
