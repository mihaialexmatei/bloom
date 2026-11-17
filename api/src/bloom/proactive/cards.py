"""Candidates and wording for each kind of card.

Candidates are chosen in code, so 'why this idea' has an exact answer. The wording comes from
reviewed templates for now (no model call). When a model writes cards later, it only gets the
chosen candidates, and the tone guard checks it the same way.
"""

import json
from collections import Counter
from datetime import timedelta
from functools import cache
from pathlib import Path
from typing import Any

from bloom.proactive.models import TodayRequest

DATA = Path(__file__).parent / "data" / "meal_ideas.json"
REGION_NAMES = {"kortrijk": "Kortrijk", "valencia": "Valencia"}
NUMBERS = {1: "One", 2: "Two", 3: "Three"}
MAX_IDEAS = 3
SWAPS = [
    {
        "id": "short-walk",
        "title": "A short walk, any length",
        "verdict": "use",
        "reason_code": "FITS",
        "reason": "Any duration counts (WHO 2020).",
    },
    {
        "id": "planned-workout",
        "title": "The planned workout",
        "verdict": "reject",
        "reason_code": "LOW_ENERGY",
        "reason": "Kept for a day with more energy.",
    },
]
# The one source a card cites. Reviewed by hand; the quote is word for word from the guideline.
WHO_BOUTS = {
    "publisher": "WHO",
    "title": "WHO guidelines on physical activity and sedentary behaviour",
    "year": 2020,
    "url": "https://iris.who.int/handle/10665/336656",
    "locator": "Adults: rationale",
    "quote": (
        "physical activity of any duration, without a minimum threshold, "
        "is associated with improved health outcomes"
    ),
}
FALLBACK: dict[str, Any] = {
    "title": "A few ideas are ready when you are.",
    "body": "Have a look whenever it suits you.",
    "context_line": "",
    "treat": None,
    "action": {"label": "Have a look", "route": "food"},
    "recipe_ids": [],
    "why": "Bloom's usual wording didn't pass its tone check, so this plain card is shown instead.",
    "sources": [],
}


@cache
def meal_ideas() -> dict[str, Any]:
    data: dict[str, Any] = json.loads(DATA.read_text(encoding="utf-8"))
    return data


def season_entry(region: str, season: str) -> dict[str, Any]:
    return next(
        s for s in meal_ideas()["seasons"] if s["region"] == region and s["season"] == season
    )


def listing(items: list[str]) -> str:
    """['Pumpkin', 'Leeks'] -> 'pumpkin and leeks' (Brussels keeps its capital)."""
    items = [i if i.startswith("Brussels") else i[0].lower() + i[1:] for i in items]
    return items[0] if len(items) == 1 else f"{', '.join(items[:-1])} and {items[-1]}"


def minutes(meals: list[dict[str, Any]]) -> str:
    low, high = min(m["minutes"] for m in meals), max(m["minutes"] for m in meals)
    return f"{low} minutes" if low == high else f"{low}–{high} minutes"


