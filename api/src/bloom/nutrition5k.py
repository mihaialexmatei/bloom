"""Pick and download the Nutrition5k test dishes: uv run python -m bloom.nutrition5k pick|download

Nutrition5k (Google, CC BY 4.0) has overhead photos of cafeteria dishes with the weighed mass and
calories of every ingredient. `pick` writes a fixed list of 100 dishes to evals/nutrition5k_v1.yaml;
`download` fetches their photos into the gitignored evals/nutrition5k_images/.
"""

import argparse
import csv
import io
import random
import time
import urllib.error
import urllib.request
from collections.abc import Sequence
from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel

EVALS = Path(__file__).resolve().parents[2] / "evals"
DISH_LIST = EVALS / "nutrition5k_v1.yaml"
IMAGES = EVALS / "nutrition5k_images"
BASE = "https://storage.googleapis.com/nutrition5k_dataset/nutrition5k_dataset"
METADATA_URL = f"{BASE}/metadata/dish_metadata_cafe1.csv"
USER_AGENT = "bloom-nutrition5k-eval/1.0"
DISHES = 100
TUNE_DISHES = 20
SEED = 42
RETRIES = 4
DISH_FIELDS = 6
INGREDIENT_FIELDS = 7


class Ingredient(BaseModel):
    name: str
    grams: float


class Dish(BaseModel):
    id: str
    total_mass_g: float
    total_kcal: float
    ingredients: list[Ingredient]


def parse_metadata_row(row: Sequence[str]) -> Dish:
    """One CSV row: dish id, kcal, mass, fat, carb, protein; then per ingredient id, name, grams,
    kcal, fat, carb, protein."""
    ingredients = [
        Ingredient(name=row[start + 1], grams=float(row[start + 2]))
        for start in range(DISH_FIELDS, len(row) - INGREDIENT_FIELDS + 1, INGREDIENT_FIELDS)
    ]
    return Dish(
        id=row[0],
        total_kcal=float(row[1]),
        total_mass_g=float(row[2]),
        ingredients=ingredients,
    )


def image_url(dish_id: str) -> str:
    return f"{BASE}/imagery/realsense_overhead/{dish_id}/rgb.png"


def _open(url: str, method: str = "GET") -> Any:
    request = urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})
    for attempt in range(RETRIES):
        try:
            return urllib.request.urlopen(request, timeout=30)
        except urllib.error.HTTPError:
            raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == RETRIES - 1:
                raise
            time.sleep(2)
    raise AssertionError("unreachable")


def has_image(dish_id: str) -> bool:
    try:
        with _open(image_url(dish_id), "HEAD") as response:
            return bool(response.status == 200)
    except urllib.error.HTTPError:
        return False


def pick() -> None:
    with _open(METADATA_URL) as response:
        text = response.read().decode("utf-8")
    dishes = [parse_metadata_row(row) for row in csv.reader(io.StringIO(text)) if row]
    dishes = [dish for dish in dishes if dish.ingredients]
    random.Random(SEED).shuffle(dishes)
    chosen: list[Dish] = []
    for dish in dishes:
        if has_image(dish.id):
            chosen.append(dish)
        if len(chosen) == DISHES:
            break
    rows = [
        {
            "id": dish.id,
            "split": "tune" if index < TUNE_DISHES else "test",
            "total_mass_g": round(dish.total_mass_g, 1),
            "total_kcal": round(dish.total_kcal, 1),
            "ingredients": [{"name": i.name, "grams": round(i.grams, 1)} for i in dish.ingredients],
        }
        for index, dish in enumerate(chosen)
    ]
    DISH_LIST.write_text(
        yaml.safe_dump({"dishes": rows}, sort_keys=False, allow_unicode=True), encoding="utf-8"
    )
    print(f"wrote {len(rows)} dishes to {DISH_LIST}")


def download() -> None:
    dishes = yaml.safe_load(DISH_LIST.read_text(encoding="utf-8"))["dishes"]
    IMAGES.mkdir(parents=True, exist_ok=True)
    for dish in dishes:
        target = IMAGES / f"{dish['id']}.png"
        if target.exists():
            continue
        with _open(image_url(dish["id"])) as response:
            target.write_bytes(response.read())
        print(f"saved {target.name}")


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["pick", "download"])
    args = parser.parse_args(argv)
    pick() if args.command == "pick" else download()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
