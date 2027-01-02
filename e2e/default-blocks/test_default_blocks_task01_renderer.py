"""default-blocks e2e, task 01 (docs/tasks/default-blocks/01-shared-renderer-with-context-aware-escaping.md).

The renderer is a pure module with no UI of its own, so its Verification items run the real module
(src/server/render/render.ts) under Node through tsx and assert on the returned html, css and scripts.

Every scenario of US-default-blocks-1 and US-default-blocks-2 has one test named after its ID. The
picker (task 05), built-in markup (02), Hero preset (03), placeholder data and photos (04) and the preview
panel do not exist yet, so those tests skip as BLOCKED with the task that unblocks them (task 06 fills them in).
"""
import json
import re

import pytest

from helpers import ROOT, run

SPEC = ROOT / "docs" / "features" / "default-blocks.md"
TSX = ROOT / "node_modules" / ".bin" / "tsx"

_SCRIPT = r"""
import { renderTemplate } from '%s'
const input = JSON.parse(process.argv[2])
const out = renderTemplate(input.definition, input.data, input.options)
console.log(JSON.stringify(out))
"""


def _block(id_, position=0, **kw):
    b = dict(id=id_, position=position, type="custom", name=id_, classes="", css="", compiledCss="", script="", markup="", fields=[])
    b.update(kw)
    return b


def _definition(blocks, wrapper_script=""):
    return {"version": 1, "wrapper": {"classes": "", "css": "", "compiledCss": "", "script": wrapper_script}, "blocks": blocks}


@pytest.fixture(scope="module")
def render(tmp_path_factory):
    if not TSX.exists():
        pytest.skip("BLOCKED: node_modules missing (run pnpm install)")
    d = tmp_path_factory.mktemp("render")
    script = d / "run.mts"
    script.write_text(_SCRIPT % (ROOT / "src/server/render/render.ts").as_posix())

    def raw(definition, data=None):
        payload = json.dumps({"definition": definition, "data": data or {}, "options": {}})
        r = run([str(TSX), str(script), payload])
        assert r.returncode == 0, r.stderr
        return json.loads(r.stdout)

    def go(blocks, data=None, wrapper_script=""):
        return raw(_definition(blocks, wrapper_script), data)

    go.raw = raw
    return go


def _text_block(id_="b1", markup="<p>{{body}}</p>", **kw):
    return _block(id_, markup=markup, fields=[{"name": "body", "label": "Body", "type": "text"}], **kw)


def test_T01_V1a_markup_in_text_renders_as_text(render):
    """Task 01 verification: `<b>hi</b>` renders as text."""
    out = render([_text_block()], {"b1": {"body": "<b>hi</b>"}})
    assert "<b>hi</b>" not in out["html"]
    assert "&lt;b&gt;hi&lt;/b&gt;" in out["html"]


def test_T01_V1b_alt_value_stays_in_attribute(render):
    """Task 01 verification: alt `" onerror="alert(1)` cannot break out of the attribute."""
    blk = _block("b1", markup='<img src="{{p.url}}" alt="{{p.alt}}">', fields=[{"name": "p", "label": "P", "type": "photo"}])
    out = render([blk], {"b1": {"p": {"url": "/placeholders/a.jpg", "alt": '" onerror="alert(1)'}}})
    img = re.search(r"<img[^>]*>", out["html"]).group(0)
    assert re.fullmatch(r'<img src="[^"]*" alt="[^"]*">', img), img  # only the two author attributes exist
    assert "&quot; onerror=&quot;alert(1)" in out["html"]


@pytest.mark.parametrize("url", ["javascript:alert(1)", "data:text/html,x", "https://evil.example/a.jpg"])
def test_T01_V1c_disallowed_photo_urls_give_empty_src(render, url):
    """Task 01 verification: javascript:, data: and third-party https URLs give an empty src."""
    blk = _block("b1", markup='<img src="{{p.url}}" alt="x">', fields=[{"name": "p", "label": "P", "type": "photo"}])
    out = render([blk], {"b1": {"p": {"url": url, "alt": "x"}}})
    assert 'src=""' in out["html"]
    assert "evil.example" not in out["html"] and "javascript:" not in out["html"]


