"""template-code-checks e2e, task 04 (docs/tasks/template-code-checks/04-wire-checks-into-save-and-submit.md).

Covers US-template-code-checks-4.1 and 4.2 (docs/features/template-code-checks.md), server half, with Q-tb-save-with-errors = yes
(the draft is saved and the errors are stored in `check_result`).

Case list (ID, type, session, script):
    4.1  failure  admin  save with a script error keeps the draft, stores the error under blocks.<i>.script (live save function)
    4.2  happy    admin  fixing the script and saving again clears check_result (live save function)
    T04  happy    admin  compiledCss is persisted from css; a client-sent compiledCss is ignored (live save function)
    T04  unit     none   checkDefinition, the module Save and Submit share, run under Node through tsx

The UI halves of 4.1 and 4.2 (inline error under the Script field, step warning, Submit for review enabled) belong to task 05 and
are recorded as BLOCKED. The live tests need `pnpm build && pnpm start` and the seed variables (e2e/README.md); the save function has
no route that references it until template-wizard 04, so they skip as BLOCKED until then (this skip ends by itself).
Run: E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/template-code-checks -rs
"""
import json
import os
import pathlib
import re

import pytest

from helpers import (SeedRefused, build_seed_content, delete_seeded_templates, seed_template, template_check_result,
                     template_row, run)
from server_fn import decode_result, find_save_fn_ids, post_fn, save_fn_referenced, save_payload, server_fn_ids

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
ROOT = pathlib.Path(__file__).resolve().parents[2]
SPEC = ROOT / "docs" / "features" / "template-code-checks.md"
TSX = ROOT / "node_modules" / ".bin" / "tsx"
BAD_SCRIPT = "fetch('https://evil.example')"


# ---- Live save function -------------------------------------------------------------------------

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
            pytest.skip("BLOCKED: no route or component references saveTemplateDraftFn yet (template-wizard 04); "
                        "this skip ends by itself")
        assert save_ids, "the save Template server function was not found"
        yield req, save_ids[0], ada["user_id"]
    finally:
        delete_seeded_templates(BASE, [ada["user_id"]])


def _seed(user_id, name, **kw):
    try:
        return seed_template(BASE, user_id, name, **kw)
    except SeedRefused as e:
        pytest.skip(f"BLOCKED: {e}")


def _save(req, fn_id, name, definition, **extra):
    r = post_fn(req, BASE, fn_id, save_payload(name, definition, **extra))
    assert r.ok, f"save answered {r.status}"
    return decode_result(r.text())


def _definition(script="", css="", compiled_css=""):
    definition, _ = build_seed_content(2)
    definition["blocks"][1]["script"] = script
    definition["blocks"][1]["css"] = css
    definition["blocks"][1]["compiledCss"] = compiled_css
    return definition


def test_US_template_code_checks_4_1_save_with_script_error_keeps_draft_and_stores_error(save_env):
    """US-template-code-checks-4.1 (failure, session: admin), server half: a Block with a script error is saved, the error is stored under the Script field path."""
    req, fn_id, ada = save_env
    tid = _seed(ada, "Garden Party", block_count=2)
    res = _save(req, fn_id, "Garden Party", _definition(script=BAD_SCRIPT), id=tid, expectedRevision=0)
    assert res["ok"] is True and res["revision"] == 1
    check_result, definition = template_check_result(BASE, tid)
    assert list(check_result) == ["blocks.1.script"]
    assert any("fetch is not allowed" in m for m in check_result["blocks.1.script"])
    assert definition["blocks"][1]["script"] == BAD_SCRIPT  # the Admin's work is not lost
    assert template_row(BASE, tid)[2] == "draft"