def food_candidates(
    ctx: dict[str, Any], request: TodayRequest
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Every meal idea for the region, kept or set aside with a reason: (decisions, kept)."""
    region = REGION_NAMES[ctx["region"]]
    week_ago = ctx["today"] - timedelta(days=7)
    eaten = Counter(m.recipe_id for m in request.recent_meals if m.date > week_ago)
    dislikes = [d.lower().strip() for d in request.dislikes if d.strip()]
    decisions: list[dict[str, Any]] = []
    kept: list[dict[str, Any]] = []
    for entry in (s for s in meal_ideas()["seasons"] if s["region"] == ctx["region"]):
        for meal in entry["meals"]:
            names = [i["key"].lower() for i in meal["ingredients"]] + [
                i["name"].lower() for i in meal["ingredients"]
            ]
            disliked = [d for d in dislikes if any(d in n for n in names)]
            if entry["season"] != ctx["season"]:
                code, reason = (
                    "NOT_IN_SEASON",
                    f"A {entry['season']} idea; it's {ctx['season']} now.",
                )
            elif request.vegetarian and not meal["vegetarian"]:
                code, reason = "NOT_VEGETARIAN", "Not vegetarian, and you eat vegetarian."
            elif disliked:
                code, reason = "DISLIKED", f"Has {', '.join(disliked)}, which you'd rather skip."
            elif eaten[meal["id"]] >= 3:
                code, reason = "EATEN_OFTEN", f"You've had it {eaten[meal['id']]} times this week."
            elif len(kept) >= MAX_IDEAS:
                code, reason = "KEPT_SHORT", f"Fits, but a card holds at most {MAX_IDEAS} ideas."
            else:
                code, reason = (
                    "FITS",
                    f"In season in {region}, vegetarian, {meal['minutes']} minutes.",
                )
                kept.append(meal)
            verdict = "use" if code == "FITS" else "reject"
            decisions.append(
                {
                    "id": meal["id"],
                    "title": meal["title"],
                    "verdict": verdict,
                    "reason_code": code,
                    "reason": reason,
                }
            )
    decisions.sort(key=lambda d: d["verdict"] != "use")
    return decisions, kept


def food_card(
    trigger_id: str, ctx: dict[str, Any], request: TodayRequest, kept: list[dict[str, Any]]
) -> dict[str, Any]:
    entry = season_entry(ctx["region"], ctx["season"])
    region, season = REGION_NAMES[ctx["region"]], ctx["season"].capitalize()
    count = NUMBERS[len(kept)]
    words = [d.lower().strip() for d in request.dislikes if d.strip()]
    in_season = [p for p in entry["in_season"] if not any(w in p.lower() for w in words)]
    produce = listing(in_season or entry["in_season"][:1])
    produce_cap = produce[0].upper() + produce[1:]

    if trigger_id == "seasonal_switch":
        title = f"{season} is here: a few new ideas."
        body = (
            f"{produce_cap} are coming into season in {region}. {count} simple ideas to start with."
        )
        when = f"It's the first week of {ctx['season']}"
    else:
        part = "day" if ctx["part_of_day"] in ("morning", "afternoon") else ctx["part_of_day"]
        title = entry["card_title"].replace("evening", part)
        all_kept = len(kept) == len(entry["meals"])
        body = (
            entry["card_body"] if all_kept else f"{count} simple ideas, with {produce} in season."
        )
        when = f"It's Sunday {ctx['part_of_day']}"

    pace = "a few times a week" if request.settings.pace == "gentle" else "on Sundays"
    skip = f", leave out the {listing(request.dislikes)}" if request.dislikes else ""
    these = "This one is" if len(kept) == 1 else f"These {count.lower()} are"
    why = (
        f"{when}, and you said Bloom may reach out {pace}. {produce_cap} are in season in "
        f"{region} right now. {these} vegetarian{skip} and take {minutes(kept)}, "
        f"with room for {entry['treat']}."
    )
    return {
        "title": title,
        "body": body,
        "context_line": f"{season} ingredients · vegetarian · {minutes(kept)}",
        "treat": entry["treat"],
        "action": {"label": "See meal ideas", "route": "food"},
        "recipe_ids": [m["id"] for m in kept],
        "why": why,
        "sources": [],
    }


def swap_card() -> dict[str, Any]:
    """The low-energy swap, backed by WHO's 2020 guideline."""
    return {
        "title": "A softer day still counts.",
        "body": "If a full workout feels like a lot today, a short walk is a real option.",
        "context_line": "Low-energy day · based on WHO 2020",
        "treat": None,
        "action": {"label": "Log a walk", "route": "log"},
        "recipe_ids": [],
        "why": (
            "You checked in with low energy today, and you said gentle swaps are welcome. "
            "WHO's 2020 guidelines found that activity of any duration is linked to better "
            "health, so a short walk counts."
        ),
        "sources": [WHO_BOUTS],
    }
