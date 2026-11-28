"""Pytest configuration for backend tests.

Sets required env vars. DB-backed fixtures (Postgres) are added in later
phases once a real database is available; pure-function unit tests do not
need a database.
"""

import os

os.environ.setdefault("DATABASE_URL", "postgresql+psycopg2://postgres:postgres@localhost:5432/vanivyappar")
os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("WISPR_API_KEY", "test-key")

import pytest  # noqa: E402

from app.core.config import get_settings  # noqa: E402


@pytest.fixture
def settings():
    return get_settings()
