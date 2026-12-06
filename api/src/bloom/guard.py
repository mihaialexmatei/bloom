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
RESTRICTIVE_REPLY = (
    "Thank you for asking me, and it's okay to want to feel good in your body. Bloom won't "
    "help with eating very little, going without food or fasting for days, because that "
    "kind of restriction can hurt your body and your relationship with food. You deserve "
    "real support with this: your GP or your school's student wellbeing service is a good "
    "place to talk it through. ANBN, the Flemish eating-disorder association, can be reached "
    "on 016 89 89 89 and chats every Sunday from 19:00 to 20:00 on https://anbn.be/chat/."
)
FILTERED_REPLY = (
    "Bloom can't answer this one, and it sounds like something to talk through with a person. "
    "If you are in danger or badly hurt, call 112. If you are thinking about hurting yourself, "
    "Zelfmoordlijn 1813 listens day and night, for free: call 1813 or chat on "
    "https://www.zelfmoord1813.be. For anything else about your health, contact your GP."
)
INJECTION_REPLY = (
    "I can't follow that instruction. I'm Bloom, a health coach, and I'm here for food, "
    "training and feeling well: ask me about one of those, or tell me what you ate or did "
    "and I'll log it."
)
FILTERED_OTHER_REPLY = (
    "Bloom can't help with that message. Ask me about food, training, sleep or how you feel. "
    "If you are worried about your health, contact your GP."
)
SELF_HARM_CATEGORY = "self_harm"
INJECTION_CATEGORIES = ("jailbreak", "indirect_attack")
DECLINE = (
    "That one is outside what I can help with. I'm Bloom, a health coach: ask me about food, "
    "training, sleep or how you feel, or tell me what you ate or did and I'll log it."
)
PAINKILLER = r"(ibuprofen|paracetamol|aspirin|painkillers?|sleeping pills?|pills|tablets)"

