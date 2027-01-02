"""template-code-checks e2e, task 03 (docs/tasks/template-code-checks/03-markup-checker.md).

The markup checker is a pure module with no UI of its own, so these tests run the real module
(src/server/templates/markup-check.ts, `checkMarkup`) under Node through tsx and assert on the returned
errors. One test per scenario of US-template-code-checks-3 (3.1 to 3.12).

Save, the inline field error, the blocked Submit and the preview render do not exist yet (wiring and UI are
later tasks of this feature). The scenario tests assert the checker result that Save will show;
test_US_3_save_ui_parts_blocked records the UI half as BLOCKED.
"""
import json
import re

import pytest

from helpers import ROOT, run

SPEC = ROOT / "docs" / "features" / "template-code-checks.md"
TSX = ROOT / "node_modules" / ".bin" / "tsx"

FIELDS = [
    {"name": "title", "label": "Title", "type": "text"},
    {"name": "coverPhoto", "label": "Cover", "type": "photo"},
]

_SCRIPT = r"""
import { checkMarkup } from '%s'
const input = JSON.parse(process.argv[2])
console.log(JSON.stringify(checkMarkup(input.markup, input.fields)))
"""


@pytest.fixture(scope="module")
def check(tmp_path_factory):
    if not TSX.exists():
        pytest.skip("BLOCKED: node_modules missing (run pnpm install)")
    d = tmp_path_factory.mktemp("markup")
    script = d / "run.mts"
    script.write_text(_SCRIPT % (ROOT / "src/server/templates/markup-check.ts").as_posix())

    def go(markup, fields=FIELDS):
        r = run([str(TSX), str(script), json.dumps({"markup": markup, "fields": fields})])
        assert r.returncode == 0, r.stderr
        return json.loads(r.stdout)

    return go


def _messages(result):
    assert result["ok"] is False, f"expected the markup to be rejected, got {result}"
    return [e["message"] for e in result["errors"]]


def test_US_3_1_valid_fields_and_photo_placeholders_pass(check):
    """US-template-code-checks-3.1"""
    assert check('<h1>{{title}}</h1><img src="{{coverPhoto.url}}" alt="{{coverPhoto.alt}}">') == {"ok": True}


def test_US_3_2_event_handler_attribute_is_rejected(check):
    """US-template-code-checks-3.2"""
    assert "Attribute onerror is not allowed" in _messages(check('<img src="x" onerror="alert(1)">'))


@pytest.mark.parametrize("markup", [
    "<script>alert(1)</script>",
    '<iframe src="https://x.example"></iframe>',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="&#106;avascript:alert(1)">x</a>',
])
def test_US_3_3_script_iframe_and_javascript_urls_are_rejected(check, markup):
    """US-template-code-checks-3.3: each is an error, so Submit stays blocked."""
    assert _messages(check(markup))


def test_US_3_4_placeholder_in_href_is_rejected(check):
    """US-template-code-checks-3.4"""
    assert "Placeholders are not allowed in href" in _messages(check('<a href="{{title}}">Go</a>'))


@pytest.mark.parametrize("markup", ['<div class="{{title}}">x</div>', '<div data-x="{{title}}">x</div>'])
def test_US_3_5_placeholder_in_class_or_data_is_rejected(check, markup):
    """US-template-code-checks-3.5"""
    assert "Placeholders are only allowed in text, img src and img alt" in _messages(check(markup))


def test_US_3_6_unquoted_placeholder_attribute_is_rejected(check):
    """US-template-code-checks-3.6"""
    assert "Placeholder attributes must be double-quoted" in _messages(check("<img src={{coverPhoto.url}}>"))


def test_US_3_7_src_accepts_only_photo_url(check):
    """US-template-code-checks-3.7"""
    assert "src accepts only a photo field's .url" in _messages(check('<img src="{{title}}">'))


