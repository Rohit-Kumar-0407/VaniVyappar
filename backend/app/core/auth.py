"""Authentication dependencies for all business-scoped API endpoints.

Access tokens are verified on every request; the user row is re-read so a
deactivated user loses access immediately. Refresh tokens are only accepted
by /v1/auth/refresh and never by data endpoints.

The in-memory login rate limiter is per-process. For multi-worker production
deployments, replace it with a shared store (documented in ASSUMPTIONS.md);
the interface stays the same.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import decode_token
from app.db.session import get_db
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthContext:
    """Authenticated caller with a fixed business scope."""

    user_id: UUID
    business_id: UUID
    role: str
    token: str


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthContext:
    """Validate the bearer access token and return the scoped caller."""
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="missing bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        claims = decode_token(credentials.credentials, expected_type="access")
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user = db.execute(
        select(User).where(
            User.id == claims.user_id,
            User.business_id == claims.business_id,
        )
    ).scalars().first()
    if user is None or not user.active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="user inactive or not found",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return AuthContext(
        user_id=user.id,
        business_id=user.business_id,
        role=user.role,
        token=credentials.credentials,
    )


def require_owner(auth: AuthContext = Depends(get_current_user)) -> AuthContext:
    """Restrict mutating administrative endpoints to the business owner."""
    if auth.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="owner role required"
        )
    return auth


class LoginRateLimiter:
    """Simple thread-safe sliding-window limiter keyed by phone number."""

    def __init__(self) -> None:
        self._attempts: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check_and_record(self, key: str) -> None:
        settings = get_settings()
        now = time.monotonic()
        with self._lock:
            attempts = self._attempts[key]
            cutoff = now - settings.login_window_seconds
            while attempts and attempts[0] < cutoff:
                attempts.popleft()
            if len(attempts) >= settings.login_max_attempts:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="too many login attempts; try again later",
                )
            attempts.append(now)

    def clear(self, key: str) -> None:
        """Clear attempts after a successful login."""
        with self._lock:
            self._attempts.pop(key, None)


login_limiter = LoginRateLimiter()
