from bloom.exercise_catalog import load_exercises
from bloom.exercise_match import load_aliases
from bloom.meal_card import Lang
from bloom.sport_card import (
    DEFAULT_INTENSITY,
    DEFAULT_MINUTES,
    CardSet,
    ParsedActivity,
    ParsedExercise,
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


EXERCISES = {exercise.id: exercise for exercise in load_exercises()}
ALIASES = load_aliases(list(EXERCISES.values()))


def gym_card(
    *exercises: ParsedExercise, activities: list[ParsedActivity] | None = None
) -> SportCard:
    session = ParsedSession(activities=activities or [], exercises=list(exercises))
    return build_card(session, SPORTS, "en", None, EXERCISES, ALIASES)


def test_matched_exercise_gets_its_catalog_id() -> None:
    card_ = gym_card(ParsedExercise(words="bench", sets=3, reps=8, kg=40, rating="easy"))
    [exercise] = card_.exercises
    assert exercise.exercise_id == "barbell_bench_press_medium_grip"
    assert exercise.key == exercise.exercise_id
    assert exercise.name == "Barbell Bench Press - Medium Grip"
    assert exercise.sets == [CardSet(reps=8, kg=40)] * 3
    assert (exercise.sets_source, exercise.rating, exercise.suggestions) == ("said", "easy", [])
    assert card_.title == "Barbell Bench Press - Medium Grip · 3 × 8 × 40 kg"


def test_own_exercise_gets_three_suggestions() -> None:
    [exercise] = gym_card(ParsedExercise(words="benchpress thing", sets=2, reps=5)).exercises
    assert exercise.exercise_id is None
    assert exercise.key == "own:benchpress thing"
    assert exercise.name == "benchpress thing"
    assert len(exercise.suggestions) == 3


def test_missing_set_count_is_one_assumed_set_and_numbers_stay_empty() -> None:
    [exercise] = gym_card(ParsedExercise(words="squat")).exercises
    assert exercise.sets == [CardSet(reps=None, kg=None)]
    assert exercise.sets_source == "assumed"


def test_sport_and_gym_card_title_names_both() -> None:
    card_ = gym_card(
        ParsedExercise(words="bench", sets=3, reps=8, kg=40),
        activities=[ParsedActivity(words="ran", sport_id="running", duration_min=30)],
    )
    assert card_.title == "Running, Barbell Bench Press - Medium Grip"


def test_numbers_copied_into_the_name_are_cleaned_off() -> None:
    [squat] = gym_card(ParsedExercise(words="squat 5x5 at 60 kg", sets=5, reps=5, kg=60)).exercises
    assert squat.exercise_id == "barbell_squat"
    [bench] = gym_card(ParsedExercise(words="bankdrukken 3x8 op 40, zwaar")).exercises
    assert bench.exercise_id == "barbell_bench_press_medium_grip"
    [own] = gym_card(ParsedExercise(words="landmine twist 3 x 12 @ 10kg, easy")).exercises
    assert own.name == "landmine twist"


def test_a_name_with_a_rating_word_still_matches() -> None:
    [exercise] = gym_card(ParsedExercise(words="Good mornings", sets=3, reps=8)).exercises
    assert exercise.exercise_id == "good_morning"


def test_effort_words_copied_into_the_name_are_cleaned_off() -> None:
    [exercise] = gym_card(ParsedExercise(words="lat pulldown 3x12 moderate")).exercises
    assert exercise.exercise_id == "wide_grip_lat_pulldown"


def test_a_copied_weight_in_any_form_is_cleaned_off() -> None:
    for words in (
        "lat pulldown 3x12x20",
        "lat pulldown with 20kg",
        "lat pulldown 20 kilo moderate",
    ):
        [exercise] = gym_card(ParsedExercise(words=words)).exercises
        assert exercise.exercise_id == "wide_grip_lat_pulldown", words
