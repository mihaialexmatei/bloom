import re
from pathlib import Path
from typing import Any, Literal, get_args

import pytest

from bloom.settings import Settings

APP_BICEP = Path(__file__).resolve().parents[2] / "infra" / "app.bicep"
COMMENT = re.compile(r"/\*.*?\*/|^[ \t]*//[^\n]*", re.DOTALL | re.MULTILINE)
SETTING = re.compile(r"\{\s*name:\s*'(BLOOM_\w+)',?\s+value:\s*'([^']*)',?\s*\}")


def text_options(annotation: Any) -> set[str]:
    options = {o for arg in get_args(annotation) for o in (get_args(arg) or (arg,))}
    return {option for option in options if isinstance(option, str)}


BICEP = COMMENT.sub("", APP_BICEP.read_text(encoding="utf-8"))
ON_AZURE = dict(SETTING.findall(BICEP))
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
    assert BICEP.count(f"'{variable}'") == 1
    assert ON_AZURE.get(variable) in REAL_OPTIONS[variable]