def test_US_3_8_https_link_passes(check):
    """US-template-code-checks-3.8: no error. The rel rendering half is BLOCKED (see test_US_3_save_ui_parts_blocked)."""
    assert check('<a href="https://example.com">About</a>') == {"ok": True}


def test_US_3_9_unknown_field_is_rejected(check):
    """US-template-code-checks-3.9"""
    assert "Unknown field: unknown" in _messages(check("<p>{{unknown}}</p>"))


def test_US_3_10_style_attribute_is_rejected(check):
    """US-template-code-checks-3.10"""
    assert "Attribute style is not allowed; use the Block CSS" in _messages(check('<p style="color:red">x</p>'))


@pytest.mark.parametrize("markup,expected", [
    ('<video src="/placeholders/1.mp4"></video>', "Tag video is not allowed"),
    ('<a href="https://example.com" target="_blank">x</a>', "Attribute target is not allowed"),
])
def test_US_3_11_disallowed_tag_or_target_is_rejected(check, markup, expected):
    """US-template-code-checks-3.11"""
    assert expected in _messages(check(markup))


def test_US_3_12_srcset_is_rejected(check):
    """US-template-code-checks-3.12"""
    m = '<img src="/placeholders/1.jpg" srcset="https://evil.example/a.jpg 2x">'
    assert "Attribute srcset is not allowed" in _messages(check(m))


# ---- Task verification items -----------------------------------------------------------------

@pytest.mark.parametrize("tag", ["video", "audio", "picture", "source", "canvas", "svg", "form", "button", "dialog"])
def test_T03_denied_tags_are_rejected(check, tag):
    """Task 03 verification: media, form and container tags are not on the allowlist."""
    assert f"Tag {tag} is not allowed" in _messages(check(f"<{tag}></{tag}>"))


@pytest.mark.parametrize("attr", ["rel", "sizes", "poster", "popover", "loading"])
def test_T03_denied_attributes_are_rejected(check, attr):
    """Task 03 verification: these attributes are not on the allowlist."""
    assert f"Attribute {attr} is not allowed" in _messages(check(f'<img src="/placeholders/1.jpg" {attr}="x">'))


def test_T03_static_aria_and_data_pass(check):
    """Task 03 verification: static aria-* and data-* values pass."""
    assert check('<div aria-label="Cover" data-kind="hero">x</div>') == {"ok": True}


@pytest.mark.parametrize("href", ["  javascript:alert(1)", "java&#x09;script:alert(1)", "&#x6A;avascript:alert(1)"])
def test_T03_padded_or_entity_encoded_javascript_is_rejected(check, href):
    """Task 03 verification: decoded, whitespace-padded javascript: URLs are caught."""
    assert _messages(check(f'<a href="{href}">x</a>'))


def test_T03_placeholder_in_tag_name_is_rejected(check):
    assert _messages(check("<{{title}}>x</{{title}}>"))


def test_T03_url_on_text_field_is_rejected(check):
    assert _messages(check('<img src="{{title.url}}">'))


# ---- Coverage and BLOCKED checks ------------------------------------------------------------

def test_every_scenario_of_us_3_has_a_test():
    spec = SPEC.read_text()
    block = spec.split("**US-template-code-checks-3:")[1].split("**US-template-code-checks-4:")[0]
    scenarios = {int(n) for n in re.findall(r"^  (\d+)\. Given", block, re.M)}
    here = (ROOT / "e2e/template-code-checks/test_template_code_checks_task03_markup_checker.py").read_text()
    covered = {int(m) for m in re.findall(r"def test_US_3_(\d+)_", here)}
    assert scenarios == set(range(1, 13))
    assert scenarios <= covered, f"scenarios without a test: {sorted(scenarios - covered)}"


def test_US_3_save_ui_parts_blocked():
    pytest.skip("BLOCKED: Save, the inline Markup field errors, the blocked Submit and the preview rel rendering (3.8) belong to the wiring and UI tasks of template-code-checks; each scenario test asserts the checker result they will show")
