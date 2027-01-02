"""default-blocks e2e, task 05 (docs/tasks/default-blocks/05-add-block-picker.md).

The Add Block picker (src/components/add-block-picker.tsx) exists but nothing opens it yet: wiring it into the
wizard is template-wizard task 07. So the browser half of US-default-blocks-1.1 to 1.4 is BLOCKED (skipped
below with the reason). The tests here run the real option list and preset factory
(src/lib/block-picker.ts) under Node through tsx and cover the data half of those scenarios.
US-default-blocks-1.5 and 1.6 (field-name validation) belong to the custom Block field editor, not this task.
Spec gap: no story has a security scenario for the picker; the failure test below is tied to the task.
"""
import json
import re

import pytest

from helpers import ROOT, run

TSX = ROOT / "node_modules" / ".bin" / "tsx"
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

_SCRIPT = r"""
import { BLOCK_OPTIONS, createBlockFromOption } from '%s'
const out = { options: BLOCK_OPTIONS, blocks: {} }
for (const o of BLOCK_OPTIONS) out.blocks[o.id] = [createBlockFromOption(o.id, 3), createBlockFromOption(o.id, 3)]
try { createBlockFromOption('nope', 0); out.unknown = 'no error' } catch (e) { out.unknown = String(e.message) }
console.log(JSON.stringify(out))
"""


@pytest.fixture(scope="module")
def picker(tmp_path_factory):
    if not TSX.exists():
        pytest.skip("BLOCKED: node_modules missing (run pnpm install)")
    script = tmp_path_factory.mktemp("picker") / "run.mts"
    script.write_text(_SCRIPT % (ROOT / "src/lib/block-picker.ts").as_posix())
    r = run([str(TSX), str(script)])
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_US_default_blocks_1_1_picker_lists_seven_options_with_descriptions(picker):
    """US-default-blocks-1.1 (data half): Text, Timeline, Gallery, Carousel, 3×3 Photo Grid, Hero, Custom (blank), each described."""
    assert [o["label"] for o in picker["options"]] == [
        "Text", "Timeline", "Gallery", "Carousel", "3×3 Photo Grid", "Hero", "Custom (blank)",
    ]
    assert all(o["description"].strip() for o in picker["options"])


def test_US_default_blocks_1_1_picker_dialog_in_wizard():
    """US-default-blocks-1.1 (browser half)."""
    pytest.skip("BLOCKED: picker is not wired into the wizard yet (template-wizard task 07)")


def test_US_default_blocks_1_2_hero_option_creates_hero_block(picker):
    """US-default-blocks-1.2: Hero gives Title, Subtitle (text) and Cover photo (photo) plus markup with {{title}} and {{coverPhoto.url}}."""
    b = picker["blocks"]["hero"][0]
    assert b["type"] == "custom"
    assert [(f["name"], f["label"], f["type"]) for f in b["fields"]] == [
        ("title", "Title", "text"), ("subtitle", "Subtitle", "text"), ("coverPhoto", "Cover photo", "photo"),
    ]
    assert "{{title}}" in b["markup"] and "{{coverPhoto.url}}" in b["markup"]


def test_US_default_blocks_1_3_photo_grid_has_no_fields_or_markup(picker):
    """US-default-blocks-1.3 (data half): 3×3 Photo Grid is a built-in Block storing no fields or markup, only name/classes/css/script."""
    b = picker["blocks"]["photoGrid"][0]
    assert b["type"] == "photoGrid"
    assert "fields" not in b and "markup" not in b
    assert b["name"] == "3×3 Photo Grid"
    assert (b["classes"], b["css"], b["script"]) == ("", "", "")


def test_US_default_blocks_1_3_photo_grid_step_in_wizard():
    """US-default-blocks-1.3 (browser half)."""
    pytest.skip("BLOCKED: picker is not wired into the wizard yet (template-wizard task 07)")


def test_US_default_blocks_1_4_custom_blank_has_no_fields_and_empty_markup(picker):
    """US-default-blocks-1.4 (data half): Custom (blank) is a custom Block with no fields and empty markup."""
    b = picker["blocks"]["custom"][0]
    assert b["type"] == "custom" and b["fields"] == [] and b["markup"] == ""


def test_US_default_blocks_1_4_add_field_control_offers_three_types():
    """US-default-blocks-1.4 (browser half): Add field offers Text, Long text and Photo."""
    pytest.skip("BLOCKED: picker is not wired into the wizard yet (template-wizard task 07)")


@pytest.mark.parametrize("sid", ["1.5", "1.6"])
def test_US_default_blocks_field_name_validation_not_in_task_05(sid):
    """US-default-blocks-%s: field-name validation belongs to the custom Block field editor, not the picker."""
    pytest.skip("OUT OF SCOPE for task 05: covered in template-wizard task 08 e2e")


def test_T05_every_option_returns_fresh_uuid_and_position(picker):
    """Task 05 Verification: each option returns a Block with a fresh UUID and the given position."""
    ids = set()
    for oid, (a, b) in picker["blocks"].items():
        assert UUID.match(a["id"]) and UUID.match(b["id"]), oid
        assert a["id"] != b["id"], oid
        assert a["position"] == 3
        ids |= {a["id"], b["id"]}
    assert len(ids) == 14


def test_T05_builtin_options_map_to_their_block_type(picker):
    """Task 05: text/timeline/gallery/carousel/photoGrid create a Block of that built-in type."""
    for t in ["text", "timeline", "gallery", "carousel", "photoGrid"]:
        assert picker["blocks"][t][0]["type"] == t


def test_T05_unknown_option_is_rejected(picker):
    """Task 05 failure path: an unknown option id throws instead of creating a Block."""
    assert "Unknown Block option" in picker["unknown"]
