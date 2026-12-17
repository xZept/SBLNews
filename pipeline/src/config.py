import os
from pydantic import BaseModel, Field, field_validator


class PipelineSettings(BaseModel):
    supabase_url: str | None = Field(default=None)
    supabase_service_role_key: str | None = Field(default=None)
    gemini_api_key: str | None = Field(default=None)
    supadata_api_key: str | None = Field(default=None)
    supadata_monthly_credit_cap: int = Field(default=95, ge=1, le=99)
    discord_webhook_url: str | None = Field(default=None)

    @field_validator(
        "supabase_url",
        "supabase_service_role_key",
        "gemini_api_key",
        "supadata_api_key",
        "discord_webhook_url",
        mode="before",
    )
    @classmethod
    def _empty_str_to_none(cls, value: str | None) -> str | None:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return value


def load_settings(require_secrets: bool = True) -> PipelineSettings:
    raw_cap = os.environ.get("SUPADATA_MONTHLY_CREDIT_CAP", "95").strip()
    cap_val = int(raw_cap) if raw_cap else 95
    if cap_val > 99:
        cap_val = 99

    settings = PipelineSettings(
        supabase_url=os.environ.get("SUPABASE_URL") or None,
        supabase_service_role_key=os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or None,
        gemini_api_key=os.environ.get("GEMINI_API_KEY") or None,
        supadata_api_key=os.environ.get("SUPADATA_API_KEY") or None,
        supadata_monthly_credit_cap=cap_val,
        discord_webhook_url=os.environ.get("DISCORD_WEBHOOK_URL") or None,
    )

    if require_secrets:
        missing = [
            name
            for name, val in (
                ("SUPABASE_URL", settings.supabase_url),
                ("SUPABASE_SERVICE_ROLE_KEY", settings.supabase_service_role_key),
                ("GEMINI_API_KEY", settings.gemini_api_key),
                ("SUPADATA_API_KEY", settings.supadata_api_key),
            )
            if not val
        ]
        if missing:
            raise RuntimeError(
                f"Missing required environment variables: {', '.join(missing)}"
            )

    return settings
