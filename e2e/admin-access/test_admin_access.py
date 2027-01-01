"""US-admin-access-2.1 to 2.5 (docs/features/admin-access.md), one test per scenario.

Written for task 02 (docs/tasks/admin-access/02-admin-guard-and-layout-route.md): the `requireAdmin` guard and
the /admin layout route. Task 03 added the admin seeding used by 2.4 and 2.5 and the `server_up` gate on 2.1.
The US-admin-access-1 scenarios are in test_admin_access_task04_dashboard_link.py (task 04). Task 05 is BLOCKED
on template-list 01/02/04 and template-wizard 02 (see its status), so the Template-dependent checks are
explicit BLOCKED tests, not silent passes.

Case list (ID, type, session, script):
    2.1  security  public  anonymous /admin and /admin/templates redirect to /sign-in
    2.2  security  user    role user gets 404 on /admin/templates and on /admin
    2.3  security  user    BLOCKED: list and save Template server functions are forbidden, database unchanged
    2.4  happy     admin   admin gets 200, Cache-Control no-store, robots noindex
    2.5  security  admin   role revoked mid-session gives 404 on /admin/templates and on /admin
Coverage gaps: the Template-name check of 2.2 (fold into test 2.2) and 2.3 are BLOCKED until the dependencies above land; no edge case for an unknown
/admin/* child as admin; /admin/templates does not exist yet (404 for every role), so 2.2 and 2.5 also assert on
/admin, which the same layout beforeLoad guards. Retarget them to /admin/templates only when that route lands.

Signed-in scenarios skip as BLOCKED without the seed variables (e2e/README.md). Run against a local server:
    E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/admin-access -rs
Screenshots go to e2e/admin-access/screenshots (git-ignored by e2e/*/screenshots/).
"""
import os
import pathlib
import re
from urllib.parse import urlparse

import pytest
from playwright.sync_api import expect

from helpers import set_role

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
SHOTS = pathlib.Path(__file__).parent / "screenshots"


def _shot(page, name):
    SHOTS.mkdir(exist_ok=True)
    page.screenshot(path=str(SHOTS / f"{name}.png"), full_page=True)


def _open(context, path, shot):
    page = context.new_page()
    resp = page.goto(f"{BASE}{path}", wait_until="networkidle")
    _shot(page, shot)
    return page, resp


def _assert_not_found(page, resp):
    assert resp is not None and resp.status == 404
    expect(page.get_by_role("heading", name="Page not found")).to_be_visible()
    expect(page.get_by_role("heading", name="Admin", exact=True)).to_have_count(0)


def test_US_admin_access_2_1_anonymous_is_redirected_to_sign_in(pw, server_up, browser_with):
    """US-admin-access-2.1 (security, session: public): a fresh browser opening /admin or /admin/templates lands on /sign-in, no admin content."""
    ctx = browser_with()
    for path, shot in (("/admin", "2_1_admin"), ("/admin/templates", "2_1_admin_templates")):
        page, _ = _open(ctx, path, shot)
        assert urlparse(page.url).path == "/sign-in"
        expect(page.get_by_role("button", name="Continue with Google")).to_be_visible()
        expect(page.get_by_role("heading", name="Admin", exact=True)).to_have_count(0)
        page.close()
    req = pw.request.new_context()
    try:
        r = req.get(f"{BASE}/admin", max_redirects=0)
        assert r.status in (301, 302, 303, 307, 308)
        assert urlparse(r.headers.get("location", "")).path == "/sign-in"
        assert ">Admin<" not in r.text()
    finally:
        req.dispose()


def test_US_admin_access_2_2_non_admin_sees_not_found(auth_configured, seed, browser_with):
    """US-admin-access-2.2 (security, session: user): signed-in Sam (role user) opening /admin/templates gets 404 and no Template names."""
    sam = seed(role="user", name="Sam Tester")
    page, resp = _open(browser_with(sam), "/admin/templates", "2_2_sam_admin_templates")
    _assert_not_found(page, resp)
    assert urlparse(page.url).path == "/admin/templates"
    # TODO(blocked on template-list 01/04): seed a Template and assert its name is absent from page.content().
    # /admin/templates is a 404 for every role until the template-list route lands, so also check /admin,
    # which exists and is guarded by the same layout beforeLoad: the test then fails if the guard breaks.
    page2, resp2 = _open(browser_with(sam), "/admin", "2_2_sam_admin")
    _assert_not_found(page2, resp2)
    assert urlparse(page2.url).path == "/admin"


