"""template-code-checks e2e, task 01 (docs/tasks/template-code-checks/01-css-scoper-with-containment.md).

The CSS scoper is a pure module with no UI of its own, so these tests run the real module
(src/server/templates/css-scope.ts, `scopeCss`) under Node through tsx and assert on the returned CSS or
error messages. One test per scenario of US-template-code-checks-1 (1.1 to 1.11).

The Save button, the inline CSS field error and Submit blocking do not exist yet (wiring is a later task of
this feature), and the preview panel belongs to template-preview task 02. The parts of a scenario that need
them are covered by the BLOCKED tests at the end, which skip with the reason. Each scenario test asserts the
scoper result that the later UI will show.

The preview halves (Block 2 stays visible, the red box is clipped, Block 2 is not restyled) run today: the
real `renderTemplate` (with its `BASE_CONTAINMENT_CSS`) plus the scoped CSS is loaded into Chromium with
`page.set_content`, the same HTML the preview will show.

Task 06 must extend this suite to US-template-code-checks-2 to 4 and its coverage check.
"""
import json
import re

import pytest

from helpers import ROOT, run

SPEC = ROOT / "docs" / "features" / "template-code-checks.md"
TSX = ROOT / "node_modules" / ".bin" / "tsx"
SCOPE = '[data-sm-block="b1"]'

_SCRIPT = r"""
import { scopeCss } from '%s'
const input = JSON.parse(process.argv[2])
console.log(JSON.stringify(scopeCss(input.css, input.scope)))
"""


_PAGE_SCRIPT = r"""
import { scopeCss } from '%s'
import { renderTemplate } from '%s'
const input = JSON.parse(process.argv[2])
const blocks = input.blocks.map((b, i) => {
  const r = scopeCss(b.css, { kind: 'block', id: b.id })
  return {
    id: b.id, position: i, type: 'custom', name: b.id, classes: '', css: b.css,
    compiledCss: r.ok ? r.css : '', script: '', markup: b.markup, fields: [],
  }
})
const def = { version: 1, wrapper: { classes: '', css: '', compiledCss: '', script: '' }, blocks }
const out = renderTemplate(def, {}, {})
console.log(JSON.stringify({ html: '<!doctype html><html><head><style>' + out.css + '</style></head><body>' + out.html + '</body></html>' }))
"""


@pytest.fixture(scope="module")
def page_html(tmp_path_factory):
    """Factory: full HTML of a two-Block Template rendered with the real renderer and scoped CSS."""
    if not TSX.exists():
        pytest.skip("BLOCKED: node_modules missing (run pnpm install)")
    d = tmp_path_factory.mktemp("page")
    script = d / "page.mts"
    script.write_text(_PAGE_SCRIPT % ((ROOT / "src/server/templates/css-scope.ts").as_posix(), (ROOT / "src/server/render/render.ts").as_posix()))

    def go(css1, markup1="<p>Block 1 text</p>", css2="", markup2="<p>Block 2 text</p>"):
        blocks = [{"id": "b1", "css": css1, "markup": markup1}, {"id": "b2", "css": css2, "markup": markup2}]
        r = run([str(TSX), str(script), json.dumps({"blocks": blocks})])
        assert r.returncode == 0, r.stderr
        return json.loads(r.stdout)["html"]

    return go


@pytest.fixture
def page(browser):
    p = browser.new_page(viewport={"width": 800, "height": 600})
    yield p
    p.close()


def _color(page, selector):
    return page.eval_on_selector(selector, "e => getComputedStyle(e).color")


@pytest.fixture(scope="module")
def scope(tmp_path_factory):
    if not TSX.exists():
        pytest.skip("BLOCKED: node_modules missing (run pnpm install)")
    d = tmp_path_factory.mktemp("scope")
    script = d / "run.mts"
    script.write_text(_SCRIPT % (ROOT / "src/server/templates/css-scope.ts").as_posix())

    def go(css, block="b1"):
        payload = json.dumps({"css": css, "scope": {"kind": "block", "id": block}})
        r = run([str(TSX), str(script), payload])
        assert r.returncode == 0, r.stderr
        return json.loads(r.stdout)

    return go


def _messages(result):
    assert result["ok"] is False, f"expected the CSS to be rejected, got {result}"
    return [e["message"] for e in result["errors"]]


