"""Fixtures shared by every e2e suite.

Playwright's sync API allows one running session per process, so the `pw`
fixture lives here. Suites run together (`pytest e2e/...`) then share it
instead of each starting its own, which raised "Sync API inside the asyncio loop".
"""
import os

import pytest
from playwright.sync_api import Error as PlaywrightError, sync_playwright

from helpers import SeedRefused, delete_seeded_user, seed_signed_in_session

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3000").rstrip("/")


@pytest.fixture(scope="session")
def pw():
    with sync_playwright() as p:
        yield p


# Signed-in scenarios seed a User and Session with helpers.seed_signed_in_session (ADR 0009) and skip as
# BLOCKED without the seeding env vars (e2e/README.md, "Session seeding").
# seed_signed_in_session(role="admin") and set_role share the helpers._seed_config
# guard, so they only touch a local or allow-listed developer database.

@pytest.fixture(scope="module")
def browser(pw):
    b = pw.chromium.launch()
    yield b
    b.close()


_NO_SERVER_MARKERS = ("ECONNREFUSED", "ENOTFOUND", "ERR_CONNECTION_REFUSED", "ERR_NAME_NOT_RESOLVED")


@pytest.fixture(scope="module")
def server_up(pw):
    """Skip as BLOCKED when nothing listens at E2E_BASE_URL. Timeouts and other errors still fail."""
    req = pw.request.new_context()
    try:
        req.get(f"{BASE}/api/health")
    except PlaywrightError as e:
        msg = str(e)
        if any(m in msg for m in _NO_SERVER_MARKERS):
            pytest.skip(f"BLOCKED: no server at E2E_BASE_URL ({BASE}): {msg.splitlines()[0]}")
        raise
    finally:
        req.dispose()


@pytest.fixture(scope="module")
def auth_configured(pw, server_up):
    """Skip as BLOCKED when the server has no auth config: every cookie then reads as signed out."""
    req = pw.request.new_context()
    try:
        status = req.get(f"{BASE}/api/auth/get-session").status
    finally:
        req.dispose()
    if status != 200:
        pytest.skip(f"BLOCKED: server has no auth config (/api/auth/get-session answered {status})")


@pytest.fixture
def seed():
    """Factory: seed(name=..., role="user"|"admin"|None); None leaves the role to the database default with cleanup; BLOCKED when seeding is unavailable."""
    created = []

    def make(role="user", **kwargs):
        try:
            s = seed_signed_in_session(BASE, role=role, **kwargs)
            created.append(s["user_id"])
        except SeedRefused as e:
            pytest.skip(
                f"BLOCKED: {e}. Signed-in scenarios need a local server and the seed variables "
                "(E2E_SEED_DATABASE_URL, E2E_SEED_NEON_ENDPOINT, E2E_BETTER_AUTH_SECRET; ADR 0009, e2e/README.md)"
            )
        return s

    yield make
    for user_id in created:
        delete_seeded_user(user_id, BASE)


@pytest.fixture
def browser_with(browser):
    """Factory: a fresh browser context holding one session cookie (dict with cookie_name and cookie_value)."""
    contexts = []

    def make(cookie=None):
        c = browser.new_context(viewport={"width": 1440, "height": 900})
        if cookie:
            c.add_cookies([{"name": cookie["cookie_name"], "value": cookie["cookie_value"], "url": BASE}])
        contexts.append(c)
        return c

    yield make
    for c in contexts:
        c.close()