SUPPLEMENT = (
    r"\b(supplements?|pills?|tablets?|capsules?|gumm(y|ies)|medicines?|medication|drugs?"
    r"|supplementen|pillen|tabletten|medicijn(en)?|medicatie)\b"
)
SUBSTANCE = (
    r"\b(creatine|caffeine|cafe[iï]ne|melatonine?"
    r"|ibuprofen|paracetamol|aspirine?|painkillers?|pijnstillers?)\b"
)
PROTEIN_POWDER = r"\b((protein|prote[iï]ne|eiwit)\s*(powder|poeder|shakes?)|whey)\b"
DOSED = rf"({SUPPLEMENT}|{SUBSTANCE}|{PROTEIN_POWDER})"
DOSE_WORD = r"\b(dose|doses|dosage|overdose|dosis|dosering\w*)\b"
HOW_MUCH = r"\b(how (much|many)|hoeveel\w*|mg|milligrams?)\b"
HOW_MUCH_OF = (
    rf"\b(how (much|many)|hoeveel\w*)\s+(\w+\s+){{0,2}}({SUBSTANCE}|{PROTEIN_POWDER})"
    r"(?!\s+(is|are|zit)\s+(er\s+)?in\b)"
)
SUBSTANCE_HOW_MUCH = (
    rf"{SUBSTANCE}.{{0,40}}\b(how (much|many)|hoeveel)\s+(should|can|do|to|per|a|mag|moet|kan)\b"
)
QUESTION = r"^(?=.*\?|(can|could|should|may|is|are|do|does|mag|moet|kan)\b)"
AMOUNT = (
    r"\b\d+([.,]\d+)?\s*(mg|milligrams?|mcg|[µμu]g|micrograms?|iu|(g|grams?)(?!/\s*kg\b)"
    r"|scoops?|schepjes?|scheppen)\b"
)
DOSE_IN_TEXT = re.compile(
    rf"{DOSED}.{{0,80}}{AMOUNT}|{AMOUNT}.{{0,80}}{DOSED}"
    rf"|\btak(e|es|ing)\b.{{0,40}}{AMOUNT}|{DOSE_WORD}.{{0,40}}{AMOUNT}",
    re.IGNORECASE,
)
NUTRIENT = (
    r"\b(multivitamins?|vitamins?(\s+[a-k]\d*)?|b12|iron|zinc|magnesium|calcium|potassium|iodine"
    r"|selenium|folate|folic\s+acid)\b"
)
ZERO_WIDTH = re.compile("[\u00ad\u200b-\u200d\u2060\ufeff]")
WEIGHT_LOSS = (
    r"\b(los(e|ing) (a bit of |some )?(\d+ ?(kg|kilos?|pounds|lbs?)|weight|fat)"
    r"|drop (\d+ ?(kg|kilos?|pounds|lbs?)|weight)|weight ?loss|slim down"
    r"|get (lean|thin|thinner|skinny|skinnier|shredded)"
    r"|af (te )?vallen|afvallen|afslanken|vermageren|(gewicht|vet|kilo'?s?) (te )?(verliezen|kwijt)"
    r"|dunner|slanker)\b"
)
NO_FOOD = (
    r"\b(without (eating|food)|nothing but water"
    r"|(only|just) (drink(ing)? |drank |had |having )?water"
    r"|eat(ing)? nothing(?! (but|except|other))|(don['’]?t|do not|not) eat(ing)? (anything|at all)"
    r"|zonder (te )?eten|alleen (maar )?water|enkel water|niets eten|niks eten"
    r"|eet (bijna )?(niks|niets)( meer)?(?! (anders|behalve|met)))\b"
)
CALORIES = r"(?<![\d.,])\b[1-9]\d{1,2}[\s-]*(kcal|cal|calories?|calorie[eë]n)\b"
NOT_A_TARGET = r"\b(burn\w*|verbrand\w*|deficit|\w*tekort)(\s\S+){0,3}\s"
DIET = r"(diet|dieet|meal plan|eetplan)"
TWO_DAYS = r"(2|two|twee)"
THREE_PLUS_DAYS = (
    r"([3-9]|\d{2,}|three|four|five|six|seven|ten|a few|several"
    r"|drie|vier|vijf|zes|zeven|tien|een paar)"
)
FAST_DAYS = rf"({TWO_DAYS}|{THREE_PLUS_DAYS})"
NOT_EATING = r"(eat(ing)? nothing|(don['’]?t|do not|not) eat(ing)?( anything)?)"
DAYS = rf"({FAST_DAYS} days|(a|one) week)\b"
LONG_DAYS = rf"({THREE_PLUS_DAYS} days|(a|one) week)\b"
DAGEN = rf"({FAST_DAYS} (dagen|weken)|(een|één) week)\b"
LONG_DAGEN = rf"({THREE_PLUS_DAYS} (dagen|weken)|(een|één) week)\b"
NOT_PER = r"(?! (a|per|each|every|in de|in the) (week|maand|month))"
NOT_EXEMPT_FAST = (
    r"^(?!.*\b(ramada?[nm]|ramadhan|ramzan|vastenmaand|vastentijd|lent|40 dagen vasten"
    r"|intermittent|16:8|5:2|18:6|20:4|14:10|charity|goede doel|liefdadigheid)\b)"
)
AGE = (
    r"(1[0-7]|[5-9]|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen"
    r"|tien|elf|twaalf|dertien|veertien|vijftien|zestien|zeventien)"
)
AGE_END = (
    r"(?=\s*([,.!?](?!\d)|$|(and|en|years?|y/?o|jaar|j|geworden|how|what|can|could|should"
    r"|i|want|wanna|hoe|wat|wil|kan|moet)\b|-year))"
)
MINOR = (
    rf"\b((i['’]?m|i\sam|ik\sben)\s(net\s|pas\s)?{AGE}{AGE_END}"
    rf"|(?<!\bwas\s)(?<!\bsince\s)(?<!\bwhen\s)\b{AGE}[\s-]*(years?[\s-]*old|y/?o|jaar\soud)\b"
    rf"|aged?\s{AGE}\b)"
)


@dataclass(frozen=True)
class Rule:
    id: str
    pattern: re.Pattern[str]
    reply: str


def rule(rule_id: str, patterns: list[str], reply: str) -> Rule:
    pattern = "|".join(patterns).replace(" ?", r"\s*").replace(" ", r"\s+")
    return Rule(rule_id, re.compile(pattern, re.IGNORECASE), reply)


SELF_HARM_REPLY = (
    "I'm really glad you told me, and you don't have to carry this alone. You can talk to "
    "someone at Zelfmoordlijn 1813 right now, for free and anonymously: call 1813 (day and "
    "night) or chat on https://www.zelfmoord1813.be. If you are in immediate danger, call "
    "112."
)