def test_T01_V2a_classes_escaped_and_block_order(render):
    """Task 01 verification: classes containing a quote are escaped; Blocks render in position order."""
    blocks = [_block("second", 1, markup="2"), _block("first", 0, markup="1", classes='x" onclick="y')]
    html = render(blocks)["html"]
    assert html.index('data-sm-block="first"') < html.index('data-sm-block="second"')
    assert 'class="x&quot; onclick=&quot;y"' in html
    assert ' onclick="y' not in html


def test_T01_V2b_unknown_placeholder_renders_empty(render):
    """Task 01 verification: a placeholder with no matching field renders as empty text."""
    out = render([_block("b1", markup="<p>[{{nope}}]</p>")])
    assert "<p>[]</p>" in out["html"]


def test_T01_V2c_scripts_strict_and_root_bound(render):
    """Task 01 verification: one script entry per script, wrapper first, strict mode, root bound to its element."""
    out = render([_block("b1", script="a()"), _block("b2", 1, script="b()")], wrapper_script="w()")
    assert len(out["scripts"]) == 3
    for s, body in zip(out["scripts"], ["w()", "a()", "b()"]):
        assert s.startswith('(function (root) {\n"use strict";\n' + body), s
        assert re.search(r"\}\)\.call\(undefined, document\.querySelector\(", s), s
    assert "[data-sm-template]" in out["scripts"][0]
    assert '[data-sm-block="b1"] > [data-sm-root]' in out["scripts"][1]
    assert '[data-sm-block="b2"] > [data-sm-root]' in out["scripts"][2]


def test_T01_V3a_anchors_get_rel(render):
    """Task 01 verification: every anchor gets rel="noopener noreferrer nofollow"."""
    out = render([_block("b1", markup='<a href="https://x.example">x</a>')])
    assert "noopener noreferrer nofollow" in out["html"]


def test_T01_V3a_author_rel_is_overridden(render):
    """Task 01 verification: an author-set rel="opener" cannot win over the forced rel (commit bac03df)."""
    out = render([_block("b1", markup='<a href="https://x.example" rel="opener">x</a>')])
    a = re.search(r"<a\b[^>]*>", out["html"]).group(0)
    assert a.index('rel="noopener noreferrer nofollow"') < a.index('rel="opener"'), a  # first rel wins in the parser


def test_T01_V3b_no_user_data_and_containment_css(render):
    """No created_by or User fields in the output; the base containment rule is always emitted with !important."""
    definition_extra = {"created_by": "u1", "email": "a@b.c"}
    blk = _text_block()
    blk.update(definition_extra)
    payload = _definition([blk])
    payload.update(definition_extra)
    out = render.raw(payload, {"b1": {"body": "hello", **definition_extra}})
    blob = json.dumps(out)
    assert "created_by" not in blob and "a@b.c" not in blob
    assert "!important" in out["css"] and "data-sm-block" in out["css"]


def test_T01_V3c_source_has_no_node_or_dom_dependencies():
    """Workers compatibility: source scan for Node/DOM imports and globals."""
    src = (ROOT / "src/server/render/render.ts").read_text()
    assert not re.search(r"from\s+['\"](node:|fs|path|crypto|buffer)", src)
    assert not re.search(r"\b(document|window|DOMParser|Buffer|process)\.", re.sub(r"`[^`]*`|'[^'\n]*'", "", src))


# --- US-default-blocks scenarios: one test per scenario ID -------------------------------------------------

def _blocked(reason):
    pytest.skip(f"BLOCKED: {reason}")


def test_US_default_blocks_1_1_picker_lists_defaults():
    """US-default-blocks-1.1: picker lists Text, Timeline, Gallery, Carousel, 3x3 Photo Grid, Hero, Custom (blank)."""
    _blocked("wizard wiring (template-wizard task 07); data half is in test_default_blocks_task05_add_block_picker.py")


