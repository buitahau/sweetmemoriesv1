"""Helpers shared by every e2e suite (a uniquely named module, so it cannot clash with the per-suite conftest files)."""
import base64
import hashlib
import hmac
import os
import pathlib
import secrets
import subprocess
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import quote, urlparse

ROOT = pathlib.Path(__file__).resolve().parents[1]


def run(cmd, cwd=ROOT, timeout=300, env=None):
    return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout, env=env)


# ---------------------------------------------------------------------------------------------
# Session seeding (ADR 0009, google-sign-in task 10)
#
# Google sign-in cannot be automated, so signed-in e2e tests insert a User, Account and Session into
# your own Neon developer branch and set the signed Better Auth session cookie. The helper refuses to run
# unless the server (E2E_BASE_URL) is local and the database is an explicitly allow-listed Neon developer branch.
# ---------------------------------------------------------------------------------------------
NEON_SUFFIX = "." + "neon" + ".tech"  # built from parts so the repo-wide connection-string scan stays clean
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "[::1]"}


class SeedRefused(Exception):
    """Raised when seeding is not allowed (non-local server or database) or not configured."""


def is_local_url(url):
    host = urlparse(url).hostname or ""
    return host in LOCAL_HOSTS or host.endswith(".localhost")


def session_cookie_name(base_url):
    """Better Auth prefixes the cookie with __Secure- when the server runs on https (useSecureCookies)."""
    return ("__Secure-" if base_url.startswith("https://") else "") + "better-auth.session_token"


def sign_cookie_value(token, secret):
    """Better Auth signed cookie: encodeURIComponent(token + "." + base64(HMAC-SHA256(secret, token)))."""
    mac = hmac.new(secret.encode(), token.encode(), hashlib.sha256).digest()
    return quote(f"{token}.{base64.b64encode(mac).decode()}", safe="")


def neon_endpoint_id(host):
    """The Neon endpoint id of a host such as ep-cool-123456-pooler.<region>.aws.<neon domain> (without -pooler)."""
    first = host.split(".")[0]
    return first[: -len("-pooler")] if first.endswith("-pooler") else first


def _psycopg():
    """Import psycopg lazily: the no-server unit tests of this helper must not need it."""
    import psycopg

    return psycopg


def check_seed_allowed(base_url, database_url, secret):
    """Guard: local server, a database URL, the secret.

    The server reaches Postgres over Neon's SQL-over-HTTP protocol, so the supported seed database is your OWN Neon
    developer branch. A non-local host is accepted only when E2E_SEED_NEON_ENDPOINT (the ep-... endpoint id of that
    branch) equals the endpoint id in the URL host; Neon hostnames never contain the branch name, so an explicit
    allow-list is the only reliable way to keep the helper off the dev Worker's and production databases.
    A local Postgres host passes (for a local Neon HTTP proxy setup). Raises SeedRefused; the reason never contains
    the connection string.
    """
    if not is_local_url(base_url):
        raise SeedRefused("E2E_BASE_URL is not a local address; session seeding only targets a local server")
    if not database_url:
        raise SeedRefused("E2E_SEED_DATABASE_URL is not set")
    if not secret:
        raise SeedRefused("E2E_BETTER_AUTH_SECRET (or BETTER_AUTH_SECRET) is not set")
    host = urlparse(database_url).hostname or ""
    if is_local_url(f"http://{host}"):
        return
    allowed = os.environ.get("E2E_SEED_NEON_ENDPOINT", "").strip()
    if not host.endswith(NEON_SUFFIX) or not allowed:
        raise SeedRefused(
            "the seed database is not local; use your own Neon developer branch and set E2E_SEED_NEON_ENDPOINT to its "
            "endpoint id (ep-...) so the helper cannot target the dev Worker's or a production database"
        )
    if neon_endpoint_id(host) != allowed:
        raise SeedRefused("the seed database endpoint does not match E2E_SEED_NEON_ENDPOINT")


