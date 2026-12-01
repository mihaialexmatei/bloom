import hashlib
import secrets
from dataclasses import dataclass
from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from psycopg_pool import AsyncConnectionPool
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from bloom.auth import User, current_user

router = APIRouter(prefix="/connect/tokens")

PREFIX = "bloom_"
MAX_TOKENS = 5

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class NewToken(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Name = Field(default="Claude")


class TokenInfo(BaseModel):
    id: UUID
    name: str
    created_at: datetime
    last_used_at: datetime | None


class CreatedToken(TokenInfo):
    token: str


class TokenList(BaseModel):
    tokens: list[TokenInfo]


@dataclass(frozen=True)
class Owner:
    token_id: UUID
    user_id: UUID


def digest(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


async def owner_of(pool: AsyncConnectionPool, token: str) -> Owner | None:
    if not token.startswith(PREFIX):
        return None
    async with pool.connection() as conn:
        cur = await conn.execute(
            "select id, user_id from mcp_token where token_hash = %s", (digest(token),)
        )
        row = await cur.fetchone()
    return Owner(token_id=row[0], user_id=row[1]) if row else None


async def count_call(pool: AsyncConnectionPool, owner: Owner, limit: int) -> bool:
    """Count one tool call for the person today; False once they are over the daily limit."""
    async with pool.connection() as conn:
        await conn.execute(
            "update mcp_token set last_used_at = now() where id = %s", (owner.token_id,)
        )
        cur = await conn.execute(
            "insert into mcp_usage (user_id, day, calls) values (%s, current_date, 1)"
            " on conflict (user_id) do update set day = current_date, calls = case"
            " when mcp_usage.day = current_date then mcp_usage.calls + 1 else 1 end"
            " returning calls",
            (owner.user_id,),
        )
        row = await cur.fetchone()
    return row is not None and row[0] <= limit


def account_user(request: Request, user: Annotated[User, Depends(current_user)]) -> User:
    if getattr(request.state, "via_mcp", False):
        raise HTTPException(403, "tokens are managed in the Bloom app")
    return user


@router.post("", response_model=CreatedToken, status_code=201)
async def create_token(
    body: NewToken, request: Request, user: Annotated[User, Depends(account_user)]
) -> CreatedToken:
    token = PREFIX + secrets.token_urlsafe(32)
    async with request.app.state.pool.connection() as conn:
        # One at a time per person, so two requests cannot both pass the count.
        await conn.execute("select 1 from app_user where id = %s for update", (user.id,))
        cur = await conn.execute("select count(*) from mcp_token where user_id = %s", (user.id,))
        row = await cur.fetchone()
        if row is not None and row[0] >= MAX_TOKENS:
            raise HTTPException(409, f"at most {MAX_TOKENS} tokens; remove one first")
        cur = await conn.execute(
            "insert into mcp_token (user_id, name, token_hash) values (%s, %s, %s)"
            " returning id, name, created_at, last_used_at",
            (user.id, body.name, digest(token)),
        )
        saved = await cur.fetchone()
    if saved is None:
        raise RuntimeError("insert returned no row")
    return CreatedToken(
        id=saved[0], name=saved[1], created_at=saved[2], last_used_at=saved[3], token=token
    )


@router.get("", response_model=TokenList)
async def list_tokens(request: Request, user: Annotated[User, Depends(account_user)]) -> TokenList:
    async with request.app.state.pool.connection() as conn:
        cur = await conn.execute(
            "select id, name, created_at, last_used_at from mcp_token"
            " where user_id = %s order by created_at",
            (user.id,),
        )
        rows = await cur.fetchall()
    return TokenList(
        tokens=[
            TokenInfo(id=row[0], name=row[1], created_at=row[2], last_used_at=row[3])
            for row in rows
        ]
    )


@router.delete("/{token_id}", status_code=204)
async def delete_token(
    token_id: UUID, request: Request, user: Annotated[User, Depends(account_user)]
) -> Response:
    async with request.app.state.pool.connection() as conn:
        cur = await conn.execute(
            "delete from mcp_token where id = %s and user_id = %s returning id",
            (token_id, user.id),
        )
        if await cur.fetchone() is None:
            raise HTTPException(404, "unknown token")
    return Response(status_code=204)
