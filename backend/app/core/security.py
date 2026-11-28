"""Password (PIN) hashing and JWT token helpers.

PINs are hashed with bcrypt (passlib). Tokens are HS256 JWTs carrying the
business scope; the model never sees credentials. No external auth provider.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import get_settings

# passlib needs a module-level context; cost is fixed at startup.
_pwd_context = CryptContext(
    schemes=["bcrypt"], deprecated="auto", bcrypt__rounds=get_settings().bcrypt_rounds
)


def hash_pin(pin: str) -> str:
    """Hash a 4-6 digit PIN with bcrypt using configured cost."""
    return str(_pwd_context.hash(pin))


def verify_pin(pin: str, pin_hash: str) -> bool:
    """Constant-time PIN verification. Returns False for malformed hashes."""
    try:
        return bool(_pwd_context.verify(pin, pin_hash))
    except (ValueError, TypeError):
        return False


@dataclass(frozen=True)
class TokenPayload:
    """Validated JWT claims."""

    user_id: UUID
    business_id: UUID
    role: str
    token_type: str
    expires_at: int


def _create_token(
    user_id: UUID,
    business_id: UUID,
    role: str,
    token_type: str,
    lifetime: timedelta,
) -> str:
    settings = get_settings()
    now = datetime.now(UTC)
    claims: dict[str, Any] = {
        "sub": str(user_id),
        "bid": str(business_id),
        "role": role,
        "type": token_type,
        "iat": now,
        "nbf": now,
        "exp": now + lifetime,
        "jti": str(uuid4()),
    }
    return str(jwt.encode(claims, settings.secret_key, algorithm="HS256"))


def create_access_token(user_id: UUID, business_id: UUID, role: str) -> str:
    """Short-lived access token (default 30 minutes)."""
    settings = get_settings()
    return _create_token(
        user_id, business_id, role, "access",
        timedelta(minutes=settings.access_token_expire_minutes),
    )


def create_refresh_token(user_id: UUID, business_id: UUID, role: str) -> str:
    """Long-lived refresh token (default 7 days), never accepted by APIs."""
    settings = get_settings()
    return _create_token(
        user_id, business_id, role, "refresh",
        timedelta(days=settings.refresh_token_expire_days),
    )


def decode_token(token: str, expected_type: str = "access") -> TokenPayload:
    """Decode and validate a token. Raises ValueError on any invalid claim."""
    settings = get_settings()
    try:
        claims = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    except (JWTError, ValueError) as exc:
        raise ValueError("invalid token") from exc

    if claims.get("type") != expected_type:
        raise ValueError(f"expected {expected_type} token")
    try:
        return TokenPayload(
            user_id=UUID(str(claims["sub"])),
            business_id=UUID(str(claims["bid"])),
            role=str(claims["role"]),
            token_type=str(claims["type"]),
            expires_at=int(claims["exp"]),
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError("invalid token claims") from exc

