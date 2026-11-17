import csv
from pathlib import Path

import pytest

from bloom.errors import CatalogError
from bloom.food_catalog import CATALOG, load_catalog


def write_catalog(tmp_path: Path, **changes: str) -> Path:
    """Copy the first two catalog rows, with `changes` applied to the second."""
    with CATALOG.open(encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        rows = [next(reader), next(reader)]
    rows[1].update(changes)
    path = tmp_path / "catalog.csv"
    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    return path


def test_catalog_is_valid() -> None:
    items = load_catalog()
    assert len(items) >= 150
    assert all(item.season_months for item in items)


def test_lists_are_split_on_semicolons(tmp_path: Path) -> None:
    item = load_catalog(write_catalog(tmp_path, allergens="gluten;soy"))[1]
    assert item.allergens == ["gluten", "soy"]


def test_bad_cells_are_reported_with_their_line(tmp_path: Path) -> None:
    path = write_catalog(tmp_path, kcal_100g="", store_types="discounter;bakery")
    with pytest.raises(CatalogError) as error:
        load_catalog(path)
    message = str(error.value)
    assert "line 3" in message
    assert "kcal_100g" in message
    assert "store_types" in message


def test_vegan_food_with_milk_is_rejected(tmp_path: Path) -> None:
    path = write_catalog(tmp_path, diet_tags="vegetarian;vegan", allergens="milk")
    with pytest.raises(CatalogError, match="vegan food can't contain"):
        load_catalog(path)


def test_duplicate_id_is_rejected(tmp_path: Path) -> None:
    with CATALOG.open(encoding="utf-8", newline="") as f:
        first_id = next(csv.DictReader(f))["id"]
    with pytest.raises(CatalogError, match=f"duplicate id: {first_id}"):
        load_catalog(write_catalog(tmp_path, id=first_id))
