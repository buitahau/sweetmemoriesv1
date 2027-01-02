"""US-template-wizard-5.1, 5.2, 5.7 (docs/features/template-wizard.md), server side, for task 09
(docs/tasks/template-wizard/09-submit-for-review-server-function.md), plus the task Verification cases.

Case list (ID, type, session, script). Each is one test below.
    5.1   happy     admin  submit a draft with 3 Blocks and no check errors: in_review, revision + 1 (server half)
    5.2   failure   admin  submit a draft with a stored script check error: checks_failed, status stays draft (server half)
    5.7   security  user   a non-admin calls the submit function directly: forbidden, status stays draft
    V-09a failure   admin  submit a draft with 0 Blocks: no_blocks, status stays draft
    V-09b failure   admin  stale expectedRevision: conflict, nothing written
    V-09c failure   admin  submit from in_review: not_editable, nothing written
    V-09c2 failure  admin  submit from approved: not_editable, nothing written
    V-09e happy     admin  submit from rejected: in_review, revision + 1
    V-09d failure   admin  a save after submit is rejected (not_editable), stored definition unchanged
    The UI halves (button, "Submitted for review", read-only wizard) belong to template-wizard 10 and 11.

The submit function has no route that references it until template-wizard 10, so the built Worker leaves it out and
the tests skip as BLOCKED ("this skip ends by itself"). They also need the seed variables (e2e/README.md) and
`pnpm build && pnpm start`. Run: E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/template-wizard -rs
"""
import os
import pathlib

import pytest

from helpers import SeedRefused, delete_seeded_templates, seed_template, template_row, template_submitted_at
from server_fn import (ServerFnError, decode_result, find_save_fn_ids, post_fn, save_payload, seroval_tree,
                       same_origin, server_fn_ids)

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
ROOT = pathlib.Path(__file__).resolve().parents[2]
NIL_ID = "00000000-0000-4000-8000-000000000000"


def _referenced():
    src = ROOT / "src"
    return any("submitTemplateForReviewFn" in f.read_text() for ext in ("ts", "tsx") for f in src.rglob(f"*.{ext}")
               if "server" not in f.relative_to(src).parts and ".test." not in f.name)


def _submit_payload(template_id, revision):
    return seroval_tree({"data": {"templateId": template_id, "expectedRevision": revision}})


def _call(req, fn_id, payload):
    r = post_fn(req, BASE, fn_id, payload)
    return r, (decode_result(r.text()) if r.ok else None)


def _find_submit_fn(admin_req, ids, save_ids):
    """POST-only id that is not the save function and answers a nonexistent templateId with not_found."""
    for fn_id in ids:
        if fn_id in save_ids or admin_req.get(f"{BASE}/_serverFn/{fn_id}", headers=same_origin(BASE)).ok:
            continue
        r = post_fn(admin_req, BASE, fn_id, _submit_payload(NIL_ID, 0))
        if not r.ok:
            continue
        try:
            if decode_result(r.text()) == {"ok": False, "error": "not_found"}:
                return fn_id
        except ServerFnError:
            continue
    return None


@pytest.fixture
def submit_env(auth_configured, seed, browser_with):
    """(admin request, user request, submit fn id, save fn id, admin user id); cleans up seeded Templates."""
    ada = seed(role="admin", name="Ada Admin")
    sam = seed(role="user", name="Sam Tester")
    try:
        areq, ureq = browser_with(ada).request, browser_with(sam).request
        ids, is_dev, n, _ = server_fn_ids(areq, BASE)
        if not ids and is_dev:
            pytest.skip("BLOCKED: Vite dev server detected; its server function ids are not hex (run against pnpm start)")
        assert ids, f"no server function ids found in {n} chunks of the built bundle"
        save_ids = find_save_fn_ids(areq, BASE, ids)
        submit_id = _find_submit_fn(areq, ids, save_ids)
        if submit_id is None and not _referenced():
            pytest.skip("BLOCKED: no route or component references submitTemplateForReviewFn yet (template-wizard 10 "
                        "is the first UI that calls it); this skip ends by itself")
        assert submit_id, "the submit Template for review server function was not found"
        assert save_ids, "the save Template server function was not found"
        yield areq, ureq, submit_id, save_ids[0], ada["user_id"]
    finally:
        delete_seeded_templates(BASE, [ada["user_id"], sam["user_id"]])


def _seed(user_id, name, **kw):
    try:
        return seed_template(BASE, user_id, name, **kw)
    except SeedRefused as e:
        pytest.skip(f"BLOCKED: {e}")


def test_US_template_wizard_5_1_submit_clean_draft_moves_to_in_review(submit_env):
    """US-template-wizard-5.1 (happy, session: admin), server half: draft with 3 Blocks and no check errors becomes in_review and revision goes up by one."""
    areq, _, submit_id, _, ada = submit_env
    tid = _seed(ada, "Garden Party", block_count=3)
    before = template_row(BASE, tid)
    _, res = _call(areq, submit_id, _submit_payload(tid, before[1]))
    assert res == {"ok": True, "revision": before[1] + 1, "status": "in_review"}
    after = template_row(BASE, tid)
    assert (after[1], after[2]) == (before[1] + 1, "in_review")
    assert template_submitted_at(BASE, tid) is not None  # submit stamps submitted_at


