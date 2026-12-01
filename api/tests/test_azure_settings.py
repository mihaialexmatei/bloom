import re
from pathlib import Path
from typing import Any, Literal, get_args

import pytest

from bloom.settings import Settings

APP_BICEP = Path(__file__).resolve().parents[2] / "infra" / "app.bicep"
BLOCK_COMMENT = re.compile(r"/\*.*?\*/", re.DOTALL)
SETTING_LINE = re.compile(r" *\{ name: '(BLOOM_\w+)', value: '([^']*)' \}")


def text_options(annotation: Any) -> set[str]:
    options = {o for arg in get_args(annotation) for o in (get_args(arg) or (arg,))}
    return {option for option in options if isinstance(option, str)}


BICEP = BLOCK_COMMENT.sub("", APP_BICEP.read_text(encoding="utf-8"))
MATCHES = [SETTING_LINE.fullmatch(line) for line in BICEP.splitlines()]
ON_AZURE = {match[1]: match[2] for match in MATCHES if match}
OPTIONS = {name: text_options(field.annotation) for name, field in Settings.model_fields.items()}
REAL_OPTIONS = {
    f"BLOOM_{name.upper()}": options - {"fake"}
    for name, options in OPTIONS.items()
    if "fake" in options and len(options) > 1
}


def test_the_readers_are_found() -> None:
    assert {"BLOOM_GOAL_PLANNER", "BLOOM_MEAL_PARSER"} <= REAL_OPTIONS.keys()


def test_an_optional_choice_is_still_a_choice() -> None:
    assert text_options(Literal["fake", "model"] | None) == {"fake", "model"}


@pytest.mark.parametrize("variable", REAL_OPTIONS)
def test_azure_never_runs_a_fake(variable: str) -> None:
    rule = f"set {variable} once in app.bicep, on a line of its own, to a real option"
    assert BICEP.count(f"'{variable}'") == 1, rule
    assert ON_AZURE.get(variable) in REAL_OPTIONS[variable], rule
