# Food synonyms: design (short)

Date: 24 Nov 2026 · Owner: Ada · Status: approved by Ada (24 Nov 2026)
Branch: `feat/meal-photo` (follows `2026-11-24-meal-photo-design.md`).

## Why

Trying photo logging with the local model (24 Nov), Ada's plate was read correctly ("spaghetti", "tomato sauce",
"peppers"), but spaghetti and tomato sauce were not filled in: the card asked "Is it one of these?" for foods
that are obvious. The scores show why: the small local matching model gives spaghetti → pasta 0.55 and
→ couscous 0.55, tomato sauce → tomato_passata 0.56 and → red_pepper 0.58, all under the 0.6 bar. Lowering the
bar would also auto-match wrong foods ("bolognese sauce" → mozzarella 0.57). Obvious names must be filled in
automatically, for photos and typed meals.

## Goals

- A synonym list maps common food names (English and Dutch) to catalog ids: "spaghetti", "penne",
  "macaroni" → `pasta`; "tomato sauce", "tomatensaus" → `tomato_passata`; "grilled chicken" → `chicken_breast`.
- A name on the list is matched automatically, before matching by meaning. Names not on the list work as today.
- Works for photos and for typed meals (an unknown word from the text parser that is on the list becomes that
  food instead of a question).
- The trace says how each food was matched: synonym, meaning or spelling.
- A before/after score on the photo evaluation, for free (the cached model answers are re-matched; no photo model runs).

## Non-goals

- Remembering each user's own choices (option B, 24 Nov): maybe later, on top of this.
- A better or paid matching model (option C): compared during the Azure run.
- Changing the 0.6 threshold.

## Anti-goals

- A synonym that is wrong for some users ("chips" means fries in Belgium and crisps in English): ambiguous
  names stay off the list, so the user is asked.
- Growing the list from the 80 test photos: that would make the reported test score look better than it is.

## Approaches (Ada chose A, 24 Nov)

- **A. Synonym list, checked first** (chosen): free, predictable, easy to explain; must be kept up to date.
- B. Remember the user's own choices: personal data, only helps the second time, more work. Later, maybe.
- C. A better matching model: untested, costs a little, still needs a threshold. Part of the Azure comparison.

## Design

- **The list:** `api/src/bloom/data/food_synonyms.csv`, columns `words,catalog_id`, one name per row,
  lowercase. A test checks that every id exists in the catalog, no name appears twice, and no name is also
  another food's catalog name.
- **Matching a name:** lowercase, trim, collapse spaces. A name matches when it equals a synonym, or a catalog
  food's English or Dutch name or id (with `_` read as a space), also after dropping a plural `s` or `es`.
  A match gets score 1.0 and the matcher kind `synonym`.
- **Where:** in `food_match.py`, a step that runs before `rank_or_spell`; only names it does not resolve go on
  to matching by meaning or spelling. The photo flow and `/meals/parse` both use it.
- **Typed meals:** an unknown food (the parser gave no catalog id) whose words match the list becomes that
  catalog food, with the parser's amount, or the normal portion if none was said.
- **Trace:** each food in the `match` step gets `"by": "synonym" | "meaning" | "spelling"`. Policy versions
  move to `meal-parse-v2` and `meal-photo-v2`, because the matching changed.
- **First list (about 60–100 names):** common pasta shapes, rice, bread and potato words, sauces, meats, cheeses,
  vegetables and drinks, in English and Dutch, plus the names that ended up unknown on the 20 **tuning** photos.
  Never from the test photos.
- **Score:** re-score the tune and test photos from the cache with the list, next to the existing results
  (before/after: kcal error, unknown share). The suggestions set (25 words) is left as it is; any of its words
  that the list now matches is reported, not hidden.

## Left to the builder

- The exact first list, within the rules above.
- How the plural rule is written.

## Results (25 Nov 2026)

Local qwen2.5vl photo evaluation, threshold 0.6, before (commits `dev` / `6880590`) and after (commit `f15354e`). Files: `api/evals/results/20261124-211415-photos-qwen2.5vl-tune.json`, `20261124-231405-photos-qwen2.5vl-tune.json`, `20261124-220457-photos-qwen2.5vl-test.json`, `20261124-231413-photos-qwen2.5vl-test.json`.

| Split | Median kcal error | Matched-only median | Unknown share |
|---|---|---|---|
| tune (20 dishes) | 47.8 % to 42.9 % | 47.8 % to 36.8 % | 25.4 % to 22.2 % |
| test (80 dishes) | 56.5 % to 57.3 % | 58.3 % to 57.6 % | 24.1 % to 19.2 % |

- Fewer foods stay unknown, but the calorie error barely moves on the test photos, because most error comes from the model's gram estimates, not from matching.
- Of the 25 words in `api/evals/suggestions_v1.yaml`, "spaghetti" is now answered by the list, so the suggestions score for it no longer reflects what users see.
- Caveat: 11 list names occur in the test photos' cached answers but not in the tuning photos' ("tomato sauce", "bell peppers", "toast", "potato", "shrimp", "parmesan cheese", "feta cheese", "cherry tomatoes", "strawberry", "blueberry", "yogurt"). They are general food words (and "tomato sauce" comes from this design), but it cannot be proven they were not influenced by the test answers, so read the drop in unknown share on the test split with care.
- "soft drink" matches the catalog's cola-with-sugar entry through the catalog id rule, so diet drinks are over-counted; the user can correct it on the card.
