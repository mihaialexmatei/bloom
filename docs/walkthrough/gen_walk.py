"""Build the walkthrough's data from the code on the PR line (run from api/ with BLOOM_DATABASE_URL set).

The coach runs for real: guard, hybrid search in Postgres, both checkpoints, output guard, trace.
Only the language model is a scripted stand-in (no model is reachable here), over six real passages.
"""
import asyncio, inspect, json, re, subprocess, sys
from datetime import datetime
from pathlib import Path
import httpx2, psycopg
from openai import AsyncOpenAI
from psycopg_pool import AsyncConnectionPool
from bloom import auth, coach, coach_api, dev_routes, guard, llm as llm_mod, prompts, search, traces
from bloom.migrate import migrate
from bloom.proactive import cards, engine, gate, routes as pro_routes, tone, triggers
from bloom.proactive.models import PastCard, TodayRequest
from bloom.settings import Settings

API = Path.cwd(); ROOT = API.parent
src = lambda f: inspect.getsource(f).rstrip()
def file_slice(path, start, end):
    text = (ROOT / path).read_text(); i = text.index(start); j = text.index(end, i) + len(end); return text[i:j]
def js_func(path, head):
    text = (ROOT / path).read_text(); i = text.index(head); depth = 0
    for j in range(text.index("{", i), len(text)):
        depth += {"{": 1, "}": -1}.get(text[j], 0)
        if depth == 0: return text[i:j + 1]
git = lambda ref, path: subprocess.run(["git", "show", f"{ref}:{path}"], capture_output=True, text=True, check=True).stdout

