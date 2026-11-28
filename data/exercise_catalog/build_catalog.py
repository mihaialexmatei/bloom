"""Build exercise_catalog.csv for Bloom from free-exercise-db at a pinned commit.

Every row is copied from the source file; only the id is normalised and the body region is derived
from the primary muscles (the same table as bloom.exercise_catalog.region_for).
Usage (from the repo root): uv run --project api python data/exercise_catalog/build_catalog.py
"""

import csv
import json
import re
import sys
import urllib.request
from pathlib import Path

COMMIT = "f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5"
SOURCE = f"https://raw.githubusercontent.com/yuhonas/free-exercise-db/{COMMIT}/dist/exercises.json"
OUT = Path(__file__).resolve().parents[2] / "api" / "src" / "bloom" / "data" / "exercise_catalog.csv"
COLUMNS = [
    "id",
    "name",
    "category",
    "force",
    "mechanic",
    "equipment",
    "level",
    "primary_muscles",
    "secondary_muscles",
    "region",
]

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "api" / "src"))
from bloom.exercise_catalog import region_for  # noqa: E402


def normal_id(source_id: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", source_id.lower()).strip("_")


def main() -> None:
    with urllib.request.urlopen(SOURCE, timeout=60) as response:
        source = json.load(response)
    rows = []
    seen: set[str] = set()
    for item in source:
        id_ = normal_id(item["id"])
        if id_ in seen:
            raise SystemExit(f"duplicate id after normalising: {id_}")
        seen.add(id_)
        rows.append(
            {
                "id": id_,
                "name": item["name"].strip(),
                "category": item["category"],
                "force": item.get("force") or "",
                "mechanic": item.get("mechanic") or "",
                "equipment": item.get("equipment") or "",
                "level": item["level"],
                "primary_muscles": ";".join(item["primaryMuscles"]),
                "secondary_muscles": ";".join(item["secondaryMuscles"]),
                "region": region_for(item["primaryMuscles"]),
            }
        )
    rows.sort(key=lambda row: row["id"])
    with OUT.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=COLUMNS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(len(rows))


if __name__ == "__main__":
    main()
