from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env",
        env_ignore_empty=True,
        extra="ignore",
    )

    database_url: str = f"sqlite:///{REPO_ROOT / 'data' / 'proofmesh.db'}"
    # Every /v1 call needs this. Unset means the API refuses them all.
    proofmesh_api_token: SecretStr | None = None
    produck_bin: str = str(Path.home() / ".produck" / "bin" / "produck")
    # Comma-separated, first choice first.
    proofmesh_search_providers: str = "tavily,parallel,firecrawl"
    proofmesh_fetch_providers: str = "firecrawl,direct,tavily"
    # For demonstrating failover: these are not called, and the trace says so.
    proofmesh_fail_providers: str = ""
    proofmesh_report_repo: str = ""  # owner/name of the repository findings are filed in
    proofmesh_agent_model: str = "sonnet"


def names(value: str) -> tuple[str, ...]:
    return tuple(part.strip() for part in value.split(",") if part.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