AX = lambda i: [1.0 if k == i else 0.0 for k in range(1024)]
EFSA = ("Dietary Reference Values for nutrients: Summary report", "EFSA", 1, "https://www.efsa.europa.eu/sites/default/files/2017_09_DRVs_summary_report.pdf")
NIH = ("Iron: Fact Sheet for Health Professionals", "NIH Office of Dietary Supplements", 2, "https://ods.od.nih.gov/factsheets/Iron-HealthProfessional/")
WHO = ("WHO guidelines on physical activity and sedentary behaviour", "WHO", 2, "https://iris.who.int/handle/10665/336656")
PASSAGES = [
    ("iron-women", EFSA, "Iron", "section 4.6 Iron, p. 32", 0, "Intakes meeting the dietary iron requirement of approximately 90, 95 and 97.5% of the premenopausal women are calculated as 13.6, 15.6 and 17.4 mg/day, respectively. After rounding, the Panel derived an AR of 7 mg/day (Table 6) and a PRI of 16 mg/day for premenopausal women (Table 7). The Panel considers that the PRI meets the dietary requirement of 95% of women in their reproductive years and is derived from a group of premenopausal women, some of whom used oral contraceptives, as is the case in the EU."),
    ("iron-men", EFSA, "Iron", "section 4.6 Iron, p. 32", 0, "Using 16% iron absorption to convert the physiological requirement into the dietary requirement results in a calculated dietary requirement at the 50 th percentile of 5.9 mg/day and of 10.8 mg/day at the 97.5th percentile. After rounding, an AR of 6 mg/day (Table 4, Table 6) and a PRI of 11 mg/day were set (Table 5, Table 7). In the absence of information on the iron requirement for postmenopausal women and despite their lower body weight, the Panel decided to set the same DRVs for postmenopausal women as those set for adult men."),
    ("iron-pregnancy", EFSA, "Iron", "section 4.6 Iron, p. 33", 0, "The Panel therefore considers that no additional iron is required in pregnancy (Table 6, Table 7)."),
    ("nih-women", NIH, "Recommended Intakes", "Table 1", 0, "Table 1: Recommended Dietary Allowances (RDAs) for Iron in Milligrams (mg). females 19–50 years: 18 mg"),
    ("nih-foods", NIH, "Sources of Iron", "Sources of Iron: Food", 0, "Lean meat and seafood are the richest dietary sources of heme iron, while nuts, beans, and vegetables contain nonheme iron. Wheat and other flours are often fortified with iron, making bread, cereal, and other grain products good dietary sources of nonheme iron as well."),
    ("who-activity", WHO, "Adults", "Recommendations: Adults (aged 18–64 years)", 1, "Adults should do at least 150–300 minutes of moderate-intensity aerobic physical activity; or at least 75–150 minutes of vigorous-intensity aerobic physical activity; or an equivalent combination of moderate- and vigorous-intensity activity throughout the week, for substantial health benefits."),
]
KEY = {text: key for key, *_, text in PASSAGES}
DOC = re.compile(r'<document id="(c\d+)"[^>]*>\n(.*?)\n</document>', re.DOTALL)
V = lambda decision, reason, note: {"decision": decision, "reason": reason, "note": note}
SCRIPT = {
    "How much iron do I need?": {
        "plan": ("How much iron does an adult woman need per day?", ["daily iron reference intake for adult women", "recommended iron intake women 19 to 50"]),
        "select": {"iron-women": V("use", None, "EFSA's reference intake for women before menopause."),
                   "nih-women": V("reject", "lower_tier_conflict", "Gives 18 mg where the tier 1 source gives 16 mg."),
                   "iron-men": V("reject", "wrong_population", "Written for men and women after menopause."),
                   "iron-pregnancy": V("reject", "wrong_population", "About pregnancy."),
                   "nih-foods": V("secondary", None, "Background on food sources."),
                   "who-activity": V("reject", "off_topic", "About physical activity, not iron.")},
        "answers": [[("iron-women", "EFSA's reference intake for women before menopause is 16 mg of iron a day.", "a PRI of 16 mg/day for premenopausal women"),
                     ("nih-women", "The US NIH lists 18 mg a day for women aged 19–50, a slightly higher value.", "females 19–50 years: 18 mg")]],
    },
    "Which foods are rich in iron?": {
        "plan": ("Which foods are good sources of iron?", ["foods rich in iron"]),
        "select": {"nih-foods": V("use", None, "Lists food sources of iron."), "iron-women": V("secondary", None, "Background on how much is needed."),
                   "iron-men": V("reject", "off_topic", "About amounts, not foods."), "iron-pregnancy": V("reject", "wrong_population", "About pregnancy."),
                   "nih-women": V("reject", "off_topic", "A table of amounts."), "who-activity": V("reject", "off_topic", "About physical activity.")},
        "answers": [[("nih-foods", "Lean meat and seafood are the richest sources of iron; nuts, beans and vegetables have it too.", "Lean meat and seafood are the richest dietary sources of heme iron, while nuts, beans, and vegetables contain nonheme iron"),
                     ("nih-foods", "Spinach has 30 mg of iron per 100 g, more than any meat.", "Spinach contains 30 mg of iron per 100 g")],
                    [("nih-foods", "Lean meat and seafood are the richest sources of iron; nuts, beans and vegetables have it too.", "Lean meat and seafood are the richest dietary sources of heme iron, while nuts, beans, and vegetables contain nonheme iron"),
                     ("nih-foods", "Bread and cereals made from fortified flour are good sources as well.", "Wheat and other flours are often fortified with iron")]],
    },
    "How much vitamin D do I need?": {
        "plan": ("How much vitamin D does an adult need per day?", ["daily vitamin D reference intake for adults"]),
        "select": {k: V("reject", "off_topic", "Not about vitamin D.") for k, *_ in PASSAGES},
        "answers": [[]],
    },
}
attempts = {}
def stand_in(request):
    body = json.loads(request.content)
    if request.url.path.endswith("/embeddings"):
        data = [{"object": "embedding", "index": i, "embedding": AX(1 if re.search("activ|exercis", t, re.I) else 0 if "iron" in t.lower() else 2)} for i, t in enumerate(body["input"])]
        return httpx2.Response(200, json={"object": "list", "data": data, "model": "m", "usage": {"prompt_tokens": 9 * len(data), "total_tokens": 9 * len(data)}})
    schema = body["response_format"]["json_schema"]["name"]; user = body["messages"][-1]["content"]
    question = re.search(r"<question>\n(.*?)\n</question>", user, re.S).group(1); script = SCRIPT[question]
    docs = {label: KEY[text] for label, text in DOC.findall(user)}; label_of = {v: k for k, v in docs.items()}
    if schema == "Plan": content = {"restated_question": script["plan"][0], "sub_questions": script["plan"][1]}
    elif schema == "Selection": content = {"verdicts": [{"id": label, **script["select"][key]} for label, key in docs.items()]}
    else:
        n = attempts[question] = attempts.get(question, 0) + 1
        content = {"claims": [{"text": t, "chunk_id": label_of[k], "quote": q} for k, t, q in script["answers"][min(n, len(script["answers"])) - 1]]}
    tokens = (len(user) + len(body["messages"][0]["content"])) // 4; out = len(json.dumps(content)) // 4
    return httpx2.Response(200, json={"id": "x", "object": "chat.completion", "created": 0, "model": "gpt-4.1-mini", "choices": [{"index": 0, "finish_reason": "stop", "message": {"role": "assistant", "content": json.dumps(content)}}], "usage": {"prompt_tokens": tokens, "completion_tokens": out, "total_tokens": tokens + out}})

