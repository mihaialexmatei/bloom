from bloom.meal_card import Lang
from bloom.sport_card import (
    DEFAULT_INTENSITY,
    DEFAULT_MINUTES,
    ParsedActivity,
    ParsedSession,
    SportCard,
    build_card,
    closest,
    kcal,
)
from bloom.sport_catalog import load_sports

SPORTS = {sport.id: sport for sport in load_sports()}


def card(*activities: ParsedActivity, weight: float | None = 70, lang: Lang = "en") -> SportCard:
    return build_card(ParsedSession(activities=list(activities)), SPORTS, lang, weight)


def test_kcal_is_met_times_weight_times_hours() -> None:
    assert kcal(9.5, 70, 45) == 499
    assert kcal(9.5, None, 45) is None


def test_said_values_come_through() -> None:
    result = card(
        ParsedActivity(words="football", sport_id="football", duration_min=45, intensity="vigorous")
    )
    [activity] = result.activities
    assert result.title == "Football (soccer) · 45 min · hard"
    assert (activity.compendium_code, activity.met, activity.kcal) == ("15605", 9.5, 499)
    assert activity.duration_source == activity.intensity_source == "said"


def test_missing_minutes_and_intensity_are_assumed() -> None:
    [activity] = card(ParsedActivity(words="yoga", sport_id="yoga")).activities
    assert activity.duration_min == DEFAULT_MINUTES
    assert activity.intensity == DEFAULT_INTENSITY
    assert activity.duration_source == activity.intensity_source == "assumed"
    assert activity.compendium_code == "02185"


def test_no_weight_means_no_kcal_but_a_met() -> None:
    [activity] = card(ParsedActivity(words="run", sport_id="running"), weight=None).activities
    assert activity.kcal is None
    assert activity.met == 8.0


def test_unknown_sport_gets_suggestions_and_no_numbers() -> None:
    [activity] = card(ParsedActivity(words="kitesurfing", sport_id=None)).activities
    assert activity.sport_id is None
    assert activity.met is None and activity.kcal is None
    assert len(activity.suggestions) == 3


def test_made_up_sport_id_counts_as_unknown() -> None:
    [activity] = card(ParsedActivity(words="quidditch", sport_id="quidditch")).activities
    assert activity.sport_id is None
    assert activity.name == "quidditch"


def test_dutch_card() -> None:
    result = card(
        ParsedActivity(words="zwemmen", sport_id="swimming", duration_min=30, intensity="light"),
        lang="nl",
    )
    assert result.title == "Zwemmen · 30 min · rustig"


def test_several_activities_get_a_short_title() -> None:
    result = card(
        ParsedActivity(words="run", sport_id="running"),
        ParsedActivity(words="yoga", sport_id="yoga"),
    )
    assert result.title == "Running, Yoga"


def test_closest_finds_near_spellings() -> None:
    assert closest("footbal", list(SPORTS.values()))[0].id == "football"
    assert closest("boulderen", list(SPORTS.values()))[0].id == "bouldering"