def test_US_1_1_block_css_applies_only_to_its_block(scope):
    """US-template-code-checks-1.1: `p { color: red }` is prefixed with Block 1's scope, so Block 2's paragraphs are untouched."""
    b1 = scope("p { color: red }", "b1")
    b2 = scope("p { color: blue }", "b2")
    assert b1["ok"] and b2["ok"]
    assert b1["css"].startswith(f"{SCOPE} p")
    assert '[data-sm-block="b2"]' not in b1["css"]
    assert not re.search(r"(^|})\s*p\s*{", b1["css"]), "an unscoped `p` selector would restyle other Blocks"


def test_US_1_2_body_selector_maps_to_block_area(scope):
    """US-template-code-checks-1.2: `body { background: black }` becomes a rule on the Block root only."""
    out = scope("body { background: black }")
    assert out["ok"]
    assert out["css"].startswith(SCOPE)
    assert "body" not in out["css"]


def test_US_1_3_import_is_rejected(scope):
    """US-template-code-checks-1.3: `@import` gives "@import is not allowed"."""
    assert "@import is not allowed" in _messages(scope("@import url(https://evil.example/x.css);"))


def test_US_1_4_brace_breakout_is_a_parse_error(scope):
    """US-template-code-checks-1.4: `} body { display:none } p {` is a CSS parse error and no CSS is returned."""
    out = scope("} body { display:none } p {")
    msgs = _messages(out)
    assert any(m.startswith("CSS parse error") for m in msgs), msgs
    assert "css" not in out, "a rejected input must not yield CSS that could reach the preview"


def test_US_1_5_external_url_is_rejected(scope):
    """US-template-code-checks-1.5: `url(https://tracker.example/p.gif)` gives "External URLs are not allowed"."""
    assert "External URLs are not allowed" in _messages(scope("div { background: url(https://tracker.example/p.gif) }"))


def test_US_1_6_position_fixed_is_rejected(scope):
    """US-template-code-checks-1.6: `position: fixed` gives "position: fixed is not allowed"."""
    assert "position: fixed is not allowed" in _messages(scope("div { position: fixed; inset: 0 }"))


def test_US_1_7_oversized_absolute_box_stays_inside_block_scope(scope):
    """US-template-code-checks-1.7: the absolute 5000px box is accepted but only under Block 1's scope (clipping: see BLOCKED test)."""
    out = scope(".big { position: absolute; top: 0; left: 0; width: 5000px; height: 5000px; background: red }")
    assert out["ok"]
    assert out["css"].startswith(f"{SCOPE} .big{{")
    assert "position:absolute" in out["css"]


def test_US_1_8_contain_property_is_rejected(scope):
    """US-template-code-checks-1.8: `contain: none` gives "The contain property is not allowed"."""
    assert "The contain property is not allowed" in _messages(scope("section { contain: none }"))


@pytest.mark.parametrize("css", [":root ~ section { display: none }", "body + * { display: none }"])
def test_US_1_9_sibling_combinators_after_root_are_rejected(scope, css):
    """US-template-code-checks-1.9: a sibling combinator after :root, html or body is rejected."""
    assert "Sibling combinators after :root, html or body are not allowed" in _messages(scope(css))


@pytest.mark.parametrize(
    "css,message",
    [
        ("@layer base { p { color: red } }", "@layer is not allowed"),
        ("@container (min-width: 1px) { p { color: red } }", "@container is not allowed"),
    ],
)
def test_US_1_10_layer_and_container_are_rejected(scope, css, message):
    """US-template-code-checks-1.10: `@layer` and `@container` are rejected by name."""
    assert message in _messages(scope(css))


@pytest.mark.parametrize(
    "css,part",
    [(":host p { color: red }", ":host"), (":scope ~ p {}", ":scope"), ("& p {}", "&")],
)
def test_US_1_11_host_scope_and_nesting_selectors_name_the_part(scope, css, part):
    """US-template-code-checks-1.11: `:host`, `:scope` and `&` each give an error naming the selector part."""
    msgs = _messages(scope(css))
    assert any(part in m for m in msgs), msgs


# ---- Browser halves (real renderer + scoped CSS in Chromium) ----------------------------------

def test_US_1_1_browser_block_2_paragraphs_are_not_red(page_html, page):
    """US-template-code-checks-1.1 (preview): Block 1's paragraphs are red and Block 2's are not."""
    page.set_content(page_html("p { color: red }"))
    assert _color(page, '[data-sm-block="b1"] p') == "rgb(255, 0, 0)"
    assert _color(page, '[data-sm-block="b2"] p') != "rgb(255, 0, 0)"