def test_US_template_wizard_5_2_submit_with_script_check_error_is_blocked(submit_env):
    """US-template-wizard-5.2 (failure, session: admin), server half: a stored script check error on Block 2 blocks the submit and the status stays draft."""
    areq, _, submit_id, _, ada = submit_env
    tid = _seed(ada, "Garden Party", block_count=3, script_error_on_block=1)
    before = template_row(BASE, tid)
    _, res = _call(areq, submit_id, _submit_payload(tid, before[1]))
    assert res["ok"] is False and res["error"] == "checks_failed"
    assert list(res["checkResult"]) == ["blocks.1.script"]  # exactly one problem, on the second Block
    assert template_row(BASE, tid) == before and before[2] == "draft"


def test_US_template_wizard_5_7_non_admin_submit_is_forbidden(submit_env):
    """US-template-wizard-5.7 (security, session: user): Sam (role user) calls the submit function directly; it fails with forbidden and the status stays draft."""
    _, ureq, submit_id, _, ada = submit_env
    tid = _seed(ada, "Garden Party", block_count=2)
    before = template_row(BASE, tid)
    r = post_fn(ureq, BASE, submit_id, _submit_payload(tid, before[1]))
    body = r.text().lower()
    assert r.status == 403 and "forbidden" in body
    assert template_row(BASE, tid) == before and before[2] == "draft"


def test_US_template_wizard_V09a_submit_with_zero_blocks_is_blocked(submit_env):
    """Task 09 Verification (failure, session: admin): a draft with 0 Blocks cannot be submitted."""
    areq, _, submit_id, _, ada = submit_env
    tid = _seed(ada, "Empty Draft", block_count=0)
    before = template_row(BASE, tid)
    _, res = _call(areq, submit_id, _submit_payload(tid, before[1]))
    assert res == {"ok": False, "error": "no_blocks"}
    assert template_row(BASE, tid) == before


def test_US_template_wizard_V09b_stale_revision_gives_conflict(submit_env):
    """Task 09 Verification (failure, session: admin): a stale expectedRevision gives conflict and nothing is written."""
    areq, _, submit_id, _, ada = submit_env
    tid = _seed(ada, "Garden Party", block_count=2)
    before = template_row(BASE, tid)
    _, res = _call(areq, submit_id, _submit_payload(tid, before[1] + 5))
    assert res == {"ok": False, "error": "conflict"}
    assert template_row(BASE, tid) == before


def test_US_template_wizard_V09c_submit_from_in_review_is_rejected(submit_env):
    """Task 09 Verification (failure, session: admin): submitting a Template that is already in_review gives not_editable."""
    areq, _, submit_id, _, ada = submit_env
    tid = _seed(ada, "Garden Party", status="in_review", block_count=2)
    before = template_row(BASE, tid)
    _, res = _call(areq, submit_id, _submit_payload(tid, before[1]))
    assert res == {"ok": False, "error": "not_editable", "status": "in_review"}
    assert template_row(BASE, tid) == before


def test_US_template_wizard_V09c2_submit_from_approved_is_rejected(submit_env):
    """Task 09 Verification (failure, session: admin): submitting an approved Template gives not_editable."""
    areq, _, submit_id, _, ada = submit_env
    tid = _seed(ada, "Garden Party", status="approved", block_count=2)
    before = template_row(BASE, tid)
    _, res = _call(areq, submit_id, _submit_payload(tid, before[1]))
    assert res == {"ok": False, "error": "not_editable", "status": "approved"}
    assert template_row(BASE, tid) == before


def test_US_template_wizard_V09e_submit_from_rejected_moves_to_in_review(submit_env):
    """Task 09 Verification (happy, session: admin): a rejected Template can be submitted again."""
    areq, _, submit_id, _, ada = submit_env
    tid = _seed(ada, "Garden Party", status="rejected", block_count=2)
    before = template_row(BASE, tid)
    _, res = _call(areq, submit_id, _submit_payload(tid, before[1]))
    assert res == {"ok": True, "revision": before[1] + 1, "status": "in_review"}
    after = template_row(BASE, tid)
    assert (after[1], after[2]) == (before[1] + 1, "in_review")
    assert template_submitted_at(BASE, tid) is not None


def test_US_template_wizard_V09d_save_after_submit_is_rejected(submit_env):
    """Task 09 Verification (security, session: admin): after a successful submit, a save is rejected and the stored definition is unchanged."""
    areq, _, submit_id, save_id, ada = submit_env
    tid = _seed(ada, "Garden Party", block_count=2)
    rev = template_row(BASE, tid)[1]
    _, sub = _call(areq, submit_id, _submit_payload(tid, rev))
    assert sub["ok"] is True
    before = template_row(BASE, tid)
    r = post_fn(areq, BASE, save_id, save_payload("Renamed", id=tid, expectedRevision=sub["revision"]))
    assert decode_result(r.text()) == {"ok": False, "error": "not_editable", "status": "in_review"}
    assert template_row(BASE, tid) == before


def test_template_wizard_task09_every_scenario_has_a_test():
    """Coverage: 5.1, 5.2 and 5.7 have a test here; the UI-only 5.x scenarios are stubs in the task 02 file."""
    names = [n for n in globals() if n.startswith("test_US_template_wizard_")]
    for n in ("5_1_", "5_2_", "5_7_"):
        assert any(x.startswith(f"test_US_template_wizard_{n}") for x in names), n
    t2 = (pathlib.Path(__file__).parent / "test_template_wizard_task02_save.py").read_text()
    for case in ("5_3", "5_4", "5_6"):
        assert f'"{case}"' in t2, case
