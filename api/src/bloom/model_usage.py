from fastapi import HTTPException, Request

from bloom.auth import User

LIMITED = "Bloom has answered a lot today. Try again tomorrow."


async def count_request(request: Request, user: User) -> None:
    async with request.app.state.pool.connection() as conn:
        cur = await conn.execute(
            "insert into model_usage (user_id, day, requests) values (%s, current_date, 1)"
            " on conflict (user_id) do update set day = current_date, requests = case"
            " when model_usage.day = current_date then model_usage.requests + 1 else 1 end"
            " returning requests",
            (user.id,),
        )
        row = await cur.fetchone()
    if row is None or row[0] > request.app.state.settings.daily_requests_per_user:
        raise HTTPException(429, LIMITED)
