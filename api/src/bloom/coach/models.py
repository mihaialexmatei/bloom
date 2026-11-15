"""What the coach API accepts. Pydantic only checks the input; everything the coach builds
internally is plain dicts, returned as JSON."""

from typing import Any, Literal

from pydantic import BaseModel, Field

Region = Literal["kortrijk", "valencia"]
Trace = dict[str, Any]


class Profile(BaseModel):
    """What the coach may use about the person. Everything is optional except the region."""

    sex: Literal["female", "male"] | None = None
    age: int | None = Field(default=None, ge=13, le=120)
    weight_kg: float | None = Field(default=None, gt=25, lt=350)
    pregnant: bool = False
    lactating: bool = False
    vegetarian: bool = False
    trains: bool = False
    region: Region = "kortrijk"


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    profile: Profile = Profile()
