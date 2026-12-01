"""Log a meal from a photo: the vision model names the foods, the catalog gives the numbers."""

import base64
import binascii
import logging
from collections.abc import Mapping, Sequence
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from bloom.auth import User, current_user
from bloom.errors import ModelError
from bloom.food_catalog import FoodItem
from bloom.food_match import FoodMatcher, Match, MatchKind, match_names
from bloom.meal_card import MAX_GRAMS, Lang, MealCard, ParsedFood, ParsedMeal, build_card
from bloom.meal_routes import ParseResponse, plural
from bloom.meal_trace import PHOTO_POLICY_VERSION, LogStep, save_log_trace
from bloom.model_usage import count_request
from bloom.photo_parser import PhotoFood, PhotoParser, PhotoResult, cleaned

log = logging.getLogger(__name__)
router = APIRouter()

MAX_PHOTO_BYTES = 1_572_864
JPEG_SIGNATURE = b"\xff\xd8\xff"


class PhotoRequest(BaseModel):
    # The photo as base64 text (the app sends a JPEG it has already shrunk); room for 1.5 MiB.
    image: str = Field(max_length=2_100_000)
    lang: Lang = "en"


def decode_photo(text: str) -> bytes:
    """The photo's bytes, or a 422 before any model is called."""
    try:
        image = base64.b64decode(text, validate=True)
    except binascii.Error:
        raise HTTPException(422, "the photo is not valid base64") from None
    if len(image) > MAX_PHOTO_BYTES:
        raise HTTPException(422, "the photo is too big")
    if not image.startswith(JPEG_SIGNATURE):
        raise HTTPException(422, "the photo must be a JPEG")
    return image


def photo_steps(
    result: PhotoResult,
    ranks: Sequence[Sequence[Match]],
    kinds: Sequence[MatchKind],
    matcher: FoodMatcher,
    card: MealCard,
) -> list[LogStep]:
    """The trace of a photo: catalog ids and numbers only, never what the model called a food."""
    foods = result.foods
    known = [item for item in card.items if item.catalog_id]
    unknown = len(card.items) - len(known)
    with_grams = sum(food.grams is not None for food in foods)
    estimated = sum(item.amount_source == "estimated" for item in card.items)
    matched = f"Matched {plural(len(known), 'food')}" + (f", {unknown} unknown" if unknown else "")
    return [
        LogStep(
            name="parse",
            summary=f"Saw {plural(len(foods), 'food')} in the photo",
            detail={"foods": len(foods), "with_grams": with_grams},
            duration_ms=result.duration_ms,
            usage=result.usage,
        ),
        LogStep(
            name="match",
            summary=matched,
            detail={
                "matcher": matcher.kind,
                "threshold": matcher.threshold,
                "foods": [
                    {
                        "catalog_id": ranked[0].catalog_id
                        if ranked and ranked[0].score >= matcher.threshold
                        else None,
                        "score": ranked[0].score if ranked else None,
                        "by": kind,
                    }
                    for ranked, kind in zip(ranks, kinds, strict=True)
                ],
            },
        ),
        LogStep(
            name="amounts",
            summary=f"{estimated} estimated, {len(card.items) - estimated} assumed",
            detail={
                "items": [
                    {
                        "catalog_id": item.catalog_id,
                        "grams": item.grams,
                        "amount_source": item.amount_source,
                    }
                    for item in card.items
                ]
            },
        ),
        LogStep(
            name="line",
            summary=f"Line: {card.line_rule}" if card.line_rule else "No line",
            detail={"rule": card.line_rule},
        ),
    ]


async def card_from_foods(
    foods: Sequence[PhotoFood],
    catalog: Mapping[str, FoodItem],
    matcher: FoodMatcher,
    lang: Lang,
    *,
    synonyms: Mapping[str, str],
) -> tuple[MealCard, list[list[Match]], list[MatchKind], FoodMatcher]:
    """Match the seen foods to the catalog (synonym list first) and build the card. Also returns
    how each food was matched and the matcher used."""
    ranks: list[list[Match]] = []
    kinds: list[MatchKind] = []
    if foods:
        ranks, kinds, matcher = await match_names(
            matcher, list(catalog.values()), synonyms, [food.name for food in foods]
        )
    parsed: list[ParsedFood] = []
    first_of: dict[str, int] = {}
    suggestions: dict[str, list[FoodItem]] = {}
    for food, ranked in zip(foods, ranks, strict=True):
        if ranked and ranked[0].score >= matcher.threshold:
            catalog_id = ranked[0].catalog_id
            if catalog_id in first_of:
                # Two foods matched the same catalog food: one item, their amounts added.
                same = parsed[first_of[catalog_id]]
                if food.grams is not None:
                    same.grams = min((same.grams or 0) + food.grams, MAX_GRAMS)
                continue
            first_of[catalog_id] = len(parsed)
            parsed.append(ParsedFood(words=food.name, catalog_id=catalog_id, grams=food.grams))
        else:
            parsed.append(ParsedFood(words=food.name, grams=food.grams))
            suggestions[food.name] = [catalog[match.catalog_id] for match in ranked]
    card = build_card(ParsedMeal(foods=parsed), catalog, lang, suggestions, "estimated")
    return card, ranks, kinds, matcher


@router.post(
    "/meals/photo",
    response_model=ParseResponse,
    responses={503: {"description": "Model unavailable"}},
)
async def parse_photo(
    body: PhotoRequest, request: Request, user: Annotated[User, Depends(current_user)]
) -> ParseResponse:
    state = request.app.state
    catalog: Mapping[str, FoodItem] = state.catalog
    parser: PhotoParser = state.photo_parser
    image = decode_photo(body.image)
    await count_request(request, user)
    try:
        result = await parser.parse(image, "image/jpeg")
    except ModelError as error:
        # The message names the error type, never the photo.
        log.warning("photo parse failed: %s", error)
        raise HTTPException(503, "Bloom can't read that photo right now") from None
    foods = cleaned(result.foods)
    result = result.model_copy(update={"foods": foods})
    card, ranks, kinds, matcher = await card_from_foods(
        foods, catalog, state.food_matcher, body.lang, synonyms=state.synonyms
    )
    async with state.pool.connection() as conn:
        trace_id = await save_log_trace(
            conn,
            user.id,
            state.settings,
            photo_steps(result, ranks, kinds, matcher, card),
            policy_version=PHOTO_POLICY_VERSION,
        )
    return ParseResponse(card=card, trace_id=trace_id)
