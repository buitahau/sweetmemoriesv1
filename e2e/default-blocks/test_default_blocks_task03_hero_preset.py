"""default-blocks e2e, task 03 (docs/tasks/default-blocks/03-hero-starter-preset.md).

The Hero starter preset is pure data (src/server/render/presets.ts) with no UI of its own, so the scenarios
it backs run the real modules under Node through tsx. The picker (task 05) and placeholder data (task 04)
do not exist yet, so the browser-level half of US-default-blocks-1.2 and 2.4 stays BLOCKED in
test_default_blocks_task01_renderer.py; the tests here cover the preset half.
The markup checker and CSS scoper do not exist yet (code-checks 01 and 03): that item is BLOCKED below.
"""
import json
import re

import pytest

from helpers import ROOT, run

TSX = ROOT / "node_modules" / ".bin" / "tsx"

_SCRIPT = r"""
import { renderTemplate } from '%s'
import { HERO_PRESET } from '%s'
const out = { preset: HERO_PRESET }
const block = { id: 'b1', position: 0, ...HERO_PRESET, compiledCss: '' }
const def = { version: 1, wrapper: { classes: '', css: '', compiledCss: '', script: '' }, blocks: [block] }
const data = { b1: { title: 'Lorem ipsum', subtitle: 'Dolor sit amet', coverPhoto: { url: '/placeholders/cover.jpg', alt: 'Cover' } } }
out.rendered = renderTemplate(def, data, {})
console.log(JSON.stringify(out))
"""


@pytest.fixture(scope="module")
def hero(tmp_path_factory):
    if not TSX.exists():
        pytest.skip("BLOCKED: node_modules missing (run pnpm install)")
    script = tmp_path_factory.mktemp("hero") / "run.mts"
    script.write_text(_SCRIPT % ((ROOT / "src/server/render/render.ts").as_posix(), (ROOT / "src/server/render/presets.ts").as_posix()))
    r = run([str(TSX), str(script)])
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


@pytest.fixture(scope="module")
def hero_xss(tmp_path_factory):
    if not TSX.exists():
        pytest.skip("BLOCKED: node_modules missing (run pnpm install)")
    script = tmp_path_factory.mktemp("heroxss") / "run.mts"
    script.write_text(
        (_SCRIPT % ((ROOT / "src/server/render/render.ts").as_posix(), (ROOT / "src/server/render/presets.ts").as_posix()))
        .replace("'Lorem ipsum'", "'<script>alert(1)</script>'")
        .replace("'/placeholders/cover.jpg'", "'javascript:alert(1)'")
    )
    r = run([str(TSX), str(script)])
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_T03_US_default_blocks_1_2_hero_preset_fields_and_markup(hero):
    """US-default-blocks-1.2 (preset half): Hero is a custom Block with Title, Subtitle (text), Cover photo (photo) and editable markup."""
    p = hero["preset"]
    assert p["type"] == "custom"
    assert [(f["name"], f["label"], f["type"]) for f in p["fields"]] == [
        ("title", "Title", "text"),
        ("subtitle", "Subtitle", "text"),
        ("coverPhoto", "Cover photo", "photo"),
    ]
    assert "{{title}}" in p["markup"]
    assert "{{coverPhoto.url}}" in p["markup"]


def test_T03_US_default_blocks_2_4_hero_renders_title_and_same_origin_cover(hero):
    """US-default-blocks-2.4 (preset half): rendered Hero shows the title and a same-origin cover image, no third-party request."""
    html = hero["rendered"]["html"]
    assert "Lorem ipsum" in html
    srcs = re.findall(r'<img\b[^>]*\bsrc="([^"]*)"', html)
    assert srcs == ["/placeholders/cover.jpg"]
    assert not re.search(r"https?://", html)


def test_T03_hero_has_no_script_and_is_wrapped_and_scoped(hero):
    """Security: the Hero preset carries no script, renders inside section[data-sm-block] > div[data-sm-root]."""
    assert hero["preset"]["script"] == ""
    assert hero["rendered"]["scripts"] == []
    assert re.search(r"<section[^>]*data-sm-block[^>]*>\s*<div[^>]*data-sm-root", hero["rendered"]["html"])


def test_T03_hero_escapes_title_markup(hero_xss):
    """Security: a title containing HTML is escaped in the rendered Hero, and a javascript: cover URL is dropped."""
    html = hero_xss["rendered"]["html"]
    assert "<script" not in html.lower()
    assert "&lt;script&gt;" in html
    assert "javascript:" not in html


@pytest.mark.skip(reason="BLOCKED: markup checker and CSS scoper do not exist yet (code-checks 01 and 03)")
def test_T03_hero_passes_markup_checker_and_css_scoper():
    """Task 03 Verification: the preset passes the markup checker and the CSS scoper."""
