"""US-admin-access-1.1 to 1.3 (docs/features/admin-access.md), one test per scenario.

Written for task 04 (docs/tasks/admin-access/04-templates-link-on-dashboard.md): the Templates link on /dashboard.

Case list (ID, type, session, script):
    1.1  happy     admin  Ada Admin sees a "Templates" link to /admin/templates on /dashboard
    1.2  security  user   Sam Tester (role user): no "Templates" in the server HTML or the page
    1.3  edge      user   a newly signed-up User (role column left out of the INSERT, so the database DEFAULT applies): no Templates link
Coverage gaps (spec gaps for a business analyst to add or waive): US-admin-access-1 has no failure-path scenario
(for example the dashboard when the role lookup fails). Run live (local-db + pnpm start): 1.1, 1.2, 1.3 passed; screenshots checked.
US-admin-access-1 lives in this file, not in test_admin_access.py (US-admin-access-2), one file per task.

Signed-in scenarios skip as BLOCKED without the seed variables (e2e/README.md). Run against a local server:
    E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/admin-access/test_admin_access_task04_dashboard_link.py -rs
Screenshots go to e2e/admin-access/screenshots (git-ignored).
"""
import os
import pathlib

from playwright.sync_api import expect

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")
SHOTS = pathlib.Path(__file__).parent / "screenshots"


def _open_dashboard(context, shot):
    page = context.new_page()
    resp = page.goto(f"{BASE}/dashboard", wait_until="networkidle")
    SHOTS.mkdir(exist_ok=True)
    page.screenshot(path=str(SHOTS / f"{shot}.png"), full_page=True)
    assert resp is not None and resp.status == 200
    # The 200 and URL check is what keeps an expired-session redirect to /sign-in from passing 1.2 and 1.3 by accident
    # (the sign-in page has no Templates link either).
    assert page.url.rstrip("/").endswith("/dashboard")
    return page, resp


def _assert_no_templates_link(page, resp):
    assert "Templates" not in resp.text()  # server HTML, before any script runs
    assert "/admin/templates" not in resp.text()
    expect(page.get_by_role("link", name="Templates")).to_have_count(0)
    expect(page.locator('a[href="/admin/templates"]')).to_have_count(0)


def test_US_admin_access_1_1_admin_sees_templates_link(auth_configured, seed, browser_with):
    """US-admin-access-1.1 (happy, session: admin): Ada Admin opening /dashboard sees a "Templates" link to /admin/templates."""
    ada = seed(role="admin", name="Ada Admin")
    page, _ = _open_dashboard(browser_with(ada), "1_1_ada_dashboard")
    link = page.get_by_role("link", name="Templates")
    expect(link).to_be_visible()
    expect(link).to_have_attribute("href", "/admin/templates")


def test_US_admin_access_1_2_user_has_no_templates_link(auth_configured, seed, browser_with):
    """US-admin-access-1.2 (security, session: user): Sam Tester (role user) opening /dashboard has no "Templates" link in the HTML."""
    sam = seed(role="user", name="Sam Tester")
    page, resp = _open_dashboard(browser_with(sam), "1_2_sam_dashboard")
    _assert_no_templates_link(page, resp)


def test_US_admin_access_1_3_new_user_has_no_templates_link(auth_configured, seed, browser_with):
    """US-admin-access-1.3 (edge, session: user): a newly signed-up User (default role) opening /dashboard has no Templates link."""
    new_user = seed(role=None, name="Nina Newcomer")  # role column omitted: the DB default (drizzle/0001) applies
    assert new_user["role"] == "user"  # read back from the row (RETURNING role), not the Python argument
    page, resp = _open_dashboard(browser_with(new_user), "1_3_new_user_dashboard")
    _assert_no_templates_link(page, resp)
