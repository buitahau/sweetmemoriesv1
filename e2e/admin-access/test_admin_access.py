"""US-admin-access-2.1 to 2.5 (docs/features/admin-access.md), one test per scenario.

Written for task 02 (docs/tasks/admin-access/02-admin-guard-and-layout-route.md): the `requireAdmin` guard and
the /admin layout route. Task 03 added the admin seeding used by 2.4 and 2.5 and the `server_up` gate on 2.1.
The US-admin-access-1 scenarios are in test_admin_access_task04_dashboard_link.py (task 04). Task 05 is BLOCKED
on template-wizard 02, which is done, so the save half of 2.3 is real.

Case list (ID, type, session, script):
    2.1  security  public  anonymous /admin and /admin/templates redirect to /sign-in
    2.2  security  user    role user gets 404 on /admin/templates and on /admin
    2.3 (list)  security  user  non-admin GET to the list server function gets 403 and no Template data
    2.3 (save)  security  user  non-admin POST to the save server function (create and update) gets 403, database unchanged
    2.4  happy     admin   admin gets 200, Cache-Control no-store, robots noindex
    2.5  security  admin   role revoked mid-session gives 404 on /admin/templates and on /admin
Coverage gaps: no edge case for an unknown /admin/* child as admin.
2.2 and 2.5 also assert on /admin, which the same layout beforeLoad guards.

Signed-in scenarios skip as BLOCKED without the seed variables (e2e/README.md). 2.3 (list) needs the built Worker
(`pnpm build && pnpm start`): under `pnpm dev` the server function ids are not hex, so it skips as BLOCKED. Run against a local server:
    E2E_BASE_URL=http://localhost:3000 .venv-e2e/bin/pytest e2e/admin-access -rs
Screenshots go to e2e/admin-access/screenshots (git-ignored by e2e/*/screenshots/).
"""
import json
import os
import pathlib
import re
from urllib.parse import urljoin, urlparse

import pytest
from playwright.sync_api import expect

from helpers import (SeedRefused, _psycopg, _seed_config, build_seed_content, count_templates,
                     delete_seeded_templates, seed_template, set_role)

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
    name = "Secret Garden Party"
    try:
        seed_template(BASE, sam["user_id"], name)
    except SeedRefused as e:
        pytest.skip(f"BLOCKED: {e}")
    try:
        page, resp = _open(browser_with(sam), "/admin/templates", "2_2_sam_admin_templates")
        _assert_not_found(page, resp)
        assert urlparse(page.url).path == "/admin/templates"
        assert name not in page.content()
        # /admin is guarded by the same layout beforeLoad: the test fails if the guard breaks.
        page2, resp2 = _open(browser_with(sam), "/admin", "2_2_sam_admin")
        _assert_not_found(page2, resp2)
        assert urlparse(page2.url).path == "/admin"
    finally:
        delete_seeded_templates(BASE, [sam["user_id"]])


_HEX_ID = re.compile(r"[`\"']([a-f0-9]{64})[`\"']")
_ASSET = re.compile(r"(?:\.{0,2}/(?:assets/)?)?[A-Za-z0-9_.]+-[A-Za-z0-9_-]{6,}\.js")
_MAX_CHUNKS = 40
# Start rejects server function calls without a same-origin Origin (its CSRF check); a browser always sends one.
# Without it every call is a 403, which would make the non-admin 403 assertion pass for the wrong reason.
_SAME_ORIGIN = {"Origin": BASE}


def _server_fn_ids(request_ctx):
    """(ids, is_dev_server, chunks_seen, cap_reached): server function ids in the public client bundle."""
    html = request_ctx.get(f"{BASE}/").text()
    is_dev = "/@vite/client" in html or "/@id/" in html
    seen, ids = set(), set()
    queue = [urljoin(f"{BASE}/", m) for m in re.findall(r'(?:src|href)="([^"]+\.js)"', html)]
    while queue and len(seen) < _MAX_CHUNKS:
        url = queue.pop(0)
        if url in seen or urlparse(url).netloc != urlparse(BASE).netloc:
            continue
        seen.add(url)
        r = request_ctx.get(url)
        if not r.ok:
            continue
        body = r.text()
        ids.update(_HEX_ID.findall(body))
        queue.extend(urljoin(url, m) for m in _ASSET.findall(body))
    return sorted(ids), is_dev, len(seen), bool(queue)


def test_US_admin_access_2_3_non_admin_list_server_function_is_forbidden(auth_configured, seed, browser_with):
    """US-admin-access-2.3 (security, session: user), list half: Sam calling the list Template server function directly gets 403 and no Template data. The save half is BLOCKED on template-wizard 02."""
    sam = seed(role="user", name="Sam Tester")
    ada = seed(role="admin", name="Ada Admin")
    name = "Secret Garden Party"
    try:
        seed_template(BASE, ada["user_id"], name)
    except SeedRefused as e:
        pytest.skip(f"BLOCKED: {e}")
    try:
        ada_req, sam_req = browser_with(ada).request, browser_with(sam).request
        ids, is_dev, n_chunks, capped = _server_fn_ids(sam_req)
        if not ids and is_dev:
            pytest.skip("BLOCKED: Vite dev server detected; its server function ids are not hex (run against pnpm start)")
        assert ids, (f"no server function ids found in {n_chunks} chunks of the built bundle: "
                     "the id format or the crawl changed, so this security check cannot run")
        # Identify the list function: the one that returns the seeded Template name to an admin.
        list_ids = [i for i in ids if name in ada_req.get(f"{BASE}/_serverFn/{i}", headers=_SAME_ORIGIN).text()]
        assert list_ids, ("the list Template server function was not found: the admin call never returned the seeded name"
                          + (f" (crawl cap of {_MAX_CHUNKS} chunks reached, some chunks were not read)" if capped else ""))
        for fn_id in list_ids:
            r = sam_req.get(f"{BASE}/_serverFn/{fn_id}", headers=_SAME_ORIGIN)
            assert r.status == 403, f"non-admin got {r.status}, expected 403"
            assert name not in r.text()
            assert "updatedAt" not in r.text() and "blockCount" not in r.text()
    finally:
        delete_seeded_templates(BASE, [ada["user_id"]])


