"""default-blocks e2e, task 02 (docs/tasks/default-blocks/02-built-in-block-markup.md).

The built-in Block markup is a pure module with no UI of its own, so the scenarios it backs run the real
modules (src/server/render/builtin.ts and render.ts) under Node through tsx and assert on the rendered html
and css. The preview panel and placeholder data/photos (tasks 04, template-preview 02) do not exist yet, so
the browser-level check of US-default-blocks-2.1 to 2.3 stays BLOCKED in test_default_blocks_task01_renderer.py;
the tests here cover the markup half: element counts, alt attributes and the Carousel's scroll CSS and no script.
Photo values are synthetic stand-ins for task 04 (same-origin /placeholders/ URLs, non-empty alt).
"""
import json
import re

import pytest

from helpers import ROOT, run

TSX = ROOT / "node_modules" / ".bin" / "tsx"

_SCRIPT = r"""
import { renderTemplate } from '%s'
import { BUILT_IN_BLOCKS, resolveBuiltInCss, resolveBuiltInFields, resolveBuiltInMarkup } from '%s'
const type = process.argv[2]
const block = { id: 'b1', position: 0, type, name: type, classes: '', css: '', compiledCss: '', script: '' }
const data = {}
for (const f of BUILT_IN_BLOCKS[type].fields) {
  data[f.name] = f.type === 'photo' ? { url: '/placeholders/' + f.name + '.jpg', alt: 'Alt ' + f.name } : 'Text ' + f.name
}
const def = { version: 1, wrapper: { classes: '', css: '', compiledCss: '', script: '' }, blocks: [block] }
const out = renderTemplate(def, { b1: data }, { resolveMarkup: resolveBuiltInMarkup, resolveFields: resolveBuiltInFields, resolveCss: resolveBuiltInCss })
console.log(JSON.stringify(out))
"""


@pytest.fixture(scope="module")
def render_builtin(tmp_path_factory):
    if not TSX.exists():
        pytest.skip("BLOCKED: node_modules missing (run pnpm install)")
    d = tmp_path_factory.mktemp("builtin")
    script = d / "run.mts"
    script.write_text(_SCRIPT % ((ROOT / "src/server/render/render.ts").as_posix(), (ROOT / "src/server/render/builtin.ts").as_posix()))

    def go(block_type):
        r = run([str(TSX), str(script), block_type])
        assert r.returncode == 0, r.stderr
        return json.loads(r.stdout)

    return go


def _imgs(html):
    return re.findall(r"<img\b[^>]*>", html)


def test_T02_US_default_blocks_2_1_markup_gallery_six_photos_with_alt(render_builtin):
    """US-default-blocks-2.1 (markup half): a Gallery Block renders 6 photos, each with non-empty alt."""
    imgs = _imgs(render_builtin("gallery")["html"])
    assert len(imgs) == 6
    for tag in imgs:
        assert re.search(r'alt="[^"]+"', tag), tag
        assert re.search(r'src="/placeholders/[^"]+"', tag), tag  # same-origin, no third-party request


def test_T02_US_default_blocks_2_2_markup_photo_grid_nine_photos(render_builtin):
    """US-default-blocks-2.2 (markup half): a 3x3 Photo Grid Block renders exactly 9 photos in a 3-column grid."""
    out = render_builtin("photoGrid")
    assert len(_imgs(out["html"])) == 9
    assert "repeat(3" in out["css"]


def test_T02_US_default_blocks_2_3_markup_carousel_scrolls_without_script(render_builtin):
    """US-default-blocks-2.3 (markup half): a Carousel Block with no Admin script has no script and scrolls horizontally by CSS."""
    out = render_builtin("carousel")
    assert out["scripts"] == []
    assert "<script" not in out["html"].lower()
    assert len(_imgs(out["html"])) == 4
    assert re.search(r"overflow-x:\s*(auto|scroll)", out["css"])
    assert re.search(r"scroll-snap-type:\s*x", out["css"])


@pytest.mark.parametrize("block_type", ["text", "timeline", "gallery", "carousel", "photoGrid"])
def test_T02_V1_built_in_markup_has_no_script_or_event_handlers(render_builtin, block_type):
    """Security rule 3: built-in markup ships no script element, event handler or style attribute."""
    out = render_builtin(block_type)
    assert out["scripts"] == []
    assert not re.search(r"<script|\son\w+=|\sstyle=", out["html"], re.I)


@pytest.mark.parametrize("block_type", ["gallery", "carousel", "photoGrid"])
def test_T02_V2_built_in_css_is_scoped_to_the_block(render_builtin, block_type):
    """Security rule 2: every block-specific built-in CSS rule has all selectors under [data-sm-block="b1"]."""
    css = render_builtin(block_type)["css"]
    # Drop the shared preamble rule, then check every rule of the block-specific CSS.
    preamble = re.match(r"\s*\[data-sm-block\]\s*\{[^}]*\}", css)
    assert preamble, css
    rules = re.findall(r"([^{}]+)\{[^{}]*\}", css[preamble.end():])
    assert rules, css
    for selector_list in rules:
        for sel in selector_list.split(","):
            assert sel.strip().startswith('[data-sm-block="b1"]'), sel
