"""Unit checks of helpers.build_seed_content: parity with the TypeScript builder via the shared golden fixture
(src/server/templates/seed.golden.json) and input validation. No browser, server or database."""
import json
from pathlib import Path

import pytest

from helpers import build_seed_content

GOLDEN = Path(__file__).resolve().parents[2] / "src" / "server" / "templates" / "seed.golden.json"


def test_matches_golden_fixture():
    golden = json.loads(GOLDEN.read_text())
    inp = golden["input"]
    definition, check_result = build_seed_content(inp["blockCount"], inp["blockTypes"], inp["scriptErrorOnBlock"])
    assert definition == golden["definition"]
    assert check_result == golden["checkResult"]


def test_defaults_to_text_blocks_and_empty_check_result():
    definition, check_result = build_seed_content(2)
    assert [b["type"] for b in definition["blocks"]] == ["text", "text"]
    assert check_result == {}


@pytest.mark.parametrize("count", [-1, 21, 1.5, "2", True])
def test_rejects_bad_block_count(count):
    with pytest.raises(ValueError):
        build_seed_content(count)


@pytest.mark.parametrize("index", [-1, 2, 0.5, True])
def test_rejects_bad_script_error_index(index):
    with pytest.raises(ValueError):
        build_seed_content(2, script_error_on_block=index)


def test_rejects_unknown_block_type():
    with pytest.raises(ValueError):
        build_seed_content(1, ["bogus"])
