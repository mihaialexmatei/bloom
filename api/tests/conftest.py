import asyncio
import json
import sys
import threading
import time
from collections.abc import Iterator
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from uuid import uuid4

import jwt
import psycopg
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from jwt.algorithms import RSAAlgorithm
from psycopg.conninfo import make_conninfo

from bloom.migrate import migrate
from bloom.settings import Settings

TEST_DB = "bloom_test"
ISSUER = "https://issuer.test"
AUDIENCE = "bloom-api"
KID = "test-key"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


def claims(**changes: Any) -> dict[str, Any]:
    now = int(time.time())
    default = {"iss": ISSUER, "aud": AUDIENCE, "sub": str(uuid4()), "exp": now + 300}
    return {k: v for k, v in (default | changes).items() if v is not None}


def sign(payload: dict[str, Any], key: Any = KEY, algorithm: str = "RS256", kid: str = KID) -> str:
    return jwt.encode(payload, key, algorithm=algorithm, headers={"kid": kid})


if sys.platform == "win32":
    # psycopg's async connections can't run on Windows' default event loop.
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())


@pytest.fixture(scope="session")
def database_url() -> str:
    admin_url = Settings().database_url
    with psycopg.connect(admin_url, autocommit=True, connect_timeout=5) as conn:
        conn.execute(f"drop database if exists {TEST_DB} with (force)")
        conn.execute(f"create database {TEST_DB}")
    url = make_conninfo(admin_url, dbname=TEST_DB)
    migrate(url)
    return url


@pytest.fixture
def db(database_url: str) -> Iterator[psycopg.Connection]:
    with psycopg.connect(database_url) as conn:
        yield conn
        conn.rollback()


@pytest.fixture(scope="session")
def jwks_url(tmp_path_factory: pytest.TempPathFactory) -> Iterator[str]:
    folder: Path = tmp_path_factory.mktemp("jwks")
    jwk = RSAAlgorithm.to_jwk(KEY.public_key(), as_dict=True)
    (folder / "jwks.json").write_text(json.dumps({"keys": [jwk | {"kid": KID, "use": "sig"}]}))
    handler = partial(SimpleHTTPRequestHandler, directory=folder)
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/jwks.json"
    server.shutdown()
