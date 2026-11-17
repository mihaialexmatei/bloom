import csv
from pathlib import Path

import pytest

from bloom.errors import CatalogError
from bloom.sport_catalog import INTENSITIES, SPORT_CATALOG, load_sports


def write_sports(tmp_path: Path, **changes: str) -> Path:
    """Copy the first two rows of the sport list, with `changes` applied to the second."""
    with SPORT_CATALOG.open(encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        rows = [next(reader), next(reader)]
    rows[1].update(changes)
    path = tmp_path / "sports.csv"
    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    return path


def test_sport_list_is_valid() -> None:
    sports = load_sports()
    assert len(sports) >= 40
    ids = {sport.id for sport in sports}
    assert {"football", "running", "cycling", "swimming", "padel", "yoga"} <= ids


def test_every_intensity_has_a_compendium_code() -> None:
    for sport in load_sports():
        for intensity in INTENSITIES:
            code, met = sport.compendium(intensity)
            assert len(code) == 5
            assert met > 0


def test_football_uses_the_compendium_values() -> None:
    football = {sport.id: sport for sport in load_sports()}["football"]
    assert football.compendium("moderate") == ("15610", 7.0)
    assert football.compendium("vigorous") == ("15605", 9.5)


def test_padel_says_where_its_numbers_come_from() -> None:
    padel = {sport.id: sport for sport in load_sports()}["padel"]
    assert "not in the 2024 compendium" in padel.note.lower()


def test_met_must_not_drop_with_intensity(tmp_path: Path) -> None:
    with pytest.raises(CatalogError) as error:
        load_sports(write_sports(tmp_path, light_met="12.0"))
    assert "line 3" in str(error.value)
    assert "must not drop" in str(error.value)


def test_bad_code_is_reported(tmp_path: Path) -> None:
    with pytest.raises(CatalogError) as error:
        load_sports(write_sports(tmp_path, vigorous_code="155"))
    assert "vigorous_code" in str(error.value)


def test_a_name_belongs_to_one_sport(tmp_path: Path) -> None:
    with pytest.raises(CatalogError) as error:
        load_sports(write_sports(tmp_path, aliases="soccer"))
    assert "'soccer' belongs to both" in str(error.value)
