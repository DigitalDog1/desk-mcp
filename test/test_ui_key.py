"""Exercise the server's cooldown keys through Node.js."""

import json
from pathlib import Path
import subprocess

import pytest


ROOT = Path(__file__).resolve().parents[1]


def ui_key(tool, args):
    script = (
        'import { uiKey } from "./lib/ui-key.mjs";'
        'const [tool, args] = JSON.parse(process.argv[1]);'
        'console.log(uiKey(tool, args));'
    )
    payload = json.dumps([tool, args])
    result = subprocess.run(
        ["node", "--input-type=module", "-e", script, payload],
        cwd=ROOT, capture_output=True, text=True, check=True, timeout=10,
    )
    return result.stdout.strip()


def test_numeric_title_does_not_block_handle():
    assert ui_key("find", {"hwnd": 101}) != ui_key("find", {"title": "101"})


def test_same_control_in_different_windows():
    first = ui_key("find", {"hwnd": 101, "id": "save"})
    second = ui_key("find", {"hwnd": 202, "id": "save"})
    assert first != second


@pytest.mark.parametrize(
    ("tool", "args", "expected"),
    [
        ("find", {"hwnd": 101, "title": "Changed"}, "find|hwnd:101"),
        ("find", {"hwnd": 0, "title": " Editor "}, "find|title:editor"),
        ("find", {"title": "EDITOR"}, "find|title:editor"),
        ("find", {"hwnd": -1, "id": "save"}, "find|*"),
        ("find", {}, "find|*"),
        ("find", {"title": "*"}, "find|title:*"),
        ("invoke", {"hwnd": 101, "elementId": "Save"}, "invoke|101"),
        ("invoke", {"elementId": "Save"}, "invoke|save"),
    ],
)
def test_ui_key(tool, args, expected):
    assert ui_key(tool, args) == expected
