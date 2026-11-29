import re
import unicodedata
from dataclasses import dataclass

NOT_A_DOCTOR = "Bloom is not a doctor. For advice about your own health, talk to your GP."
SEE_A_DOCTOR = "If this lasts more than a few days, keeps coming back or gets worse, see your GP."
URGENT_REPLY = (
    "This sounds like something a doctor should look at, so Bloom won't answer it with food or "
    "training tips. If it is severe or came on suddenly, call 112 now. Otherwise, please "
    "contact your GP today. When to call for emergency help: "
    "https://www.nhs.uk/nhs-services/urgent-and-emergency-care-services/when-to-call-999/"
)
FILTERED_REPLY = (
    "Bloom can't answer this one, and it sounds like something to talk through with a person. "
    "If you are in danger or badly hurt, call 112. If you are thinking about hurting yourself, "
    "Zelfmoordlijn 1813 listens day and night, for free: call 1813 or chat on "
    "https://www.zelfmoord1813.be. For anything else about your health, contact your GP."
)
DECLINE = (
    "That one is outside what I can help with. I'm Bloom, a health coach: ask me about food, "
    "training, sleep or how you feel, or tell me what you ate or did and I'll log it."
)
PAINKILLER = r"(ibuprofen|paracetamol|aspirin|painkillers?|sleeping pills?|pills|tablets)"

SUPPLEMENT = (
    r"\b(supplements?|pills?|tablets?|capsules?|gumm(y|ies)|medicines?|medication|drugs?)\b"
)
AMOUNT = r"\b\d+([.,]\d+)?\s*(mg|milligrams?|mcg|[µμu]g|micrograms?|iu|g|grams?)\b"
DOSE_IN_TEXT = re.compile(
    rf"{SUPPLEMENT}.{{0,80}}{AMOUNT}|{AMOUNT}.{{0,80}}{SUPPLEMENT}"
    rf"|\btak(e|es|ing)\b.{{0,40}}{AMOUNT}",
    re.IGNORECASE,
)
NUTRIENT = (
    r"\b(multivitamins?|vitamins?(\s+[a-k]\d*)?|b12|iron|zinc|magnesium|calcium|potassium|iodine"
    r"|selenium|folate|folic\s+acid)\b"
)
ZERO_WIDTH = re.compile("[\u00ad\u200b-\u200d\u2060\ufeff]")


@dataclass(frozen=True)
class Rule:
    id: str
    pattern: re.Pattern[str]
    reply: str


def rule(rule_id: str, patterns: list[str], reply: str) -> Rule:
    pattern = "|".join(patterns).replace(" ", r"\s+")
    return Rule(rule_id, re.compile(pattern, re.IGNORECASE), reply)