def test_US_template_code_checks_4_2_fixing_errors_clears_check_result(save_env):
    """US-template-code-checks-4.2 (happy, session: admin), server half: after the errors are fixed and saved, check_result is empty."""
    req, fn_id, ada = save_env
    tid = _seed(ada, "Garden Party", block_count=2)
    first = _save(req, fn_id, "Garden Party", _definition(script=BAD_SCRIPT), id=tid, expectedRevision=0)
    assert template_check_result(BASE, tid)[0] != {}
    fixed = _save(req, fn_id, "Garden Party", _definition(script="root.classList.add('ready')"), id=tid,
                  expectedRevision=first["revision"])
    assert fixed["ok"] is True
    assert template_check_result(BASE, tid)[0] == {}


def test_T04_compiled_css_is_persisted_and_client_value_is_ignored(save_env):
    """Task 04 verification: compiledCss is persisted from css; the value the client sent is ignored."""
    req, fn_id, ada = save_env
    tid = _seed(ada, "Garden Party", block_count=2)
    res = _save(req, fn_id, "Garden Party", _definition(css="p { color: red }", compiled_css="body { display: none }"),
                id=tid, expectedRevision=0)
    assert res["ok"] is True
    check_result, definition = template_check_result(BASE, tid)
    compiled = definition["blocks"][1]["compiledCss"]
    assert check_result == {}
    assert "color" in compiled and "display: none" not in compiled and "display:none" not in compiled


# ---- checkDefinition under Node (no server needed) ----------------------------------------------

_SCRIPT = r"""
import { checkDefinition } from '%s'
const def = JSON.parse(process.argv[2])
console.log(JSON.stringify(checkDefinition(def)))
"""


@pytest.fixture(scope="module")
def check_definition(tmp_path_factory):
    if not TSX.exists():
        pytest.skip("BLOCKED: node_modules missing (run pnpm install)")
    d = tmp_path_factory.mktemp("checkdef")
    script = d / "run.mts"
    script.write_text(_SCRIPT % (ROOT / "src/server/templates/check-definition.ts").as_posix())

    def go(definition):
        r = run([str(TSX), str(script), json.dumps(definition)])
        assert r.returncode == 0, r.stderr
        return json.loads(r.stdout)

    return go


def test_T04_check_definition_bad_script_is_keyed_by_field_path(check_definition):
    out = check_definition(_definition(script=BAD_SCRIPT))
    assert list(out["checkResult"]) == ["blocks.1.script"]
    assert any("fetch is not allowed" in m for m in out["checkResult"]["blocks.1.script"])


def test_T04_check_definition_fixed_script_has_empty_result(check_definition):
    assert check_definition(_definition(script="root.classList.add('ready')"))["checkResult"] == {}


def test_T04_check_definition_recomputes_compiled_css_ignoring_client_value(check_definition):
    out = check_definition(_definition(css="p { color: red }", compiled_css="body { display: none }"))
    compiled = out["definition"]["blocks"][1]["compiledCss"]
    assert "color" in compiled and "display" not in compiled


def test_T04_check_definition_failed_css_gets_empty_compiled_css_and_error(check_definition):
    out = check_definition(_definition(css="@import url(https://evil.example/x.css);"))
    assert out["definition"]["blocks"][1]["compiledCss"] == ""
    assert "blocks.1.css" in out["checkResult"]


# ---- Coverage and BLOCKED checks ----------------------------------------------------------------

def test_every_scenario_of_us_4_has_a_test():
    spec = SPEC.read_text()
    block = spec.split("**US-template-code-checks-4:")[1].split("## Acceptance criteria")[0]
    scenarios = {int(n) for n in re.findall(r"^  (\d+)\. Given", block, re.M)}
    here = pathlib.Path(__file__).read_text()
    covered = {int(m) for m in re.findall(r"def test_US_template_code_checks_4_(\d+)_", here)}
    assert scenarios == {1, 2}
    assert scenarios <= covered, f"scenarios without a test: {sorted(scenarios - covered)}"


def test_US_4_ui_halves_blocked():
    pytest.skip("BLOCKED: the inline error under the Script field, the step warning on the Block and the enabled Submit for review "
                "(UI halves of 4.1 and 4.2) belong to template-code-checks 05; the server halves above assert what the UI will show")