def test_US_1_2_browser_body_rule_blackens_only_the_block(page_html, page):
    """US-template-code-checks-1.2 (preview): only Block 1's area is black."""
    page.set_content(page_html("body { background: black }"))
    bg = lambda sel: page.eval_on_selector(sel, "e => getComputedStyle(e).backgroundColor")
    assert bg('[data-sm-block="b1"]') == "rgb(0, 0, 0)"
    assert bg('[data-sm-block="b2"]') != "rgb(0, 0, 0)"
    assert bg("body") != "rgb(0, 0, 0)"


def test_US_1_4_browser_rejected_breakout_leaves_other_blocks_visible(page_html, page):
    """US-template-code-checks-1.4 (preview): the rejected CSS is dropped and Block 2 stays visible."""
    page.set_content(page_html("} body { display:none } p {"))
    assert page.is_visible('[data-sm-block="b2"] p')
    assert page.is_visible("body")


def test_US_1_7_browser_red_box_is_clipped_to_block_1(page_html, page):
    """US-template-code-checks-1.7 (preview): the 5000px red box stays inside Block 1 and Block 2's text stays visible."""
    css = ".big { position: absolute; top: 0; left: 0; width: 5000px; height: 5000px; background: red }"
    page.set_content(page_html(css, markup1='<p>Block 1 text</p><div class="big"></div>'))
    assert page.is_visible('[data-sm-block="b2"] p')
    assert _color(page, '[data-sm-block="b2"] p') != "rgb(255, 0, 0)"
    b1 = page.locator('[data-sm-block="b1"]').bounding_box()
    # Hit-test the corner far outside Block 1: the red box must not paint there.
    far = page.evaluate("() => document.elementFromPoint(780, 590)?.className ?? ''")
    assert "big" not in far
    assert b1["width"] <= 800 and b1["height"] < 1000, b1
    assert page.evaluate("() => document.documentElement.scrollWidth") <= 800
    # Block 2's text is not covered by the box.
    t = page.locator('[data-sm-block="b2"] p').bounding_box()
    hit = page.evaluate(
        "([x, y]) => document.elementFromPoint(x, y)?.closest('[data-sm-block]')?.dataset.smBlock",
        [t["x"] + 2, t["y"] + 2],
    )
    assert hit == "b2"


@pytest.mark.parametrize("css", [":root ~ section { display: none }", "body + * { display: none }"])
def test_US_1_9_browser_block_2_stays_visible(page_html, page, css):
    """US-template-code-checks-1.9 (preview): the sibling-combinator CSS is rejected, so Block 2 stays visible."""
    page.set_content(page_html(css))
    assert page.is_visible('[data-sm-block="b2"] p')


# ---- Coverage and BLOCKED checks ------------------------------------------------------------

def test_every_scenario_of_us_1_has_a_test():
    """Coverage: each numbered scenario of US-template-code-checks-1 in the spec has a test in this file. Task 06 extends this to US-2 to US-4."""
    spec = SPEC.read_text()
    story = spec.split("**US-template-code-checks-1:")[1].split("**US-template-code-checks-2:")[0]
    count = len(re.findall(r"^\s+\d+\.\s+Given", story, re.M))
    here = open(__file__).read()
    covered = {int(m) for m in re.findall(r"def test_US_1_(\d+)_", here)}
    assert covered == set(range(1, count + 1)), (count, sorted(covered))


@pytest.mark.parametrize("scenario", ["1.1", "1.2", "1.4", "1.7", "1.9"])
def test_US_1_preview_panel_parts_blocked(scenario):
    """Preview panel half of US-template-code-checks-1.<n>: the CSS outcome runs above in Chromium; the panel itself is not built."""
    pytest.skip(f"BLOCKED: scenario {scenario} needs the preview panel (template-preview task 02) to assert the same outcome in the UI")


@pytest.mark.parametrize("scenario", ["1.3", "1.4", "1.5", "1.6", "1.8", "1.9", "1.10", "1.11"])
def test_US_1_save_ui_parts_blocked(scenario):
    """UI half of US-template-code-checks-1.<n> (error under the CSS field, Submit blocked): needs wiring into Save (later task) and the inline error UI."""
    pytest.skip(f"BLOCKED: scenario {scenario} Save and inline-error assertions need the Save wiring and UI tasks of template-code-checks")