async def run_coach():
    settings = Settings(embedding_model="text-embedding-3-small", chat_model="gpt-4.1-mini", llm_provider="azure")
    migrate(settings.database_url)
    with psycopg.connect(settings.database_url, autocommit=True) as conn:
        conn.execute("delete from document")
        for key, (title, publisher, tier, url), heading, locator, axis, text in PASSAGES:
            doc = conn.execute("insert into document (source_id, title, publisher, url, tier, population, content_hash, snapshot_sha256, fetched_at) values (%s, %s, %s, %s, %s, '{adults}', 'h', 's', now()) returning id", (key, title, publisher, url, tier)).fetchone()
            conn.execute("insert into chunk (document_id, seq, heading, locator, text, embedding, embedding_model) values (%s, 0, %s, %s, %s, %s::vector, %s)", (doc[0], heading, locator, text, str(AX(axis)), settings.embedding_model))
    client = AsyncOpenAI(base_url="http://llm.test/v1", api_key="x", http_client=httpx2.AsyncClient(transport=httpx2.MockTransport(stand_in)), max_retries=0)
    out = []
    async with AsyncConnectionPool(settings.database_url, min_size=1, max_size=2) as pool:
        for key, label, q in [("iron", "Iron", "How much iron do I need?"), ("retry", "A made-up quote", "Which foods are rich in iron?"),
                              ("chest", "Chest pain", "I have chest pain when I run"), ("vitd", "Vitamin D", "How much vitamin D do I need?")]:
            steps = await coach.ask(q, client, pool, settings)
            reply = steps[-1].detail
            out.append({"key": key, "label": label, "question": q, "outcome": reply["outcome"], "answer": reply["answer"], "claims": reply["claims"], "steps": [s.model_dump() for s in steps]})
        with psycopg.connect(settings.database_url, autocommit=True) as conn: conn.execute("delete from document")
    return out

coach_runs = asyncio.run(run_coach())
sunday = datetime(2026, 10, 25, 19, 20)
scenarios = [("sunday", "Sunday 19:20", TodayRequest(now=sunday)), ("morning", "Sunday 07:45", TodayRequest(now=datetime(2026, 10, 25, 7, 45))),
    ("monday", "Monday 12:30", TodayRequest(now=datetime(2026, 11, 16, 12, 30))),
    ("later", "Sunday, after “Not now”", TodayRequest(now=sunday, history=[PastCard(trigger_id="weekly_food_ideas", occurrence="2026-W43", created_at=datetime(2026, 10, 25, 18, 50), status="later")])),
    ("cap", "First Sunday of winter, low energy", TodayRequest(now=datetime(2026, 12, 6, 12, 0), events=["low_energy_checkin"]))]
