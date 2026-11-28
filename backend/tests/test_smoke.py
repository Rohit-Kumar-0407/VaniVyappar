"""Smoke test: app imports and settings load (Phase 1 scaffold validation)."""

from app.core.config import get_settings


def test_settings_load(settings):
    s = settings
    assert s.app_name == "vanivyappar"
    assert s.default_timezone == "Asia/Kolkata"
    assert s.tau_high == 0.90
    assert s.tau_low == 0.60
    assert s.margin == 0.15


def test_app_routes():
    from app.main import app
    assert app is not None
