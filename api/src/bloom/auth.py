import asyncio
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel

from bloom.settings import Settings

bearer = HTTPBearer()


class User(BaseModel):
    id: UUID


def unauthorized() -> HTTPException:
    return HTTPException(
        status_code=401, detail="Not authenticated", headers={"WWW-Authenticate": "Bearer"}
    )


async def current_user(
    request: Request, credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer)]
) -> User:
    settings: Settings = request.app.state.settings
    jwks: jwt.PyJWKClient | None = request.app.state.jwks
    pool: AsyncConnectionPool = request.app.state.pool
    if jwks is None or not settings.auth_issuer or not settings.auth_audience:
        raise unauthorized()
    token = credentials.credentials
    try:
        # The key fetch uses blocking urllib, so it runs off the event loop.
        key = await asyncio.to_thread(jwks.get_signing_key_from_jwt, token)
        claims = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            issuer=settings.auth_issuer,
            audience=settings.auth_audience,
            options={"require": ["exp", "sub", "iss", "aud"]},
            leeway=30,
        )
    except jwt.PyJWKClientConnectionError:
        raise HTTPException(status_code=503, detail="Sign-in is unavailable") from None
    except jwt.PyJWTError:
        raise unauthorized() from None
    async with pool.connection() as conn:
        cur = await conn.execute(
            "insert into app_user (entra_subject) values (%s)"
            " on conflict (entra_subject) do update set entra_subject = excluded.entra_subject"
            " returning id",
            (claims["sub"],),
        )
        row = await cur.fetchone()
    if row is None:
        raise RuntimeError("upsert returned no row")
    return User(id=row[0])
