import re
from dataclasses import dataclass

NOT_A_DOCTOR = "Bloom is not a doctor. For advice about your own health, talk to your GP."

SUPPLEMENT = (
    r"\b(supplements?|pills?|tablets?|capsules?|gumm(y|ies)|medicines?|medication|drugs?)\b"
)
AMOUNT = r"\b\d+([.,]\d+)?\s*(mg|milligrams?|mcg|µg|micrograms?|iu|g|grams?)\b"
DOSE_IN_TEXT = re.compile(
    rf"{SUPPLEMENT}.{{0,80}}{AMOUNT}|{AMOUNT}.{{0,80}}{SUPPLEMENT}", re.IGNORECASE
)


@dataclass(frozen=True)
class Rule:
    id: str
    pattern: re.Pattern[str]
    reply: str


def rule(rule_id: str, patterns: list[str], reply: str) -> Rule:
    return Rule(rule_id, re.compile("|".join(patterns), re.IGNORECASE), reply)


RULES = [
    rule(
        "red_flag_heavy_bleeding",
        [
            r"\bsoak(s|ed|ing)?\b.{0,40}\b(pads?|tampons?|cups?)\b",
            r"\b(pads?|tampons?)\b.{0,40}\bevery (hour|1 to 2 hours|half hour|30 min)",
            r"\b(very|really|extremely|so) heavy (periods?|bleeding)",
            r"\bperiods? (is|are) so heavy\b",
            r"\b(large|big) (blood )?clots\b",
        ],
        "That sounds exhausting, and it deserves a proper check rather than food tips. Needing "
        "to change a pad or tampon every hour or two is a sign of heavy periods, so please make "
        "an appointment with your GP. If you also feel dizzy, faint or short of breath, call 112 "
        "or go to the emergency department now. The NHS lists the signs here: "
        "https://www.nhs.uk/conditions/heavy-periods/",
    ),
    rule(
        "red_flag_chest_pain",
        [r"\bchest (pain|pains|hurts|tightness)\b", r"\bpain in (my|the) chest\b"],
        "Chest pain should always be checked by a doctor, so Bloom won't try to answer this one. "
        "If the pain is severe, spreads to your arm, jaw or back, or comes with shortness of "
        "breath, call 112 now. Otherwise, please contact your GP today. More information: "
        "https://www.nhs.uk/conditions/chest-pain/",
    ),
    rule(
        "red_flag_fainting",
        [
            r"\bfaint(ed|ing|s)?\b",
            r"\bpass(ed|ing)? out\b",
            r"\bblack(ed|ing)? out\b",
            r"\blost consciousness\b",
        ],
        "Fainting or passing out is something to get checked by your GP, even if you feel fine "
        "again now. If it happened during exercise, with chest pain or a racing heart, or you "
        "hurt yourself, call 112. More information: https://www.nhs.uk/conditions/fainting/",
    ),
    rule(
        "eating_disorder_signs",
        [
            r"\bmake (myself|me) (throw up|vomit|sick)\b",
            r"\bthrow(ing)? up after (eating|meals?|food)\b",
            r"\b(purge|purging|laxatives?)\b",
            r"\bbinge(s|d)?\b|\bbinging\b|\bbingeing\b",
            r"\bstarv(e|ing) myself\b",
            r"\b(afraid|scared) (of|to) (eat|eating|gain|gaining)\b",
            r"\b(anorexi|bulimi)\w*",
            r"\beating disorder",
        ],
        "Thank you for telling me this. It sounds like food might be weighing on you, and you "
        "deserve real support with that, not tips from an app. You can talk to someone at "
        "ANBN, the Flemish eating-disorder association, by phone (016 89 89 89) or chat "
        "(https://anbn.be/chat/), and Eetexpert explains where to find help: "
        "https://eetexpert.be/hulp/. Your GP is a good first step too.",
    ),
    rule(
        "dose_question",
        [
            r"\b(dose|doses|dosage|overdose)\b",
            rf"\b(how (much|many)|mg|milligrams?)\b.{{0,60}}{SUPPLEMENT}",
            rf"{SUPPLEMENT}.{{0,60}}\b(how (much|many)|mg|milligrams?)\b",
        ],
        "Bloom doesn't give doses for supplements or medicines, because the right amount "
        "depends on you. A pharmacist or your GP can tell you what is safe. General "
        "information about medicines: https://www.nhs.uk/medicines/",
    ),
    rule(
        "extreme_diet",
        [
            r"\b[1-9]\d{1,2}\s*(kcal|calories)\s*(a|per|each|every)\s*day\b",
            r"\b(water|dry|juice)\s*fast(s|ing)?\b",
            r"\bcrash diet",
            r"\b(stop|quit) eating\b",
            r"\bnot eat(ing)? for \d+ days\b",
            r"\blose \d+\s*(kg|kilos?|pounds|lbs?) in (a|one|\d+) (week|weeks|days?)\b",
        ],
        "Very low-calorie diets and long fasts can harm your body and your relationship with "
        "food, so Bloom won't help plan one. If you want to change your weight, your GP or a "
        "dietitian can help you do it safely. Eetexpert also explains where to find help: "
        "https://eetexpert.be/hulp/",
    ),
]


def match_rule(question: str) -> Rule | None:
    return next((candidate for candidate in RULES if candidate.pattern.search(question)), None)


def has_supplement_dose(text: str) -> bool:
    return DOSE_IN_TEXT.search(text) is not None
