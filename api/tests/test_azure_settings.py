import re
from pathlib import Path
from typing import get_args

import pytest

from bloom.settings import Settings

APP_BICEP = Path(__file__).resolve().parents[2] / "infra" / "app.bicep"
SETTING = re.compile(r"\{ name: 'BLOOM_(\w+)', value: '([^']*)' \}")
ON_AZURE = dict(SETTING.findall(APP_BICEP.read_text(encoding="utf-8")))
REAL_OPTIONS = {
    name: set(get_args(field.annotation)) - {"fake"}
    for name, field in Settings.model_fields.items()
    if "fake" in get_args(field.annotation) and len(get_args(field.annotation)) > 1
}


def test_the_readers_are_found() -> None:
    assert {"goal_planner", "meal_parser", "sport_parser", "photo_parser"} <= REAL_OPTIONS.keys()


@pytest.mark.parametrize("name", REAL_OPTIONS)
def test_azure_never_runs_a_fake(name: str) -> None:
    assert ON_AZURE.get(name.upper()) in REAL_OPTIONS[name]
