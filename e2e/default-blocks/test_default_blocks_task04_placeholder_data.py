"""default-blocks e2e, task 04 (docs/tasks/default-blocks/04-placeholder-data-and-photos.md).

Placeholder data is a pure module (src/server/render/placeholders.ts) and the 9 photos are static files served
by the Worker under /placeholders/. The preview panel does not exist yet, so the browser-level half of
US-default-blocks-2.1, 2.2 and 2.4 stays BLOCKED in test_default_blocks_task01_renderer.py. The tests here cover
the data half (run under Node through tsx: deterministic output, same-origin photo URLs, non-empty alt, counts)
and the served-file half (GET /placeholders/N.jpg from E2E_BASE_URL, no cookies, no third-party host).
"""
import json
import re

import pytest

from conftest import BASE
from helpers import ROOT, run

TSX = ROOT / "node_modules" / ".bin" / "tsx"

_SCRIPT = r"""
import { renderTemplate } from '%s'
import { BUILT_IN_BLOCKS, resolveBuiltInCss, resolveBuiltInFields, resolveBuiltInMarkup } from '%s'
import { HERO_PRESET } from '%s'
import { placeholderDataForBlock, placeholderRenderData, PLACEHOLDER_PHOTOS } from '%s'
const wrapper = { classes: '', css: '', compiledCss: '', script: '' }
const hooks = { resolveMarkup: resolveBuiltInMarkup, resolveFields: resolveBuiltInFields, resolveCss: resolveBuiltInCss }
const mk = (id, type) => ({ id, position: 0, type, name: type, classes: '', css: '', compiledCss: '', script: '' })
const out = { photos: PLACEHOLDER_PHOTOS }
out.types = {}
for (const t of Object.keys(BUILT_IN_BLOCKS)) {
  const b = mk('b1', t)
  const data = placeholderRenderData([b])
  const again = placeholderRenderData([b])
  out.types[t] = {
    same: JSON.stringify(data) === JSON.stringify(again),
    html: renderTemplate({ version: 1, wrapper, blocks: [b] }, data, hooks).html,
  }
}
const hero = { id: 'h1', position: 0, ...HERO_PRESET, compiledCss: '' }
const hdata = placeholderRenderData([hero])
out.hero = {
  data: hdata,
  same: JSON.stringify(hdata) === JSON.stringify(placeholderRenderData([hero])),
  html: renderTemplate({ version: 1, wrapper, blocks: [hero] }, hdata, {}).html,
}
console.log(JSON.stringify(out))
"""


@pytest.fixture(scope="module")
def out(tmp_path_factory):
    if not TSX.exists():
        pytest.skip("BLOCKED: node_modules missing (run pnpm install)")
    d = tmp_path_factory.mktemp("placeholders")
    script = d / "run.mts"
    script.write_text(_SCRIPT % tuple((ROOT / p).as_posix() for p in (
        "src/server/render/render.ts", "src/server/render/builtin.ts",
        "src/server/render/presets.ts", "src/server/render/placeholders.ts")))
    r = run([str(TSX), str(script)])
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def _imgs(html):
    return re.findall(r"<img\b[^>]*>", html)


def test_T04_US_default_blocks_2_1_gallery_previews_six_placeholder_photos_with_alt(out):
    """US-default-blocks-2.1 (data half): a Gallery Block with placeholder data shows 6 Photos, each with alt."""
    imgs = _imgs(out["types"]["gallery"]["html"])
    assert len(imgs) == 6
    for tag in imgs:
        assert re.search(r'alt="[^"]+"', tag), tag
        assert re.search(r'src="/placeholders/[1-9]\.jpg"', tag), tag


def test_T04_US_default_blocks_2_2_photo_grid_previews_nine_placeholder_photos(out):
    """US-default-blocks-2.2 (data half): a 3x3 Photo Grid Block with placeholder data shows exactly 9 Photos."""
    imgs = _imgs(out["types"]["photoGrid"]["html"])
    assert len(imgs) == 9
    assert len({re.search(r'src="([^"]+)"', t).group(1) for t in imgs}) == 9


def test_T04_US_default_blocks_2_4_hero_previews_lorem_title_and_same_origin_cover(out):
    """US-default-blocks-2.4 (data half): Hero placeholder title is lorem text, cover Photo is same-origin."""
    data = out["hero"]["data"][next(iter(out["hero"]["data"]))]
    assert re.match(r"^[A-Z][a-z]+( [a-z]+)*$", data["title"])
    assert data["coverPhoto"]["url"].startswith("/placeholders/")
    html = out["hero"]["html"]
    assert data["title"] in html
    assert not re.search(r"(src|href)=\"(https?:)?//", html)  # no third-party request


def test_T04_US_default_blocks_2_x_placeholder_data_is_deterministic(out):
    """US-default-blocks-2 (edge): the same Blocks always get the same placeholder data."""
    assert out["hero"]["same"]
    assert all(v["same"] for v in out["types"].values())


def test_T04_US_default_blocks_2_x_every_placeholder_photo_url_is_same_origin(out):
    """US-default-blocks-2 (security): 9 bundled Photos, all under /placeholders/, none third-party, alt set."""
    photos = out["photos"]
    assert [p["url"] for p in photos] == [f"/placeholders/{n}.jpg" for n in range(1, 10)]
    assert all(p["alt"].strip() for p in photos)


@pytest.mark.parametrize("n", range(1, 10))
def test_T04_US_default_blocks_2_x_placeholder_photo_is_served(pw, server_up, n):
    """US-default-blocks-2.4 (happy): GET /placeholders/N.jpg returns 200 as an image, with no cookies set."""
    req = pw.request.new_context()
    try:
        r = req.get(f"{BASE}/placeholders/{n}.jpg")
        assert r.status == 200
        assert r.headers["content-type"].startswith("image/jpeg")
        assert "set-cookie" not in r.headers
        assert len(r.body()) > 0
    finally:
        req.dispose()


def test_T04_US_default_blocks_2_x_unknown_placeholder_is_not_served(pw, server_up):
    """US-default-blocks-2 (failure): a Photo outside the 9 bundled ones is not an image."""
    req = pw.request.new_context()
    try:
        r = req.get(f"{BASE}/placeholders/10.jpg")
        assert not r.headers.get("content-type", "").startswith("image/")
    finally:
        req.dispose()