def _seroval(value):
    """Encode a JSON value the way Start's client does (seroval toJSON node), so a raw POST reaches the handler."""
    if value is None:
        return {"t": 2, "s": 0}
    if value is True:
        return {"t": 2, "s": 2}
    if value is False:
        return {"t": 2, "s": 3}
    if isinstance(value, str):
        return {"t": 1, "s": value}
    if isinstance(value, (int, float)):
        return {"t": 0, "s": value}
    raise TypeError(value)


def _seroval_tree(value):
    counter = iter(range(10_000))

    def enc(v):
        if isinstance(v, dict):
            i = next(counter)
            return {"t": 10, "i": i, "p": {"k": list(v), "v": [enc(x) for x in v.values()]}, "o": 0}
        if isinstance(v, list):
            i = next(counter)
            return {"t": 9, "i": i, "a": [enc(x) for x in v], "o": 0}
        return _seroval(v)

    return {"t": enc(value), "f": 127, "m": []}


def _save_payload(name, **extra):
    definition, _ = build_seed_content(0)
    return _seroval_tree({"data": {"name": name, "description": "", "definition": definition, **extra}})


def _post_fn(request_ctx, fn_id, payload):
    # Start reads the body as seroval JSON only for the application/json content type.
    return request_ctx.post(f"{BASE}/_serverFn/{fn_id}", data=json.dumps(payload).encode(),
                            headers={**_SAME_ORIGIN, "Content-Type": "application/json"})


def _save_fn_referenced():
    """True once any route or component (not the server module itself) imports saveTemplateDraftFn."""
    src = pathlib.Path(__file__).resolve().parents[2] / "src"
    return any("saveTemplateDraftFn" in f.read_text() for ext in ("ts", "tsx") for f in src.rglob(f"*.{ext}")
               if "server" not in f.relative_to(src).parts and ".test." not in f.name)


def _template_row(template_id):
    database_url, _ = _seed_config(BASE)
    with _psycopg().connect(database_url, autocommit=True) as conn:
        return conn.execute("SELECT name, revision, status FROM template WHERE id = %s", (template_id,)).fetchone()


def test_US_admin_access_2_3_non_admin_save_server_function_is_forbidden(auth_configured, seed, browser_with):
    """US-admin-access-2.3 (security, session: user), save half: Sam calling the save Template server function directly (create and update) gets 403 and the database is unchanged."""
    sam = seed(role="user", name="Sam Tester")
    ada = seed(role="admin", name="Ada Admin")
    try:
        existing = seed_template(BASE, ada["user_id"], "Ada Draft", block_count=0)
    except SeedRefused as e:
        pytest.skip(f"BLOCKED: {e}")
    try:
        ada_req, sam_req = browser_with(ada).request, browser_with(sam).request
        ids, is_dev, n_chunks, _capped = _server_fn_ids(sam_req)
        if not ids and is_dev:
            pytest.skip("BLOCKED: Vite dev server detected; its server function ids are not hex (run against pnpm start)")
        assert ids, f"no server function ids found in {n_chunks} chunks of the built bundle: this security check cannot run"
        # Identify the save function: the one that lets an admin create a Template (its result carries a revision).
        save_ids = []
        for fn_id in ids:
            r = _post_fn(ada_req, fn_id, _save_payload("E2E Save Probe"))
            if r.ok and "revision" in r.text():
                save_ids.append(fn_id)
        if not save_ids and not _save_fn_referenced():
            pytest.skip("BLOCKED: no route or component references saveTemplateDraftFn yet, so the build leaves it out and it "
                        "has no HTTP endpoint (template-wizard 04 is the first UI that calls it); this skip ends by itself")
        assert save_ids, "the save Template server function was not found: an admin create call never returned a revision"
        before = count_templates(BASE)
        for fn_id in save_ids:
            created = _post_fn(sam_req, fn_id, _save_payload("Sam Should Not Save"))
            assert created.status == 403, f"non-admin create got {created.status}, expected 403"
            updated = _post_fn(sam_req, fn_id, _save_payload("Sam Renamed It", id=existing, expectedRevision=0))
            assert updated.status == 403, f"non-admin update got {updated.status}, expected 403"
            assert "revision" not in created.text() + updated.text()
        assert count_templates(BASE) == before
        name, revision, status = _template_row(existing)
        assert (name, revision, status) == ("Ada Draft", 0, "draft")
    finally:
        delete_seeded_templates(BASE, [ada["user_id"], sam["user_id"]])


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