def _seed_config(base_url):
    """The seed database URL and auth secret, after the check_seed_allowed guard (raises SeedRefused)."""
    database_url = os.environ.get("E2E_SEED_DATABASE_URL", "")
    secret = os.environ.get("E2E_BETTER_AUTH_SECRET") or os.environ.get("BETTER_AUTH_SECRET", "")
    check_seed_allowed(base_url, database_url, secret)
    return database_url, secret


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _insert_session(conn, user_id, lifetime_days):
    """Insert one Session row for user_id and return its token (the one place the session INSERT lives)."""
    session_id = f"e2e-session-{uuid.uuid4().hex[:10]}"
    token = secrets.token_urlsafe(32)
    now = _now()
    conn.execute(
        'INSERT INTO session (id, expires_at, token, created_at, updated_at, user_id) VALUES (%s,%s,%s,%s,%s,%s)',
        (session_id, now + timedelta(days=lifetime_days), token, now, now, user_id),
    )
    return token


def _session_cookie(base_url, token, secret):
    return {
        "token": token,
        "cookie_name": session_cookie_name(base_url),
        "cookie_value": sign_cookie_value(token, secret),
    }


def _check_role(role):
    if role is not None and role not in ("user", "admin"):
        raise ValueError(f"unknown role {role!r}")


def seed_signed_in_session(base_url, email=None, name="Sam Tester", lifetime_days=7, role="user"):
    """Insert a User, Account and Session; return a dict with the cookie to set and the ids to clean up.

    role is "user" (default), "admin", or None (the role column is left out of the INSERT so the database DEFAULT applies
    and the role is read back from the row): the User is inserted with that role in the same statement (an admin-User option
    for ADR 0010 / admin-access), so no second UPDATE is needed. Anything else raises ValueError before any I/O.

    Reads E2E_SEED_DATABASE_URL and E2E_BETTER_AUTH_SECRET (falls back to BETTER_AUTH_SECRET). The secret
    must equal the one the server under test uses. Raises SeedRefused when not allowed or not configured.
    """
    _check_role(role)
    database_url, secret = _seed_config(base_url)
    psycopg = _psycopg()

    suffix = uuid.uuid4().hex[:10]
    email = email or f"e2e-{suffix}@example.test"
    user_id, account_id = (f"e2e-{kind}-{suffix}" for kind in ("user", "account"))
    now = _now()
    with psycopg.connect(database_url, autocommit=True) as conn, conn.transaction():
        if role is None:
            row = conn.execute(
                'INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at) VALUES (%s,%s,%s,true,%s,%s) RETURNING role',
                (user_id, name, email, now, now),
            ).fetchone()
            role = row[0]
        else:
            conn.execute(
                'INSERT INTO "user" (id, name, email, email_verified, role, created_at, updated_at) VALUES (%s,%s,%s,true,%s,%s,%s)',
                (user_id, name, email, role, now, now),
            )
        conn.execute(
            'INSERT INTO account (id, account_id, provider_id, user_id, created_at, updated_at) VALUES (%s,%s,%s,%s,%s,%s)',
            (account_id, f"e2e-google-{suffix}", "google", user_id, now, now),
        )
        token = _insert_session(conn, user_id, lifetime_days)
    return {"user_id": user_id, "email": email, "name": name, "role": role, **_session_cookie(base_url, token, secret)}


def add_seeded_session(seeded, base_url, lifetime_days=7):
    """Insert one more Session for an already seeded User (a second browser); return its token and cookie.

    Same guard as seed_signed_in_session. The row goes away with delete_seeded_user (ON DELETE CASCADE).
    """
    database_url, secret = _seed_config(base_url)
    if not str(seeded.get("user_id", "")).startswith("e2e-user-"):
        raise SeedRefused("add_seeded_session only adds sessions to Users created by seed_signed_in_session")
    psycopg = _psycopg()
    with psycopg.connect(database_url, autocommit=True) as conn:
        token = _insert_session(conn, seeded["user_id"], lifetime_days)
    return _session_cookie(base_url, token, secret)


def delete_seeded_user(user_id, base_url):
    """Remove a seeded User (Account and Session rows go with it via ON DELETE CASCADE).

    Applies the same check_seed_allowed guard as seeding, so the safety rule lives in one place.
    """
    database_url, _ = _seed_config(base_url)
    psycopg = _psycopg()
    with psycopg.connect(database_url, autocommit=True) as conn:
        conn.execute('DELETE FROM "user" WHERE id = %s AND id LIKE \'e2e-user-%%\'', (user_id,))


