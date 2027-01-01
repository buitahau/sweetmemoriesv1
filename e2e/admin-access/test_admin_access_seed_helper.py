"""Unit checks of the admin-User option of helpers.seed_signed_in_session (admin-access task 03).
No browser, server or database (a fake connection stands in for psycopg)."""
import types

import pytest

import helpers
from helpers import SeedRefused, seed_signed_in_session, set_role

LOCAL = "http://localhost:3000"


class _FakeCur:
    rowcount = 1


class _FakeConn:
    def __init__(self):
        self.calls = []

    def execute(self, sql, params=None):
        self.calls.append((sql, params))
        return _FakeCur()

    def transaction(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


@pytest.fixture
def fake_db(monkeypatch):
    conn = _FakeConn()
    monkeypatch.setenv("E2E_SEED_DATABASE_URL", "postgres" + "ql://u:p@localhost:5432/t")
    monkeypatch.setenv("E2E_BETTER_AUTH_SECRET", "s")
    monkeypatch.setattr(helpers, "_psycopg", lambda: types.SimpleNamespace(connect=lambda *a, **k: conn))
    return conn


def _user_insert(conn):
    [(sql, params)] = [c for c in conn.calls if c[0].startswith('INSERT INTO "user"')]
    return sql, params


def _user_insert_role(conn):
    """Return the param bound to the 'role' column; fails if column order and placeholder order disagree."""
    sql, params = _user_insert(conn)
    head, _, values = sql.partition("VALUES")
    cols = [c.strip().strip('"') for c in head[head.index("(") + 1 : head.rindex(")")].split(",")]
    slots = [v.strip() for v in values.strip().strip("()").split(",")]
    assert len(cols) == len(slots)
    i = cols.index("role")
    assert slots[i] == "%s"
    return [params[slots[:i].count("%s")]]


def test_default_role_is_user(fake_db):
    seeded = seed_signed_in_session(LOCAL)
    assert _user_insert_role(fake_db) == ["user"] and seeded["role"] == "user"


def test_admin_option_inserts_role_admin(fake_db):
    seeded = seed_signed_in_session(LOCAL, role="admin", name="Ada Admin")
    assert _user_insert_role(fake_db) == ["admin"] and seeded["role"] == "admin" and seeded["name"] == "Ada Admin"
    assert seeded["user_id"].startswith("e2e-user-")


def test_unknown_role_is_rejected_before_any_io(fake_db):
    with pytest.raises(ValueError, match="superuser"):
        seed_signed_in_session(LOCAL, role="superuser")
    assert fake_db.calls == []


@pytest.mark.parametrize("role", ["user", "admin"])
def test_admin_option_still_refuses_non_local_server(monkeypatch, role):
    monkeypatch.setenv("E2E_SEED_DATABASE_URL", "postgres" + "ql://u:p@localhost:5432/t")
    monkeypatch.setenv("E2E_BETTER_AUTH_SECRET", "s")
    with pytest.raises(SeedRefused, match="E2E_BASE_URL"):
        seed_signed_in_session("https://sweetmemories.com", role=role)


def test_admin_option_still_refuses_non_allow_listed_neon(monkeypatch):
    monkeypatch.setenv("E2E_SEED_DATABASE_URL", "postgres" + "ql://u:p@ep-cool-1-pooler.eu." + "neon" + ".tech/db")
    monkeypatch.setenv("E2E_BETTER_AUTH_SECRET", "s")
    monkeypatch.delenv("E2E_SEED_NEON_ENDPOINT", raising=False)
    with pytest.raises(SeedRefused, match="not local"):
        seed_signed_in_session(LOCAL, role="admin")


def test_set_role_rejects_unknown_role_and_only_touches_seeded_users(fake_db):
    with pytest.raises(ValueError):
        set_role("e2e-user-1", "root", LOCAL)
    set_role("e2e-user-1", "admin", LOCAL)
    sql, params = fake_db.calls[-1]
    assert "e2e-user-%" in sql and params == ("admin", "e2e-user-1")
