"""Pytest configuration for backend tests.

Uses in-memory SQLite for offline DB-backed unit tests. Production uses
Postgres (Supabase-compatible); run live tests with DATABASE_URL pointed there.
"""

import os
import uuid

os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("WISPR_API_KEY", "test-key")
os.environ.setdefault("BCRYPT_ROUNDS", "4")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # register all tables
from app.core.config import get_settings
from app.core.security import hash_pin
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.business import Business
from app.models.user import User


@pytest.fixture
def settings():
    return get_settings()


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)
    session = Session()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture
def business_id():
    return uuid.UUID("11111111-1111-1111-1111-111111111111")


@pytest.fixture
def api():
    """API test client backed by one shared in-memory SQLite session.

    Yields (client, session, access_headers). The seeded owner's PIN is 1234.
    """
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    session = Session()
    bid = uuid.UUID("11111111-1111-1111-1111-111111111111")
    session.add_all([
        Business(id=bid, business_id=bid, name="Test Kirana", settings={}),
        User(
            id=uuid.UUID("22222222-2222-2222-2222-222222222222"),
            business_id=bid,
            name="Owner",
            phone="9999999999",
            pin_hash=hash_pin("1234"),
            role="owner",
            active=True,
        ),
    ])
    session.commit()

    def override_get_db():
        yield session

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    login = client.post("/v1/auth/login", json={"phone": "9999999999", "pin": "1234"})
    assert login.status_code == 200, login.text
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    try:
        yield client, session, headers
    finally:
        app.dependency_overrides.clear()
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