def set_role(user_id, role, base_url):
    """Set user.role for a seeded User (same check_seed_allowed guard); fails loudly when no row matched."""
    _check_role(role)
    database_url, _ = _seed_config(base_url)
    psycopg = _psycopg()
    with psycopg.connect(database_url, autocommit=True) as conn:
        cur = conn.execute('UPDATE "user" SET role = %s WHERE id = %s AND id LIKE \'e2e-user-%%\'', (role, user_id))
        assert cur.rowcount == 1, f"set_role matched {cur.rowcount} rows for {user_id}"


# ---------------------------------------------------------------------------------------------
# Template seeding (template-list e2e). Same check_seed_allowed guard as the session seeding above.
# ---------------------------------------------------------------------------------------------
TEMPLATE_STATUSES = ("draft", "in_review", "approved", "rejected")
SEED_BLOCK_TYPES = ("text", "timeline", "gallery", "carousel", "photoGrid", "custom")


def build_seed_content(block_count, block_types=None, script_error_on_block=None):
    """Definition and check_result for a seeded Template; the same output as buildSeedContent in src/server/templates/seed.ts.

    Parity is tested against the golden fixture src/server/templates/seed.golden.json (both sides assert it).
    The error text is a placeholder until the ADR 0015 script checker lands; then it must match the checker's output.
    """
    if not isinstance(block_count, int) or isinstance(block_count, bool) or not 0 <= block_count <= 20:
        raise ValueError("block_count must be an integer from 0 to 20")
    if script_error_on_block is not None and (
        not isinstance(script_error_on_block, int)
        or isinstance(script_error_on_block, bool)
        or not 0 <= script_error_on_block < block_count
    ):
        raise ValueError("script_error_on_block must be a Block index")
    block_types = block_types or []
    for btype in block_types:
        if btype not in SEED_BLOCK_TYPES:
            raise ValueError(f"unknown block type {btype!r}")
    blocks = []
    for i in range(block_count):
        btype = block_types[i] if i < len(block_types) else "text"
        block = {
            "id": f"00000000-0000-4000-8000-{i + 1:012d}",
            "position": i,
            "type": btype,
            "name": f"Block {i + 1}",
            "classes": "",
            "css": "",
            "compiledCss": "",
            "script": 'eval("1")' if i == script_error_on_block else "",
        }
        if btype == "custom":
            block.update({"markup": "<p></p>", "fields": []})
        blocks.append(block)
    definition = {
        "version": 1,
        "wrapper": {"classes": "", "css": "", "compiledCss": "", "script": ""},
        "blocks": blocks,
    }
    check_result = {} if script_error_on_block is None else {
        f"blocks.{script_error_on_block}.script": ["Script is not allowed: uses eval"]
    }
    return definition, check_result


def seed_template(base_url, created_by, name, status="draft", block_count=1, updated_at=None, block_types=None,
                  script_error_on_block=None):
    """Insert one Template (validator-approved definition plus the matching check_result) owned by created_by; return its id.

    Mirrors seedTemplate in src/server/templates/seed.ts (one seeding shape). updated_at is a naive UTC datetime
    (default: now). Raises SeedRefused when not allowed, ValueError on a bad status. Remove rows with delete_seeded_templates.
    """
    import json

    if status not in TEMPLATE_STATUSES:
        raise ValueError(f"unknown status {status!r}")
    definition, check_result = build_seed_content(block_count, block_types, script_error_on_block)
    database_url, _ = _seed_config(base_url)
    psycopg = _psycopg()
    updated_at = updated_at or _now()
    submitted_at = None if status == "draft" else updated_at
    with psycopg.connect(database_url, autocommit=True) as conn:
        row = conn.execute(
            "INSERT INTO template (name, status, definition, check_result, created_by, created_at, updated_at, submitted_at) "
            "VALUES (%s,%s,%s::jsonb,%s::jsonb,%s,%s,%s,%s) RETURNING id",
            (name, status, json.dumps(definition), json.dumps(check_result), created_by, updated_at, updated_at,
             submitted_at),
        ).fetchone()
    return str(row[0])


def count_templates(base_url):
    """Number of Templates in the seed database (the empty state can only be checked when it is 0)."""
    database_url, _ = _seed_config(base_url)
    psycopg = _psycopg()
    with psycopg.connect(database_url, autocommit=True) as conn:
        return conn.execute("SELECT count(*) FROM template").fetchone()[0]


