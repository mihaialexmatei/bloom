"""The cycle phase as the gym log needs it: is a dip in strength expected on this day?"""

from datetime import date
from uuid import UUID


def expected_dip(user_id: UUID, day: date) -> bool | None:
    """True on period days and the days just before, False on other days, None when unknown.

    Cycle tracking (opt-in, off by default) doesn't exist yet, so this is always None and the
    progression rule's cycle branch (rule R) stays off. When cycle tracking ships, only this body
    changes: the phase comes from the user's logged period dates by date maths, never a model.
    """
    return None
