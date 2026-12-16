from typing import Literal

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables with defaults."""

    model_config = SettingsConfigDict(
        env_ignore_empty=True,
        extra="ignore",
    )

    PYTHON_ENV: Literal["development", "production"] = "development"

    NAME: str = "cloud-run-python"
    VERSION: str | None = None
    GOOGLE_CLOUD_PROJECT: str | None = Field(
        default=None,
        validation_alias=AliasChoices("GOOGLE_CLOUD_PROJECT", "PROJECT"),
    )

    HOST: str = "0.0.0.0"  # noqa: S104
    PORT: int = 3000

    WORKERS: int = 1

    @property
    def RELOAD(self) -> bool:
        """Return whether Uvicorn reload is enabled in development."""
        return self.PYTHON_ENV == "development"

    API_V1_PREFIX: str = "/v1"
    CORS_ORIGINS: list[str] = ["*"]

    @property
    def all_cors_origins(self) -> list[str]:
        """Return configured CORS origins without trailing slashes."""
        return [origin.rstrip("/") for origin in self.CORS_ORIGINS]


settings = Settings()
