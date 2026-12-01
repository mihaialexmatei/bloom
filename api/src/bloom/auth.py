import asyncio
import secrets
from typing import Annotated, Literal
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel

from bloom.dev_routes import DEV_ISSUER
from bloom.settings import Settings

bearer = HTTPBearer()
MICROSOFT = "https://login.microsoftonline.com/"
MCP_BEARER = "mcp."


class User(BaseModel):
    id: UUID


class SignIn(BaseModel):
    """How the web app signs in: the local dev token, or a Microsoft account of one tenant."""

    mode: Literal["dev", "microsoft", "none"]
    authority: str | None = None
    client_id: str | None = None


def sign_in(settings: Settings) -> SignIn:
    issuer = settings.auth_issuer or ""
    if settings.dev_routes and issuer == DEV_ISSUER:
        return SignIn(mode="dev")
    if issuer.startswith(MICROSOFT) and settings.auth_audience:
        # The issuer names the tenant, so only its accounts get a token the API accepts.
        authority = issuer.removesuffix("/v2.0")
        return SignIn(mode="microsoft", authority=authority, client_id=settings.auth_audience)
    return SignIn(mode="none")


def unauthorized() -> HTTPException:
    return HTTPException(
        status_code=401, detail="Not authenticated", headers={"WWW-Authenticate": "Bearer"}
    )


def mcp_bearer(secret: str, user_id: UUID) -> str:
    return f"{MCP_BEARER}{secret}.{user_id}"


def mcp_caller(request: Request, token: str) -> User:
    """The user an MCP tool acts for. Only this process knows the secret."""
    secret, _, user_id = token.removeprefix(MCP_BEARER).rpartition(".")
    if not secrets.compare_digest(secret.encode(), request.app.state.mcp_secret.encode()):
        raise unauthorized()
    try:
        user = User(id=UUID(user_id))
    except ValueError:
        raise unauthorized() from None
    request.state.via_mcp = True
    return user


async def current_user(
    request: Request, credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer)]
) -> User:
    if credentials.credentials.startswith(MCP_BEARER):
        return mcp_caller(request, credentials.credentials)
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