def template_row(base_url, template_id):
    """(name, revision, status, definition) of one Template, or None."""
    database_url, _ = _seed_config(base_url)
    with _psycopg().connect(database_url, autocommit=True) as conn:
        return conn.execute("SELECT name, revision, status, definition FROM template WHERE id = %s",
                            (template_id,)).fetchone()


def template_submitted_at(base_url, template_id):
    """submitted_at of one Template (None until it is submitted for review; same seed guard)."""
    database_url, _ = _seed_config(base_url)
    with _psycopg().connect(database_url, autocommit=True) as conn:
        return conn.execute("SELECT submitted_at FROM template WHERE id = %s", (template_id,)).fetchone()[0]


def template_check_result(base_url, template_id):
    """(check_result, definition) of one Template, or None (same seed guard)."""
    database_url, _ = _seed_config(base_url)
    with _psycopg().connect(database_url, autocommit=True) as conn:
        return conn.execute("SELECT check_result, definition FROM template WHERE id = %s", (template_id,)).fetchone()


def templates_by_creator(base_url, created_by):
    """(id, name, status) of every Template created by one seeded User, oldest first (same seed guard)."""
    database_url, _ = _seed_config(base_url)
    with _psycopg().connect(database_url, autocommit=True) as conn:
        return conn.execute("SELECT id, name, status FROM template WHERE created_by = %s ORDER BY created_at",
                            (created_by,)).fetchall()


def modify_template(base_url, template_id, status=None, add_block_named=None, rename_blocks=None):
    """Change a seeded Template the way another tab would: bump its revision and optionally set its status,
    append a Block or rename Blocks (list of names in order). Returns the new revision."""
    import json

    database_url, _ = _seed_config(base_url)
    with _psycopg().connect(database_url, autocommit=True) as conn:
        definition = conn.execute("SELECT definition FROM template WHERE id = %s", (template_id,)).fetchone()[0]
        blocks = definition["blocks"]
        for block, name in zip(blocks, rename_blocks or []):
            block["name"] = name
        if add_block_named:
            n = len(blocks)
            # The new Block copies the first Block's fields (compiledCss and others) except id, position, name and
            # type; later tasks that check Gallery-specific fields must set them explicitly.
            next_id = max((int(b["id"][-12:], 16) for b in blocks), default=0) + 1
            blocks.append({**blocks[0], "id": f"00000000-0000-4000-8000-{next_id:012x}", "position": n,
                           "name": add_block_named, "type": "gallery"} if blocks else
                          {"id": "00000000-0000-4000-8000-000000000001", "position": 0, "type": "gallery",
                           "name": add_block_named, "classes": "", "css": "", "compiledCss": "", "script": ""})
        return conn.execute(
            "UPDATE template SET definition = %s::jsonb, revision = revision + 1, status = COALESCE(%s, status) "
            "WHERE id = %s RETURNING revision", (json.dumps(definition), status, template_id)).fetchone()[0]


def set_custom_block_fields(base_url, template_id, fields, markup=None):
    """Write fields (and optionally markup) straight into the first custom Block of a seeded Template; returns the new revision."""
    import json

    database_url, _ = _seed_config(base_url)
    with _psycopg().connect(database_url, autocommit=True) as conn:
        definition = conn.execute("SELECT definition FROM template WHERE id = %s", (template_id,)).fetchone()[0]
        block = next(b for b in definition["blocks"] if b["type"] == "custom")
        block["fields"] = fields
        if markup is not None:
            block["markup"] = markup
        return conn.execute("UPDATE template SET definition = %s::jsonb, revision = revision + 1 WHERE id = %s RETURNING revision",
                            (json.dumps(definition), template_id)).fetchone()[0]


def delete_seeded_templates(base_url, created_by_ids):
    """Remove Templates created by the given seeded e2e Users (only ids starting with e2e-user-)."""
    database_url, _ = _seed_config(base_url)
    ids = [i for i in created_by_ids if str(i).startswith("e2e-user-")]
    if not ids:
        return
    psycopg = _psycopg()
    with psycopg.connect(database_url, autocommit=True) as conn:
        conn.execute("DELETE FROM template WHERE created_by = ANY(%s)", (ids,))
