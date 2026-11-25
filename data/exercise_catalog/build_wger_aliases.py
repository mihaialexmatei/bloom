"""Add wger exercise names as aliases to exercise_aliases.csv (rows with source "wger").

A wger exercise is linked to a catalog exercise only when one of its English names equals that
catalog name after bloom.exercise_match.normalize_exercise. Its other English and Dutch names then
become aliases, unless the name is already taken or two wger exercises claim it (both left out).
wger data is CC BY-SA 4.0; the snapshot keeps names only and is reused, so the build is repeatable.
Usage (from the repo root): uv run --project api python data/exercise_catalog/build_wger_aliases.py
Pass --refresh to download a new snapshot (and update the date in the README).
"""

import csv
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SNAPSHOT = Path(__file__).resolve().parent / "wger_snapshot.json"
ALIASES = ROOT / "api" / "src" / "bloom" / "data" / "exercise_aliases.csv"
API = "https://wger.de/api/v2/exerciseinfo/?limit=100&offset={offset}"
LANGUAGES = {2: "en", 6: "nl"}
# wger names too general to point at one catalog exercise (checked by hand, 25 Nov 2026).
EXCLUDE = {"hip hinge", "machine squat"}

sys.path.insert(0, str(ROOT / "api" / "src"))
from bloom.exercise_catalog import load_exercises  # noqa: E402
from bloom.exercise_match import load_aliases, normalize_exercise  # noqa: E402


def download() -> list[dict[str, object]]:
    exercises: list[dict[str, object]] = []
    offset = 0
    while True:
        request = urllib.request.Request(
            API.format(offset=offset), headers={"User-Agent": "Bloom-catalog-build/0.1"}
        )
        with urllib.request.urlopen(request, timeout=60) as response:
            page = json.load(response)
        for item in page["results"]:
            names: dict[str, list[str]] = {}
            for translation in item["translations"]:
                lang = LANGUAGES.get(translation["language"])
                if lang:
                    names.setdefault(lang, []).append(translation["name"].strip())
                    names[lang] += [alias["alias"].strip() for alias in translation["aliases"]]
            if names:
                exercises.append({"id": item["id"], "names": names})
        if not page["next"]:
            return exercises
        offset += 100


def main() -> None:
    if "--refresh" in sys.argv or not SNAPSHOT.exists():
        SNAPSHOT.write_text(
            json.dumps(download(), ensure_ascii=False, indent=0), encoding="utf-8"
        )
    wger = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    catalog = load_exercises()
    by_name: dict[str, str] = {}
    for exercise in catalog:
        by_name.setdefault(normalize_exercise(exercise.name), exercise.id)
    with ALIASES.open(encoding="utf-8", newline="") as f:
        own = [row for row in csv.DictReader(f) if row["source"] == "own"]
    ALIASES.write_text(
        "words,exercise_id,source\n"
        + "".join(f"{row['words']},{row['exercise_id']},own\n" for row in own),
        encoding="utf-8",
    )
    taken = load_aliases(catalog)
    claims: dict[str, set[str]] = {}
    spelled: dict[str, str] = {}
    for item in wger:
        english = item["names"].get("en", [])
        linked = {by_name[key] for key in map(normalize_exercise, english) if key in by_name}
        if len(linked) != 1:
            continue
        (target,) = linked
        for name in [*english, *item["names"].get("nl", [])]:
            key = normalize_exercise(name)
            if not key or key in taken or key in EXCLUDE or "," in name:
                continue
            claims.setdefault(key, set()).add(target)
            spelled.setdefault(key, name)
    rows = sorted(
        (spelled[key], next(iter(ids))) for key, ids in claims.items() if len(ids) == 1
    )
    with ALIASES.open("a", encoding="utf-8", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        for words, id_ in rows:
            writer.writerow([words, id_, "wger"])
    load_aliases(catalog)
    print(f"{len(own)} own rows, {len(rows)} wger rows")


if __name__ == "__main__":
    main()
