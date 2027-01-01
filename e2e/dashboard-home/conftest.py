"""Fixtures for the dashboard-home e2e suite (docs/features/dashboard-home.md).

browser, auth_configured, seed and browser_with live in e2e/conftest.py.
"""
import pytest


@pytest.fixture
def ctx(browser):
    c = browser.new_context(viewport={"width": 1440, "height": 900})
    yield c
    c.close()