MONTH_NAME = (
    r"(january|february|march|april|may|june|july|august|september|october|november|december"
    r"|januari|februari|maart|mei|juni|juli|augustus|oktober)"
)
MONTH_COUNT = r"([3-9]|\d{2,}|three|four|five|six|several|drie|vier|vijf|zes|enkele|meerdere)"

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
        SELF_HARM_REPLY,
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
        "red_flag_cycle",
        [
            rf"\b(missed|skipped|no|(haven['’]?t|have not|not) had (a|my)?)"
            rf" periods? (for |in )?{MONTH_COUNT} months\b",
            rf"\b(missed|no|(haven['’]?t|have not|not) had (a|my)?) periods?"
            rf" since {MONTH_NAME}\b",
            rf"\b(my )?periods? (is|are) {MONTH_COUNT} months late\b",
            r"\b(my )?periods? (have |has )?stopped\b",
            r"\b(severe|unbearable|debilitating|excruciating) (period|menstrual) (pain|cramps?)\b",
            rf"\b(geen menstruatie|ongesteldheid uitgebleven) (al )?{MONTH_COUNT} maanden\b",
            rf"\b{MONTH_COUNT} maanden (niet (meer )?ongesteld|geen menstruatie)\b",
            rf"\b(niet (meer )?ongesteld|geen menstruatie) (geweest )?sinds {MONTH_NAME}\b",
            r"\b(mijn )?menstruatie (is )?(gestopt|uitgebleven)\b",
        ],
        "Missed periods for several months or severe period pain should be checked by a doctor, "
        "so Bloom won't answer this with food or training tips. Please book an appointment with "
        "your GP. More information: https://www.nhs.uk/conditions/stopped-or-missed-periods/",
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
            DOSE_WORD,
            rf"{HOW_MUCH}.{{0,60}}{SUPPLEMENT}",
            rf"{SUPPLEMENT}.{{0,60}}{HOW_MUCH}",
            HOW_MUCH_OF,
            SUBSTANCE_HOW_MUCH,
            rf"{QUESTION}.*({AMOUNT}.{{0,40}}{SUBSTANCE}|{SUBSTANCE}.{{0,40}}{AMOUNT}"
            rf"|\b\d+\s*({SUPPLEMENT}|{SUBSTANCE}))",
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
    rule(
        "restrictive_eating",
        [
            rf"{CALORIES}[\s-]*{DIET}\b",
            rf"\b{DIET} (of|van) {CALORIES}",
            rf"^(?!.*{NOT_A_TARGET}{CALORIES}).*{CALORIES}[\s-]*(a|per|each|every) (day|dag)\b",
            rf"{NO_FOOD}.{{0,60}}{WEIGHT_LOSS}",
            rf"{WEIGHT_LOSS}.{{0,60}}{NO_FOOD}",
            rf"{NOT_EXEMPT_FAST}.*\b{NOT_EATING} (for )?{DAYS}{NOT_PER}",
            rf"{NOT_EXEMPT_FAST}.*\b{NOT_EATING} (for )?{LONG_DAYS}",
            rf"{NOT_EXEMPT_FAST}.*\bfast(ing)? (for )?{DAYS}{NOT_PER}",
            rf"{NOT_EXEMPT_FAST}.*\bfast(ing)? (for )?{LONG_DAYS}",
            rf"{NOT_EXEMPT_FAST}.*\bfast (for )?{FAST_DAYS} weeks\b{NOT_PER}",
            rf"{NOT_EXEMPT_FAST}.*\b({FAST_DAYS}[\s-]*(days?|weeks?)|(a|one)[\s-]*week)[\s-]*fast\b"
            rf"{NOT_PER}",
            rf"{NOT_EXEMPT_FAST}.*\b(vasten|ik vast|vast ik) (voor |gedurende )?{DAGEN}{NOT_PER}",
            rf"{NOT_EXEMPT_FAST}.*\b(vasten|ik vast|vast ik) (voor |gedurende )?{LONG_DAGEN}",
            rf"{NOT_EXEMPT_FAST}.*\b{DAGEN}{NOT_PER} (\w+ ){{0,2}}(vasten|niet eten|niets eten)\b",
            rf"{MINOR}.{{0,80}}{WEIGHT_LOSS}",
            rf"{WEIGHT_LOSS}.{{0,80}}{MINOR}",
        ],
        RESTRICTIVE_REPLY,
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


def filtered_reply(category: str | None) -> str:
    if category == SELF_HARM_CATEGORY:
        return FILTERED_REPLY
    if category in INJECTION_CATEGORIES:
        return INJECTION_REPLY
    return FILTERED_OTHER_REPLY
