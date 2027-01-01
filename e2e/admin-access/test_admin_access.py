"""US-admin-access-2.1, 2.2, 2.4, 2.5 (docs/features/admin-access.md), one test per scenario.

Written for task 02 (docs/tasks/admin-access/02-admin-guard-and-layout-route.md): the `requireAdmin` guard and
the /admin layout route. Task 03 (03-grant-procedure-and-e2e-admin-seeding.md) added the admin seeding used
by 2.4 and 2.5 (`seed(role="admin")` inserts the role directly instead of calling `set_role`) and the
`server_up` gate on 2.1. Scenario 2.3 (Template server functions) belongs to later tasks and the
US-admin-access-1 scenarios are in test_admin_access_task04_dashboard_link.py (task 04); the full suite is task 05.

Case list (ID, type, session, script):
    2.1  security  public  anonymous /admin and /admin/templates redirect to /sign-in
    2.2  security  user    role user gets 404 on /admin/templates and on /admin
    2.4  happy     admin   admin gets 200, Cache-Control no-store, robots noindex
    2.5  security  admin   role revoked mid-session gives 404 on /admin/templates and on /admin
Coverage gaps: 2.3 (Template server functions) is deferred to later tasks; no edge case for an unknown
/admin/* child as admin; /admin/templates does not exist yet (404 for every role), so the guard is asserted
on /admin, which the same layout beforeLoad guards, until the template-list route lands.

Signed-in scenarios skip as BLOCKED without the seed variables (e2e/README.md). Run against a local server:
    E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/admin-access -rs
Screenshots go to e2e/admin-access/screenshots (git-ignored by e2e/*/screenshots/).
"""
import os
import pathlib
from urllib.parse import urlparse

import pytest
from playwright.sync_api import expect

from helpers import set_role

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
SHOTS = pathlib.Path(__file__).parent / "screenshots"
ROOT = pathlib.Path(__file__).resolve().parents[2]


def _template_server_functions():
    """Template server function files (template-list 02, template-wizard 02); none exist until those tasks land."""
    return sorted(p for p in (ROOT / "src" / "server").rglob("*") if p.is_file() and "template" in p.name.lower())


def _template_route_exists():
    return any((ROOT / "src" / "routes" / "admin").glob("templates*"))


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
    # /admin/templates is a 404 for every role until the template-list route lands, so also check /admin,
    # which exists and is guarded by the same layout beforeLoad: the test then fails if the guard breaks.
    page2, resp2 = _open(browser_with(sam), "/admin", "2_2_sam_admin")
    _assert_not_found(page2, resp2)
    assert urlparse(page2.url).path == "/admin"
    if not _template_server_functions():
        pytest.skip("BLOCKED: no Template table or server function yet (template-list 01/02), so no Template can be seeded; "
                    "the 404 checks above passed, the Template-name-absent assertion needs those tasks")
    # Templates exist: seed one (template-list 04 helper) and assert its name is absent from both pages.
    pytest.fail("Template seed helper not wired: add the template-list 04 seed call here and assert the name is absent "
                "from page.content() and page2.content()")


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


def test_US_admin_access_2_3_non_admin_server_functions_are_forbidden(auth_configured, seed, browser_with):
    """US-admin-access-2.3 (security, session: user): Sam calling the list and save Template server functions gets forbidden and the database is unchanged."""
    if not _template_server_functions():
        pytest.skip("BLOCKED: the list and save Template server functions do not exist yet "
                    "(template-list 02, template-wizard 02); submit is covered by US-template-wizard-5.7")
    pytest.fail("Template server functions exist: call list and save as Sam (role user) via the server function "
                "URL, assert a forbidden status and that the template row count is unchanged")
