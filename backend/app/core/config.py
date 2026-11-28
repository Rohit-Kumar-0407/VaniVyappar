"""Application configuration loaded from environment variables."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Application
    app_name: str = "vanivyappar"
    app_env: str = "development"
    log_level: str = "debug"

    # Database
    database_url: str

    # Security
    secret_key: str
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    bcrypt_rounds: int = 12
    login_max_attempts: int = 5
    login_window_seconds: int = 60

    # Business
    default_timezone: str = "Asia/Kolkata"
    business_hours_start: str = "09:00"
    business_hours_end: str = "21:00"

    # Thresholds (tuned on dev set)
    tau_high: float = 0.90
    tau_low: float = 0.60
    margin: float = 0.15

    # Short order limits
    short_max_duration_seconds: int = 30
    short_max_mutating_intents: int = 2
    short_max_line_items: int = 3
    short_auto_confirm_countdown_seconds: int = 3
    short_draft_expire_minutes: int = 10
    large_max_duration_seconds: int = 300
    large_draft_expire_hours: int = 24

    # STT (Wispr Flow only)
    wispr_api_key: str
    wispr_api_base: str = "https://api.wisprflow.ai"
    wispr_timeout_seconds: int = 60
    wispr_max_retries: int = 3
    wispr_language_hints: str = "hi,en"

    # Intent model
    intent_model_dir: str = "ml/artifacts/v1"
    intent_model_file: str = "model.onnx"

    # Limits
    max_audio_size_mb: int = 10
    max_audio_duration_seconds: int = 300
    request_timeout_seconds: int = 120

    # CORS
    cors_origins: str = "http://localhost:8081,exp://*"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
