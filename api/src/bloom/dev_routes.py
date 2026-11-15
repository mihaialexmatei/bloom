"""Local sign-in for the web app: only included with BLOOM_DEV_ROUTES.

The app has no real sign-in yet (Entra comes later), so for local work the API itself hands out
dev tokens and serves the matching public key. Both routes refuse to work unless the API trusts
the dev issuer, so switching to a real issuer turns them off.
"""

import json

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from bloom import devtoken

router = APIRouter(prefix="/dev")
DEV_ISSUER = "bloom-dev"
DEMO_USER = "room-demo"


class Token(BaseModel):
    token: str


def require_dev_issuer(request: Request) -> None:
    if request.app.state.settings.auth_issuer != DEV_ISSUER:
        raise HTTPException(404, "Not found")


@router.get("/jwks.json")
async def jwks(request: Request) -> dict[str, object]:
    require_dev_issuer(request)
    devtoken.ensure_key()
    keys: dict[str, object] = json.loads(devtoken.JWKS.read_text())
    return keys


@router.get("/token", response_model=Token)
async def token(request: Request) -> Token:
    require_dev_issuer(request)
    return Token(token=devtoken.dev_token(DEMO_USER))