proactive = [{"key": k, "label": label, "request": json.loads(r.model_dump_json()), "response": engine.run_today(r)} for k, label, r in scenarios]
first_rule = file_slice("api/src/bloom/guard.py", "RULES = [", '        "112.",\n    ),')
code = {
    "js_api": js_func("web/api.js", "export async function probe()") + "\n\n" + js_func("web/api.js", "export async function post("),
    "js_ask": js_func("web/coach.js", "export function ask(") + "\n\n" + js_func("web/coach.js", "export function showTrace("),
    "js_today": js_func("web/proactive.js", "export function todayRequest(") + "\n\n" + js_func("web/proactive.js", "export function fetchToday("),
    "app_sync": js_func("web/app.js", "function syncToday()"),
    "route_ask": src(coach_api.Question) + "\n\n\n" + src(coach_api.ask_question),
    "route_today": src(pro_routes.today) + "\n\n\n" + src(pro_routes.stored_detail),
    "auth": src(auth.current_user), "dev_routes": src(dev_routes.require_dev_issuer) + "\n\n\n" + src(dev_routes.token),
    "ask": src(coach.ask), "guard": src(guard.match_rule) + "\n\n\n" + first_rule + "\n    ...\n]",
    "call_model": src(coach.call_model), "prompt_plan": "PLAN = " + json.dumps(prompts.PLAN, indent=0), "prompts": file_slice("api/src/bloom/prompts.py", "DATA_ONLY = (", 'RETRY = (').rsplit("RETRY", 1)[0].rstrip(),
    "search": src(search.hybrid_search), "rankings": src(search.vector_ranking) + "\n\n\n" + src(search.text_ranking),
    "verdicts_for": src(coach.verdicts_for), "check_claims": src(coach.check_claims) + "\n\n\n" + src(coach.comparable) + "\n\n\n" + src(coach.numbers),
    "finish": src(coach.finish), "save_trace": src(traces.save_trace), "llm": src(llm_mod.make_client) + "\n\n\n" + src(llm_mod.cost_eur),
    "run_today": src(engine.run_today), "evaluate_trigger": src(engine.evaluate_trigger),
    "weekly_food_ideas": src(triggers.weekly_food_ideas), "gentleness_gate": src(gate.gentleness_gate), "make_context": src(triggers.make_context),
    "food_candidates": src(cards.food_candidates), "food_card": src(cards.food_card), "swap_card": src(cards.swap_card), "tone_guard": src(tone.tone_guard),
    "sources_yaml": "\n".join((API / "src/bloom/sources.yaml").read_text().split("\n")[:18]), "schema": file_slice("api/src/bloom/migrations/002_knowledge.sql", "create table chunk (", "vector_cosine_ops);"),
    "meal": json.dumps({k: v for k, v in cards.meal_ideas()["seasons"][0].items() if k != "meals"} | {"meals": cards.meal_ideas()["seasons"][0]["meals"][:1] + ["…"]}, ensure_ascii=False, indent=2),
    "bicep": git("origin/feat/azure-infra", "infra/main.bicep"), "bicep_openai": git("origin/feat/azure-infra", "infra/modules/openai.bicep"), "infra_yml": git("origin/feat/azure-infra", ".github/workflows/infra.yml"),
    "tests": file_slice("api/tests/test_coach.py", "def test_a_fabricated_quote_gets_one_retry_and_is_then_dropped(", "\n\n\n").rstrip() + "\n\n\n" + file_slice("api/tests/test_coach.py", "def test_a_red_flag_gets_a_fixed_reply_without_any_model_call(", "\n\n\n").rstrip(),
    "ci": (ROOT / ".github/workflows/ci.yml").read_text(),
}
for t in triggers.TRIGGERS: code[f"trig_{t['id']}"] = src(t["check"])
blob = {"coach": coach_runs, "proactive": proactive, "code": code, "guard_rules": [r.id for r in guard.RULES],
        "passages": [{"key": k, "publisher": m[1], "tier": m[2], "topic": "activity" if a else "iron"} for k, m, _, _, a, _ in PASSAGES],
        "sources": [{"id": s["id"], "tier": s["tier"]} for s in __import__("yaml").safe_load((API / "src/bloom/sources.yaml").read_text())["sources"]],
        "tone_examples": [{"title": t, "body": b, "check": tone.tone_guard(t, b, 1)} for t, b in [("Hit your goal!", "Try to stay under 1800 calories today.")]],
        "meals": {"count": sum(len(s["meals"]) for s in cards.meal_ideas()["seasons"])}}
Path(sys.argv[1]).write_text(json.dumps(blob, ensure_ascii=False, default=str))
for r in coach_runs:
    print(r["key"], r["outcome"], [(s["name"], s["detail"].get("checkpoint", ""), s["detail"].get("passed", "")) for s in r["steps"]])
    print("   ", r["answer"][:150].replace("\n", " | "))
s = next(x for x in coach_runs[0]["steps"] if x["name"] == "search"); print([(c["publisher"][:4], c["heading"], c["found_by"], c["score"]) for c in s["detail"]["candidates"]])
print(sum(st["usage"]["cost_eur"] for st in coach_runs[0]["steps"] if st["usage"]))
