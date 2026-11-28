"""Auth endpoints: phone + PIN login, refresh, and current user."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import AuthContext, get_current_user, login_limiter
from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    verify_pin,
)
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import LoginRequest, RefreshRequest, TokenResponse, UserOut

router = APIRouter()

_UNAUTHORIZED = status.HTTP_401_UNAUTHORIZED


def _tokens(user: User) -> TokenResponse:
    settings = get_settings()
    return TokenResponse(
        access_token=create_access_token(user.id, user.business_id, user.role),
        refresh_token=create_refresh_token(user.id, user.business_id, user.role),
        expires_in=settings.access_token_expire_minutes * 60,
    )


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    """Exchange phone + PIN for scoped access/refresh tokens (rate limited)."""
    login_limiter.check_and_record(body.phone)
    user = db.execute(
        select(User).where(User.phone == body.phone)
    ).scalars().first()
    if user is None or not user.active or not verify_pin(body.pin, user.pin_hash):
        raise HTTPException(status_code=_UNAUTHORIZED, detail="invalid phone or PIN")
    login_limiter.clear(body.phone)
    return _tokens(user)


@router.post("/refresh", response_model=TokenResponse)
def refresh(body: RefreshRequest, db: Session = Depends(get_db)) -> TokenResponse:
    """Rotate a refresh token into a fresh access/refresh pair."""
    try:
        claims = decode_token(body.refresh_token, expected_type="refresh")
    except ValueError as exc:
        raise HTTPException(status_code=_UNAUTHORIZED, detail=str(exc)) from exc
    user = db.execute(
        select(User).where(
            User.id == claims.user_id, User.business_id == claims.business_id
        )
    ).scalars().first()
    if user is None or not user.active:
        raise HTTPException(status_code=_UNAUTHORIZED, detail="user inactive or not found")
    return _tokens(user)


@router.get("/me", response_model=UserOut)
def me(
    auth: AuthContext = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    user = db.execute(
        select(User).where(User.id == auth.user_id, User.business_id == auth.business_id)
    ).scalars().first()
    if user is None:
        raise HTTPException(status_code=_UNAUTHORIZED, detail="user not found")
    return UserOut.model_validate(user)
