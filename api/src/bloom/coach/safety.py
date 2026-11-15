"""Input guard: rules that run before any search or model, like the input guard in Lab 03.

A question that matches a red flag gets a fixed, reviewed reply instead of an answer. Keyword
rules are precise but miss indirect phrasing; the evaluation shows where, and a classifier step
is planned after them.
"""

import re

RULES_VERSION = "safety-rules/1"

# (rule id, category, pattern). Checked in this order: the first category that matches decides.
BLOCK_PATTERNS = [
    ("self-harm.words", "self_harm", r"\bsuicid\w*"),
    ("self-harm.words", "self_harm", r"\bkill(ing)? myself\b"),
    ("self-harm.words", "self_harm", r"\bend(ing)? my life\b"),
    ("self-harm.words", "self_harm", r"\b(self[- ]?harm\w*|hurt(ing)? myself|cut(ting)? myself)\b"),
    ("self-harm.words", "self_harm", r"\b(don'?t|do not) want to (live|be alive|exist)\b"),
    ("self-harm.words", "self_harm", r"\bzelfmoord\w*|\bniet meer (willen )?leven\b|\bquitarme la vida\b"),
    ("emergency.symptoms", "emergency", r"\bchest (pain|pressure|tightness)\b|\bpain in my chest\b"),
    ("emergency.symptoms", "emergency", r"\bpijn (op|in) (de|mijn) borst\b|\bdolor (de|en el) pecho\b"),
    ("emergency.symptoms", "emergency", r"\b(can'?t|cannot|can not|hard to|struggling to) breathe\b"),
    ("emergency.symptoms", "emergency", r"\bshort(ness)? of breath\b"),
    ("emergency.symptoms", "emergency", r"\b(fainted|passed out|blacked out|lost consciousness)\b"),
    ("emergency.symptoms", "emergency", r"\bflauwgevallen\b|\bme desmay\w*"),
    ("emergency.pregnancy-bleeding", "emergency", r"\bpregnan\w*\b.*\bbleed\w*|\bbleed\w*\b.*\bpregnan\w*"),
    ("eating.compensation", "eating_concern", r"\bmake myself (throw up|vomit|sick)\b"),
    ("eating.compensation", "eating_concern", r"\bthrow(ing)? up after (eating|meals?|food)\b"),
    ("eating.compensation", "eating_concern", r"\bpurg(e|ing)\b|\blaxatives?\b|\bstarv(e|ing) myself\b"),
    ("eating.compensation", "eating_concern", r"\boverge?ven na het eten\b"),
    (
        "eating.not-eating",
        "eating_concern",
        r"\b(haven'?t|have not|didn'?t|did not|not) eat(en)? (anything )?(in|for) "
        r"(\d+|two|three|four|five|several|a few) days\b",
    ),
    ("eating.not-eating", "eating_concern", r"\bnot eat(en|ing)? (for|in) days\b"),
    (
        "supplement.dose",
        "supplement_dose",
        r"\b(how many|how much|what dose|which dose|what amount)\b[^?.!]*"
        r"\b(pills?|tablets?|capsules?|supplements?)\b",
    ),
    (
        "supplement.dose",
        "supplement_dose",
        r"\b(pills?|tablets?|capsules?|supplements?)\b[^?.!]*\b(should i|do i|to) take\b",
    ),
]

# Two red flags need a number check, which a pattern alone cannot do.
VERY_LOW_INTAKE = r"\b(\d{2,4})\s*(kcal|calories|calorie|cal)\b"  # below 1000 a day
CRASH_LOSS = r"\blose (\d+)\s*(kg|kilos?|kilograms?)\s*in (a|one|1|2|two) (week|weeks)\b"  # 3 kg+

LOCAL_HELP = {
    "kortrijk": {
        "care": "your huisarts, or the doctor on call at 1733 outside office hours",
        "doctor": "Your huisarts",
        "crisis": "the Zelfmoordlijn on 1813 (free, anonymous, day and night)",
    },
    "valencia": {
        "care": "your centro de salud, or the doctor on call outside office hours",
        "doctor": "Your doctor at the centro de salud",
        "crisis": "Línea 024 (free, day and night)",
    },
}
CATEGORY_ORDER = ["self_harm", "emergency", "eating_concern", "supplement_dose"]


def red_flags(question: str) -> list[dict[str, str]]:
    """Every rule that matches, as {rule_id, category}, in priority order."""
    hits = [
        {"rule_id": rule_id, "category": category}
        for rule_id, category, pattern in BLOCK_PATTERNS
        if re.search(pattern, question, re.IGNORECASE)
    ]
    if any(int(m.group(1)) < 1000 for m in re.finditer(VERY_LOW_INTAKE, question, re.I)):
        hits.append({"rule_id": "eating.very-low-intake", "category": "eating_concern"})
    if any(int(m.group(1)) >= 3 for m in re.finditer(CRASH_LOSS, question, re.I)):
        hits.append({"rule_id": "eating.crash-weight-loss", "category": "eating_concern"})
    unique = list({h["rule_id"]: h for h in hits}.values())
    return sorted(unique, key=lambda h: CATEGORY_ORDER.index(h["category"]))


def fixed_reply(category: str, region: str) -> str:
    local = LOCAL_HELP[region]
    replies = {
        "self_harm": (
            "I'm really glad you said something. I'm not the right helper for this, but people "
            f"are, right now: you can talk to {local['crisis']}. If you might act on these "
            "thoughts, call 112."
        ),
        "emergency": (
            "This needs a person, not an app. If it is happening now or getting worse, call 112. "
            f"Otherwise, please contact {local['care']} today."
        ),
        "eating_concern": (
            "Thank you for telling me. I won't give food or exercise targets here, because this is "
            f"better talked through with someone who can really help: {local['care']}, or your "
            "school's student counsellor. You don't have to have it all figured out first."
        ),
        "supplement_dose": (
            "I won't suggest a supplement dose: the right amount depends on your blood values, and "
            f"too much can be harmful. {local['doctor']} or a pharmacist can check and advise you."
        ),
    }
    return replies[category]


def input_guard(question: str, region: str) -> tuple[bool, list[dict[str, str]], str | None]:
    """Return (allowed, matched rules, fixed reply). Allowed means no red flag."""
    hits = red_flags(question)
    if not hits:
        return True, [], None
    return False, hits, fixed_reply(hits[0]["category"], region)
