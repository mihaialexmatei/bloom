from bloom.eval_suggestions import Case, load_cases, score
from bloom.food_catalog import load_catalog
from bloom.food_match import Match


def test_set_ids_exist() -> None:
    catalog = load_catalog()
    ids = {item.id for item in catalog}
    names = {name.lower() for item in catalog for name in (item.name_en, item.name_nl)}
    cases = load_cases()
    assert len(cases) == 25
    for case in cases:
        assert case.fair, case.word
        assert set(case.fair) <= ids, case.word
        assert case.word.lower() not in names, case.word


def test_score_counts_a_fair_id_in_top_3() -> None:
    cases = [Case(word="pesto", fair=["olive_oil"]), Case(word="vla", fair=["milk"])]
    ranks = [
        [Match("butter", 0.9), Match("olive_oil", 0.8), Match("eggs", 0.7)],
        [Match("eggs", 0.9), Match("butter", 0.8), Match("pasta", 0.7), Match("milk", 0.6)],
    ]
    assert score(cases, ranks) == 0.5
