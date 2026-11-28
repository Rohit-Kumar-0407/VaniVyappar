"""Pytest configuration for backend tests.

Uses in-memory SQLite for offline DB-backed unit tests. Production uses
Postgres (Supabase-compatible); run live tests with DATABASE_URL pointed there.
"""

import os
import uuid

os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("WISPR_API_KEY", "test-key")

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import app.models  # noqa: F401  # register all tables
from app.core.config import get_settings
from app.db.base import Base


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
