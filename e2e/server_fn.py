"""Raw TanStack Start server function calls for e2e suites (shared by admin-access and template-wizard).

The client bundle has no readable function names, so the save Template function is found by behaviour: it is the
only POST-only function that turns a Template-create payload into {ok: true, id: <uuid>, revision: 0} for an admin.
Functions that answer a plain GET are read functions and are never POSTed to, so the probe cannot trigger a write
in them. It still POSTs to every other id as an admin, so keep the probe payload harmless (a draft Template, removed
by delete_seeded_templates).
"""
import json
import pathlib
import re
from urllib.parse import urljoin, urlparse

from helpers import build_seed_content

UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)
_HEX_ID = re.compile(r"[`\"']([a-f0-9]{64})[`\"']")
_ASSET = re.compile(r"(?:\.{0,2}/(?:assets/)?)?[A-Za-z0-9_.]+-[A-Za-z0-9_-]{6,}\.js")
MAX_CHUNKS = 40


def same_origin(base):
    # Start rejects calls without a same-origin Origin (its CSRF check); a browser always sends one.
    return {"Origin": base}


def server_fn_ids(request_ctx, base):
    """(ids, is_dev_server, chunks_seen, cap_reached): server function ids in the public client bundle."""
    html = request_ctx.get(f"{base}/").text()
    is_dev = "/@vite/client" in html or "/@id/" in html
    seen, ids = set(), set()
    queue = [urljoin(f"{base}/", m) for m in re.findall(r'(?:src|href)="([^"]+\.js)"', html)]
    while queue and len(seen) < MAX_CHUNKS:
        url = queue.pop(0)
        if url in seen or urlparse(url).netloc != urlparse(base).netloc:
            continue
        seen.add(url)
        r = request_ctx.get(url)
        if not r.ok:
            continue
        body = r.text()
        ids.update(_HEX_ID.findall(body))
        queue.extend(urljoin(url, m) for m in _ASSET.findall(body))
    return sorted(ids), is_dev, len(seen), bool(queue)


def _seroval(value):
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


def seroval_tree(value):
    """Encode a JSON value the way Start's client does (seroval toJSON node), so a raw POST reaches the handler."""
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


def _dec(node):
    if not isinstance(node, dict):
        return node
    if "p" in node:
        return {k: _dec(v) for k, v in zip(node["p"]["k"], node["p"]["v"])}
    if "a" in node:
        return [_dec(x) for x in node["a"]]
    if node.get("t") == 2:
        return {0: None, 2: True, 3: False}.get(node.get("s"))
    return node.get("s")


class ServerFnError(Exception):
    """The server function threw: the response carried an `error` key instead of `result`."""


def decode_result(text):
    """The handler's return value from a server function response body.

    Start serializes the whole envelope `{result: <return value>}` (or `{error: <thrown value>}` when the handler
    threw) as one seroval object, so unwrap `result` from the root. Returns None if the body is not that envelope;
    raises ServerFnError on an `error` envelope.
    """
    try:
        root = _dec(json.loads(text))
    except ValueError:
        return None
    if not isinstance(root, dict):
        return None
    if "error" in root:
        raise ServerFnError(root["error"])
    return root.get("result")


def save_payload(name, definition=None, **extra):
    """Seroval body of a save call; definition defaults to the 0-Block seed definition."""
    if definition is None:
        definition, _ = build_seed_content(0)
    return seroval_tree({"data": {"name": name, "description": "", "definition": definition, **extra}})


def post_fn(request_ctx, base, fn_id, payload):
    # Start reads the body as seroval JSON only for the application/json content type.
    return request_ctx.post(f"{base}/_serverFn/{fn_id}", data=json.dumps(payload).encode(),
                            headers={**same_origin(base), "Content-Type": "application/json"})


def is_create_result(result):
    return (isinstance(result, dict) and result.get("ok") is True and isinstance(result.get("id"), str)
            and bool(UUID.match(result["id"])) and type(result.get("revision")) is int and result["revision"] == 0)


def find_save_fn_ids(admin_req, base, ids, name="E2E Save Probe"):
    """Ids of the save Template function: POST-only (a GET is not 2xx) and answers a create with id + revision 0."""
    # Review this probe whenever another POST server function with side effects is added. Last checked with
    # submitTemplateForReviewFn (second POST function): a create payload has no templateId, so it fails validation
    # and writes nothing. The probe POSTs a create Template payload to every POST-only id.
    found = []
    for fn_id in ids:
        if admin_req.get(f"{base}/_serverFn/{fn_id}", headers=same_origin(base)).ok:
            continue  # a read function: never POST to it
        r = post_fn(admin_req, base, fn_id, save_payload(name))
        if not r.ok:
            continue
        try:
            result = decode_result(r.text())
        except ServerFnError:
            continue
        if is_create_result(result):
            found.append(fn_id)
    return found


def save_fn_referenced(repo_root):
    """True once any route or component (not the server modules) references saveTemplateDraftFn."""
    src = pathlib.Path(repo_root) / "src"
    return any("saveTemplateDraftFn" in f.read_text() for ext in ("ts", "tsx") for f in src.rglob(f"*.{ext}")
               if "server" not in f.relative_to(src).parts and ".test." not in f.name)
