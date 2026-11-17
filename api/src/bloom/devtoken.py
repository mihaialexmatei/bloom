import json
import sys
import time
from pathlib import Path

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from jwt.algorithms import RSAAlgorithm

DEV_AUTH = Path(__file__).resolve().parents[2] / ".dev-auth"
KEY = DEV_AUTH / "key.pem"
# Only this folder is served over HTTP, so the private key never is.
JWKS = DEV_AUTH / "public" / "jwks.json"
KID = "bloom-dev-1"


def ensure_key() -> rsa.RSAPrivateKey:
    if KEY.exists():
        key = serialization.load_pem_private_key(KEY.read_bytes(), password=None)
        assert isinstance(key, rsa.RSAPrivateKey)
        return key
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    JWKS.parent.mkdir(parents=True, exist_ok=True)
    KEY.touch(mode=0o600)
    KEY.write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    jwk = RSAAlgorithm.to_jwk(key.public_key(), as_dict=True)
    JWKS.write_text(json.dumps({"keys": [jwk | {"kid": KID, "use": "sig", "alg": "RS256"}]}))
    return key


def dev_token(subject: str) -> str:
    now = int(time.time())
    claims = {
        "iss": "bloom-dev",
        "aud": "bloom-api",
        "sub": subject,
        "iat": now,
        "exp": now + 12 * 3600,
    }
    return jwt.encode(claims, ensure_key(), algorithm="RS256", headers={"kid": KID})


if __name__ == "__main__":
    print(dev_token(sys.argv[1] if len(sys.argv) > 1 else "dev-user"))