_ROOT = pathlib.Path(__file__).resolve().parents[2]
_BLOCKERS = ["template-list/01-template-table-and-migration.md", "template-list/02-list-templates-server-function.md",
             "template-list/04-local-only-template-seed-helper.md",
             "template-wizard/02-save-draft-server-function-with-revision-concurrency.md"]


def _blockers_landed():
    """True once every dependency task is done; then the BLOCKED tests below must be written."""
    for rel in _BLOCKERS:
        text = (_ROOT / "docs" / "tasks" / rel).read_text()
        if not re.search(r"^\*\*Status:\*\*\s*done", text, re.M):
            return False
    return True


def test_admin_access_blockers_tripwire():
    """Tripwire: fails when all four dependency tasks are `done`, so the BLOCKED 2.3 test and the 2.2 Template-name check get written."""
    assert not _blockers_landed(), (
        "template-list 01/02/04 and template-wizard 02 are all done: write the real US-admin-access-2.3 test "
        "and add the seeded Template-name check to US-admin-access-2.2, then remove this tripwire")


@pytest.mark.skip(reason="BLOCKED: the save Template server function does not exist yet (template-wizard 02); the list is GET /api/admin/templates "
                         "(template-list 02, template-wizard 02); submit is covered by US-template-wizard-5.7")
def test_US_admin_access_2_3_non_admin_server_functions_are_forbidden():
    """US-admin-access-2.3 (security, session: user): Sam calling the list and save Template server functions gets forbidden and the database is unchanged."""


def test_template_list_endpoint_rejects_anonymous(pw, server_up):
    """Regression (template-list 02): GET /api/admin/templates is reachable and answers 401 no-store to a signed-out caller."""
    req = pw.request.new_context()
    try:
        r = req.get(f"{BASE}/api/admin/templates", max_redirects=0)
        assert r.status == 401
        assert "no-store" in (r.headers.get("cache-control") or "")
        assert "Garden" not in r.text()
    finally:
        req.dispose()


def test_US_admin_access_2_4_admin_gets_200_no_store_noindex(auth_configured, seed, browser_with):
    """US-admin-access-2.4 (happy, session: admin): Ada opening /admin gets 200, Cache-Control no-store and robots noindex."""
    ada = seed(role="admin", name="Ada Admin")
    page, resp = _open(browser_with(ada), "/admin", "2_4_ada_admin")
    assert resp is not None and resp.status == 200
    assert urlparse(page.url).path == "/admin"
    assert "no-store" in (resp.header_value("cache-control") or "")
    expect(page.get_by_role("heading", name="Admin", exact=True)).to_be_visible()
    robots = page.locator('meta[name="robots"]')
    expect(robots).to_have_count(1)
    assert "noindex" in (robots.get_attribute("content") or "")


def test_US_admin_access_2_5_revoked_role_mid_session_gives_not_found(auth_configured, seed, browser_with):
    """US-admin-access-2.5 (security, session: admin): Ada's role becomes user while signed in; next /admin/templates is the not-found page."""
    ada = seed(role="admin", name="Ada Admin")
    ctx = browser_with(ada)
    page, resp = _open(ctx, "/admin", "2_5_before_revoke")
    assert resp is not None and resp.status == 200
    set_role(ada["user_id"], "user", BASE)
    page2, resp2 = _open(ctx, "/admin/templates", "2_5_after_revoke")
    _assert_not_found(page2, resp2)
    page3, resp3 = _open(ctx, "/admin", "2_5_after_revoke_admin")  # exists today; 200 before the revoke
    _assert_not_found(page3, resp3)
