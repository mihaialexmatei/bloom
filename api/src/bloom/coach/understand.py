"""Understand: turn the question and profile into an explicit plan.

The plan says which topic is asked about, what kind of answer is wanted (how much, which foods,
...), who it is for, and which words to search. Rules, so every decision can be shown; a model can
fill the same plan later.
"""

import re
from typing import Any

from bloom.coach.models import Profile

NUTRIENTS = ["iron", "protein"]
TOPIC_PATTERNS = {
    "iron": r"\b(iron|ferritin|an(a)?emi\w*|ha?eme?)\b",
    "protein": r"\bproteins?\b",
    "strength": r"\b(strength|muscle[- ]strengthening|lift\w*|weights?|gym|resistance training)\b",
    "activity": (
        r"\b(exercis\w*|physical(ly)? activ\w*|active|activity|cardio|aerobic|walk\w*|run\w*|"
        r"jog\w*|cycl\w*|bik\w*|swim\w*|sport\w*|move|moving|movement|workouts?|train\w*)\b"
    ),
}
# Topics the library does not cover yet. A question about them is declined, even when it also
# mentions training, instead of being answered as an activity question.
UNSUPPORTED = (
    r"\b(calories|calorie|kcal|energy|carbs?|carbohydrates?|fats?|fibre|fiber|sugars?|salt|"
    r"vitamins?|calcium|magnesium|zinc|creatine|caffeine|alcohol|water|hydrat\w*|sleep\w*)\b"
)
# What kind of answer is wanted, in the order they are tried.
FACET_PATTERNS = [
    ("duration", r"\b(count|counts|short|bouts?|split|at a time|chunks?)\b"),
    ("timing", r"\b(per meal|per serving|each meal|every meal|timing|spread|portion)\b"),
    (
        "foods",
        r"\b(foods?|eat to|sources?|get (more|enough)|rich in|meals?|where (do|can) i get|"
        r"what should i eat)\b",
    ),
    ("limit", r"\b(too much|upper limit|maximum|harmful|overdo\w*|safe)\b"),
    (
        "amount",
        r"\b(how much|how many|how often|how long|minutes?|grams?|mg|enough|need|"
        r"recommend\w*|per day|a day|daily|per week|a week|target)\b",
    ),
]
QUESTION_TAGS = {
    "vegetarian": r"\b(vegetarians?|vegans?|plant[- ]based|meat[- ]free|no meat)\b",
    "pregnant": r"\bpregnan\w*\b",
    "exercising": r"\b(lift\w*|gym|train\w*|work(ing)? out|workouts?|athlet\w*|sport\w*)\b",
}
# How each kind of question tends to be phrased in guideline text; added to the search words.
EXPAND = {
    "amount": ["intake", "reference", "recommended", "requirement", "allowance"],
    "foods": ["foods", "sources", "rich"],
    "context": ["risk", "deficiency"],
    "duration": ["bouts", "duration", "minimum"],
    "timing": ["serving", "dose", "meal"],
    "limit": ["upper", "limit", "tolerable", "safe"],
}
STOP_WORDS = set(
    "a an the i me my am is are do does did how much many what which should can could would to of "
    "for in on at and or if it be with per day week much need get".split()
)


def profile_tags(profile: Profile) -> tuple[set[str], list[str]]:
    """Population tags that passages are matched against, plus the assumptions made."""
    tags: set[str] = set()
    notes: list[str] = []
    if profile.age is None:
        tags.add("adult")
        notes.append("Adult is assumed because the profile has no age.")
    else:
        if profile.age >= 18:
            tags.add("adult")
        if 19 <= profile.age <= 50:
            tags.add("age-19-50")
        if profile.age >= 51:
            tags.add("age-51-plus")
    if profile.sex:
        tags.add(profile.sex)
    if profile.sex == "female" and profile.age is not None:
        stage = "premenopausal" if profile.age <= 50 else "postmenopausal"
        tags.add(stage)
        notes.append(f"{stage.capitalize()} is assumed from age; the profile does not ask.")
    for flag in ("pregnant", "lactating", "vegetarian"):
        if getattr(profile, flag):
            tags.add(flag)
    if profile.trains:
        tags.add("exercising")
    return tags, notes


def understand(question: str, profile: Profile) -> dict[str, Any]:
    found = [t for t, p in TOPIC_PATTERNS.items() if re.search(p, question, re.I)]
    nutrients = [t for t in found if t in NUTRIENTS]
    context_words = []
    topics = found
    if nutrients:
        # A nutrient question that mentions training is about the nutrient; training is context.
        for t in ("strength", "activity"):
            match = re.search(TOPIC_PATTERNS[t], question, re.I)
            if match:
                context_words.append(match.group(0))
        topics = nutrients
    unsupported = list(dict.fromkeys(m.lower() for m in re.findall(UNSUPPORTED, question, re.I)))
    if unsupported and not nutrients:
        topics = []

    facets = [name for name, p in FACET_PATTERNS if re.search(p, question, re.I)]
    if not facets:
        facets = ["amount", "foods"] if nutrients else ["amount"]
    if "amount" in facets or "foods" in facets:
        facets.append("context")
    facets = list(dict.fromkeys(facets))

    tags, notes = profile_tags(profile)
    question_tags = [t for t, p in QUESTION_TAGS.items() if re.search(p, question, re.I)]
    for tag in question_tags:
        if tag not in tags:
            tags.add(tag)
            notes.append(f"'{tag}' comes from the question, not the profile.")

    words = [w for w in re.findall(r"[a-z0-9]+(?:[.–-][a-z0-9]+)*", question.lower())]
    words = [w for w in words if w not in STOP_WORDS]
    expansions = [w for f in facets for w in EXPAND.get(f, [])]
    return {
        "topics": topics,
        "facets": facets,
        "tags": sorted(tags),
        "tag_notes": notes,
        "question_tags": question_tags,
        "context_words": context_words,
        "search_terms": list(dict.fromkeys([*topics, *words, *expansions])),
        "unsupported": unsupported,
    }
