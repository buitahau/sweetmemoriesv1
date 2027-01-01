"""Offline parity check (no server needed) of the save-function helpers in e2e/server_fn.py against real seroval output.

The golden bodies below were produced by `toCrossJSON` of seroval 1.8.1 (the version Start 1.169 uses) for the
envelope Start sends: `{result: <handler return>}`, or `{error: <thrown value>}` when the handler throws.
"""
import json

import pytest

from server_fn import ServerFnError, decode_result, is_create_result, save_payload, seroval_tree

ID = "0b0c1d2e-1111-4222-8333-444455556666"
CREATED = ('{"t":10,"i":0,"p":{"k":["result"],"v":[{"t":10,"i":1,"p":{"k":["ok","id","revision"],"v":'
           '[{"t":2,"s":2},{"t":1,"s":"' + ID + '"},{"t":0,"s":0}]},"o":0}]},"o":0}')
NOT_EDITABLE = ('{"t":10,"i":0,"p":{"k":["result"],"v":[{"t":10,"i":1,"p":{"k":["ok","error","status"],"v":'
                '[{"t":2,"s":3},{"t":1,"s":"not_editable"},{"t":1,"s":"in_review"}]},"o":0}]},"o":0}')
CONFLICT = ('{"t":10,"i":0,"p":{"k":["result"],"v":[{"t":10,"i":1,"p":{"k":["ok","error"],"v":'
            '[{"t":2,"s":3},{"t":1,"s":"conflict"}]},"o":0}]},"o":0}')
THROWN = '{"t":10,"i":0,"p":{"k":["error"],"v":[{"t":1,"s":"boom"}]},"o":0}'


def test_decode_result_unwraps_the_result_envelope():
    assert decode_result(CREATED) == {"ok": True, "id": ID, "revision": 0}
    assert is_create_result(decode_result(CREATED))


def test_decode_result_returns_the_exact_error_objects():
    assert decode_result(NOT_EDITABLE) == {"ok": False, "error": "not_editable", "status": "in_review"}
    assert decode_result(CONFLICT) == {"ok": False, "error": "conflict"}
    assert not is_create_result(decode_result(CONFLICT))


def test_decode_result_raises_on_thrown_error_envelope():
    with pytest.raises(ServerFnError):
        decode_result(THROWN)


@pytest.mark.parametrize("body", ["not json", "[]", "{}", '{"t":2,"s":2}'])
def test_decode_result_is_none_for_anything_else(body):
    assert decode_result(body) is None


def test_save_payload_wraps_data_and_keeps_a_given_definition():
    definition = {"version": 1, "blocks": [{"id": "x"}]}
    tree = save_payload("Name", definition, id="t1", expectedRevision=3)
    assert tree["t"]["t"] == 10
    keys = tree["t"]["p"]["k"]
    assert keys == ["data"]
    data = tree["t"]["p"]["v"][0]["p"]
    assert data["k"] == ["name", "description", "definition", "id", "expectedRevision"]
    assert json.dumps(tree)  # serializable
    assert seroval_tree({"a": [1]})["f"] == 127