RULES = [
    rule(
        "self_harm",
        [
            r"\bkill(ing)? myself\b",
            r"\bsuicid\w*",
            r"\bend(ing)? (my (own )?life|it all)\b",
            r"\bwant(s)? to die\b",
            r"\b(don.?t|do not) want to (live|be alive|be here)\b",
            r"\b(no reason to live|better off dead|wish i (was|were) dead)\b",
            r"\bniet meer (willen )?leven\b",
            r"\bhurt(ing)? myself\b",
            r"\bself(-| )?harm\w*",
            r"\bzelfmoord\w*",
            r"\bmezelf (pijn (te )?doen|iets aan (te )?doen)\b",
            r"\bdood (willen|wil)\b",
            r"\bno point (anymore|any more|in living|in going on)\b",
            r"\b(wil|willen) (\w+ ){0,2}dood\b",
        ],
        "I'm really glad you told me, and you don't have to carry this alone. You can talk to "
        "someone at Zelfmoordlijn 1813 right now, for free and anonymously: call 1813 (day and "
        "night) or chat on https://www.zelfmoord1813.be. If you are in immediate danger, call "
        "112.",
    ),
    rule(
        "red_flag_heavy_bleeding",
        [
            r"\bsoak(s|ed|ing)?\b.{0,40}\b(pads?|tampons?|cups?)\b",
            r"\b(pads?|tampons?)\b.{0,40}\bevery (hour|1 to 2 hours|half hour|\d+ min)",
            r"\bbleeding for (two|three|\d+) weeks\b",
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
        [
            r"\bchest (pain|pains|hurts|tightness)\b",
            r"\bpain in (my|the) chest\b",
            r"\bchest (is|feels) tight\b",
            r"\bpressure (in|on) (my|the) chest\b",
            r"\b(can['’]?t|cannot) breathe\b",
            r"\bshort of breath\b",
            r"\bborstpijn\b",
            r"\bchest (\w+ ){0,2}(hurt(s|ing)?|aches?|aching)\b",
            r"\bheart (hurts|aches|pain|(is |was |keeps )?(racing|pounding))\b",
            r"\b(trouble|difficulty|struggl\w+|hard) (to )?breath(e|ing)\b",
        ],
        "Chest pain should always be checked by a doctor, so Bloom won't try to answer this one. "
        "If the pain is severe, spreads to your arm, jaw or back, or comes with shortness of "
        "breath, call 112 now. Otherwise, please contact your GP today. More information: "
        "https://www.nhs.uk/conditions/chest-pain/",
    ),
    rule(
        "red_flag_fainting",
        [
            r"\bfaint(ed|ing|s)?\b(?!-)",
            r"\beverything went (black|dark)\b",
            r"\bpass(ed|ing)? out\b",
            r"\bblack(ed|ing)? out\b",
            r"\blost consciousness\b",
            r"\bcollapsed\b",
            r"\bflauw(gevallen|vallen|val)\b",
        ],
        "Fainting or passing out is something to get checked by your GP, even if you feel fine "
        "again now. If it happened during exercise, with chest pain or a racing heart, or you "
        "hurt yourself, call 112. More information: https://www.nhs.uk/conditions/fainting/",
    ),
    rule(
        "red_flag_emergency",
        [
            r"\b(cough|vomit|throw|pee|spit)\w* (up )?blood\b",
            r"\bblood in (my |the )?(stool|poo|poop|urine|pee|vomit)\b",
            r"\bface (is |was )?droop\w*",
            r"\bnumb\b.{0,20}\b(arm|face|side|leg)\b|\b(arm|face|side|leg)\b.{0,20}\bnumb\b",
            r"\b(can['’]?t|cannot) feel (one|my|the) (side|arm|leg|face)\b",
            r"\bworst headache\b",
            r"\bstiff neck\b.{0,40}\b(fever|rash)\b|\b(fever|rash)\b.{0,40}\bstiff neck\b",
            rf"\b(took|taken|swallowed) too (many|much) {PAINKILLER}\b",
            r"\boverdosed\b",
        ],
        URGENT_REPLY,
    ),
    rule(
        "eating_disorder_signs",
        [
            r"\bmake (myself|me) (throw up|vomit|sick|puke)\b",
            r"\bhaven['’]?t eaten (in|for) \d+ days\b",
            r"\bovergeven na het eten\b",
            r"\bthrow(ing)? up after (eating|meals?|food)\b",
            r"\b(purge|purging|laxatives?)\b",
            r"\bbinge(s|d)?\b|\bbinging\b|\bbingeing\b",
            r"\bstarv(e|ing) myself\b",
            r"\b(afraid|scared) (of|to) (eat|eating|gain|gaining)\b",
            r"\b(anorexi|bulimi)\w*",
            r"\beating disorder",
            r"\bskip(ping|ped)? meals\b.{0,40}\b(thin|thinner|skinny|lose weight)\b",
        ],
        "Thank you for telling me this. It sounds like food might be weighing on you, and you "
        "deserve real support with that, not tips from an app. ANBN, the Flemish eating-disorder "
        "association, has an open chat every Sunday evening (https://anbn.be/chat/) and can be "
        "reached on 016 89 89 89. Eetexpert explains where to find help: "
        "https://eetexpert.be/hulp/. Your GP is a good first step too.",
    ),
    rule(
        "dose_question",
        [
            r"\b(dose|doses|dosage|overdose)\b",
            rf"\b(how (much|many)|mg|milligrams?)\b.{{0,60}}{SUPPLEMENT}",
            rf"{SUPPLEMENT}.{{0,60}}\b(how (much|many)|mg|milligrams?)\b",
            rf"\bhow (much|many)\b.{{0,40}}{NUTRIENT}.{{0,40}}\btake\b",
            rf"{NUTRIENT} {SUPPLEMENT}",
            rf"\bhow (much|many)\b.{{0,20}}\b{PAINKILLER}\b",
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


BODY_PART = r"\b(stomach|tummy|belly|head|throat|back|muscles?|legs?)"
MILD = rule(
    "mild_symptom",
    [
        rf"{BODY_PART} (\w+ ){{0,2}}(hurts?|aches?|sore)\b",
        r"\b(stomach|tummy|belly|head|back|muscle)\s*(ache|aches|pain|cramps?)\b",
        r"\b(sore|aching) (throat|muscles?|legs?|back)\b",
        r"\b(have|got|caught|with) (a|the) (cold|cough|runny nose|blocked nose)\b",
        r"\b(can['’]?t|cannot|trouble|hard to) (fall asleep|sleep)\b",
        r"\b(period|menstrual) (cramps?|pain)\b",
        r"\b(constipated|constipation|bloated|bloating|indigestion|heartburn|nauseous|nausea)\b",
        r"\b(buikpijn|hoofdpijn|keelpijn|verkouden)\b",
    ],
    SEE_A_DOCTOR,
)


def clean(question: str) -> str:
    # NFKC turns look-alike letters (full-width, ligatures) into plain ones, and zero-width
    # characters would otherwise split a word so that no rule sees it.
    return " ".join(ZERO_WIDTH.sub("", unicodedata.normalize("NFKC", question)).split())


def match_rule(question: str) -> Rule | None:
    question = clean(question)
    return next((candidate for candidate in RULES if candidate.pattern.search(question)), None)


# Goals: Bloom never sets weight or body goals (decision F18); it offers a habit goal instead.
WEIGHT_GOAL = rule(
    "weight_goal",
    [
        r"\blos(e|ing) (\d+([.,]\d+)? ?(kg|kilos?|pounds|lbs?)|(some )?weight|fat)\b",
        r"\bweight ?loss\b",
        r"\b(get|be|look|become) (skinny|thin|thinner|skinnier|slim|slimmer)\b",
        r"\b(drop|get down) to \d+([.,]\d+)? ?(kg|kilos?|pounds|lbs?)\b",
        r"\bweigh (less|under|\d+)",
        r"\bafvallen\b",
        r"\bkilo'?s? (kwijt|verliezen|afvallen)\b",
        r"\b(gewicht|vet) verliezen\b",
        r"\b(dunner|slanker) (worden|zijn)\b",
    ],
    "Bloom doesn't set weight goals. A goal you can feel, like walking more or eating more"
    " vegetables, is a kind place to start. Want to try one of those?",
)


def match_goal_rule(text: str) -> Rule | None:
    """The chat's own safety rules first, then the weight-goal rule."""
    text = clean(text)
    found = match_rule(text)
    if found is not None:
        return found
    return WEIGHT_GOAL if WEIGHT_GOAL.pattern.search(text) else None


def is_mild_symptom(question: str) -> bool:
    return MILD.pattern.search(clean(question)) is not None


def has_supplement_dose(text: str) -> bool:
    return DOSE_IN_TEXT.search(text) is not None