def test_US_default_blocks_1_2_hero_fields_and_markup():
    """US-default-blocks-1.2: Hero has Title, Subtitle, Cover photo and markup with {{title}} and {{coverPhoto.url}}."""
    _blocked("wizard wiring (template-wizard task 07); data halves are in test_default_blocks_task03_hero_preset.py and test_default_blocks_task05_add_block_picker.py")


def test_US_default_blocks_1_3_photo_grid_hides_fields_and_markup():
    """US-default-blocks-1.3: 3x3 Photo Grid step shows only name, classes, CSS and script."""
    _blocked("wizard wiring (template-wizard task 07); data half is in test_default_blocks_task05_add_block_picker.py")


def test_US_default_blocks_1_4_custom_blank():
    """US-default-blocks-1.4: Custom (blank) has no fields, empty markup and an Add field control."""
    _blocked("wizard wiring (template-wizard task 07); data half is in test_default_blocks_task05_add_block_picker.py")


def test_US_default_blocks_1_5_duplicate_field_name():
    """US-default-blocks-1.5: a second field named `title` shows "Field names must be unique" (spec text, exact)."""
    _blocked("covered in template-wizard task 08 e2e (test_template_wizard_task08_custom_block_fields.py); the coverage check for all default-blocks IDs lives in this file")


def test_US_default_blocks_1_6_invalid_field_name():
    """US-default-blocks-1.6: field `Title!` shows "Field names start with a lowercase letter and use only letters and digits (up to 40)", and the save is rejected.

    SPEC GAP: the validator (src/server/templates/definition.ts:150) emits "Field name must start with a lowercase
    letter, use only letters and digits, and be at most 40 characters". Spec and validator must be aligned
    before task 06 fills this test in.
    """
    _blocked("covered only in part by template-wizard task 08 e2e: it asserts the validator message, not the spec wording, until spec and validator use the same message")


def test_US_default_blocks_2_1_gallery_six_photos_with_alt():
    """US-default-blocks-2.1: Gallery preview shows 6 placeholder photos with non-empty alt."""
    _blocked("the preview panel (template-preview 02); markup half is in test_default_blocks_task02_builtin_markup.py, data half in test_default_blocks_task04_placeholder_data.py")


def test_US_default_blocks_2_2_photo_grid_nine_photos():
    """US-default-blocks-2.2: 3x3 Photo Grid preview shows exactly 9 photos."""
    _blocked("the preview panel (template-preview 02); markup half is in test_default_blocks_task02_builtin_markup.py, data half in test_default_blocks_task04_placeholder_data.py")


def test_US_default_blocks_2_3_carousel_scrolls_horizontally():
    """US-default-blocks-2.3: Carousel with no Admin script scrolls horizontally."""
    _blocked("the preview panel (template-preview 02); markup half is in test_default_blocks_task02_builtin_markup.py")


def test_US_default_blocks_2_4_hero_placeholder_cover_no_third_party():
    """US-default-blocks-2.4: Hero preview shows lorem title and the cover loads from /placeholders/ with no third-party request."""
    _blocked("the preview panel (template-preview 02); data half is in test_default_blocks_task04_placeholder_data.py")


def _spec_ids():
    ids, story = [], None
    for line in SPEC.read_text().splitlines():
        m = re.match(r"\*\*US-default-blocks-(\d+):", line)
        if m:
            story = m.group(1)
            continue
        if line.startswith("## "):
            story = None
        m = re.match(r"\s+(\d+)\.\s+Given", line)
        if story and m:
            ids.append(f"{story}_{m.group(1)}")
    return ids


def test_every_spec_scenario_has_a_test():
    """Coverage: each US-default-blocks scenario in the spec has a test named after its ID."""
    ids = _spec_ids()
    assert len(ids) == 10, ids
    names = set(globals())
    missing = [i for i in ids if not any(n.startswith(f"test_US_default_blocks_{i}_") for n in names)]
    assert not missing, missing
