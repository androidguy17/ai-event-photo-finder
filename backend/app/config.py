"""Application configuration loaded from environment variables."""

from __future__ import annotations

import logging
import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

logger = logging.getLogger(__name__)


def _load_dotenv_files() -> None:
    """Load key=value pairs from local .env files without overriding real env vars."""
    here = Path(__file__).resolve()
    candidates = [
        here.parents[2] / ".env",  # repo root: ai-event-photo-finder/.env
        here.parents[1] / ".env",  # backend/.env
    ]
    for env_path in candidates:
        if not env_path.is_file():
            continue
        try:
            for raw_line in env_path.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                if line.startswith("export "):
                    line = line[len("export ") :].strip()
                key, value = line.split("=", 1)
                key = key.strip()
                value = value.strip()
                if not key:
                    continue
                if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
                    value = value[1:-1]
                os.environ.setdefault(key, value)
        except OSError as exc:
            logger.debug("Could not read %s: %s", env_path, exc)


_load_dotenv_files()

MAX_SELFIES_PER_SEARCH = 3

MATCH_THRESHOLD_PRESETS: tuple[dict[str, object], ...] = (
    {
        "id": "strict",
        "label": "Strict",
        "threshold": 0.50,
        "description": "Only very close matches",
    },
    {
        "id": "balanced",
        "label": "Balanced",
        "threshold": 0.40,
        "description": "Best mix — recommended",
    },
    {
        "id": "broad",
        "label": "Broad",
        "threshold": 0.32,
        "description": "More angles & candid shots",
    },
)


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass
class Settings:
    app_name: str = "youFinder"
    data_dir: Path = field(default_factory=lambda: Path(os.getenv("DATA_DIR", "/app/data")))
    db_path: Path = field(init=False)
    frontend_dist: Path = field(
        default_factory=lambda: Path(os.getenv("FRONTEND_DIST", "/app/frontend_dist"))
    )

    # Admin & security
    admin_password: str = field(default_factory=lambda: os.getenv("ADMIN_PASSWORD", ""))
    admin_token: str = field(default_factory=lambda: os.getenv("ADMIN_TOKEN", ""))
    session_secret: str = field(default_factory=lambda: os.getenv("SESSION_SECRET", ""))
    session_ttl_seconds: int = field(
        default_factory=lambda: int(os.getenv("SESSION_TTL_SECONDS", "86400"))
    )
    cookie_secure: bool = field(
        default_factory=lambda: _parse_bool(os.getenv("COOKIE_SECURE"), default=False)
    )
    cors_origins: list[str] = field(
        default_factory=lambda: [
            o.strip()
            for o in os.getenv("CORS_ORIGINS", "*").split(",")
            if o.strip()
        ]
    )

    # Face engine
    insightface_model: str = field(
        default_factory=lambda: os.getenv("INSIGHTFACE_MODEL", "buffalo_l")
    )
    insightface_home: str = field(
        default_factory=lambda: os.getenv("INSIGHTFACE_HOME", "")
    )
    det_size: int = field(default_factory=lambda: int(os.getenv("FACE_DET_SIZE", "960")))
    default_min_confidence: float = field(
        default_factory=lambda: float(os.getenv("DEFAULT_MIN_CONFIDENCE", "0.5"))
    )
    default_match_threshold: float = field(
        default_factory=lambda: float(os.getenv("DEFAULT_MATCH_THRESHOLD", "0.40"))
    )
    face_engine_preload: bool = field(
        default_factory=lambda: _parse_bool(os.getenv("FACE_ENGINE_PRELOAD"), default=False)
    )
    thumbnail_max_width: int = field(
        default_factory=lambda: int(os.getenv("THUMBNAIL_MAX_WIDTH", "320"))
    )
    thumbnail_quality: int = field(
        default_factory=lambda: int(os.getenv("THUMBNAIL_QUALITY", "75"))
    )

    # Indexing & streaming limits
    index_concurrency: int = field(
        default_factory=lambda: max(1, int(os.getenv("INDEX_CONCURRENCY", "6")))
    )
    index_use_preview: bool = field(
        default_factory=lambda: _parse_bool(os.getenv("INDEX_USE_PREVIEW"), default=True)
    )
    max_zip_upload_mb: int = field(
        default_factory=lambda: int(os.getenv("MAX_ZIP_UPLOAD_MB", "1024"))
    )
    max_bundle_upload_mb: int = field(
        default_factory=lambda: int(os.getenv("MAX_BUNDLE_UPLOAD_MB", "1024"))
    )
    max_selfie_upload_mb: int = field(
        default_factory=lambda: int(os.getenv("MAX_SELFIE_UPLOAD_MB", "15"))
    )
    search_only_mode: bool = field(
        default_factory=lambda: _parse_bool(os.getenv("SEARCH_ONLY_MODE"), default=False)
    )
    gcs_db_uri: str = field(default_factory=lambda: os.getenv("GCS_DB_URI", "").strip())
    http_timeout_seconds: float = field(
        default_factory=lambda: float(os.getenv("HTTP_TIMEOUT_SECONDS", "60"))
    )

    # Optional Microsoft Graph / MSAL OAuth settings
    msal_client_id: str = field(default_factory=lambda: os.getenv("MSAL_CLIENT_ID", ""))
    msal_tenant_id: str = field(
        default_factory=lambda: os.getenv("MSAL_TENANT_ID", "common")
    )
    msal_client_secret: str = field(
        default_factory=lambda: os.getenv("MSAL_CLIENT_SECRET", "")
    )
    msal_redirect_uri: str = field(
        default_factory=lambda: os.getenv("MSAL_REDIRECT_URI", "")
    )

    # Playwright interactive browser & optional automated M365 renewal settings
    playwright_headless: bool = field(
        default_factory=lambda: _parse_bool(os.getenv("PLAYWRIGHT_HEADLESS"), default=True)
    )
    playwright_timeout_ms: int = field(
        default_factory=lambda: int(os.getenv("PLAYWRIGHT_TIMEOUT_MS", "30000"))
    )
    m365_auto_email: str = field(
        default_factory=lambda: os.getenv("M365_AUTO_EMAIL", "").strip()
    )
    m365_auto_password: str = field(
        default_factory=lambda: os.getenv("M365_AUTO_PASSWORD", "").strip(),
        repr=False,
    )

    def __post_init__(self) -> None:
        self.data_dir = Path(self.data_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.db_path = Path(os.getenv("DB_PATH", str(self.data_dir / "app.db")))
        self.db_path.parent.mkdir(parents=True, exist_ok=True)

        if not self.session_secret:
            # Persist generated secret inside data_dir if possible so restarts keep sessions valid.
            secret_file = self.data_dir / ".session_secret"
            if secret_file.exists():
                self.session_secret = secret_file.read_text(encoding="utf-8").strip()
            else:
                self.session_secret = secrets.token_urlsafe(32)
                try:
                    secret_file.write_text(self.session_secret, encoding="utf-8")
                    os.chmod(secret_file, 0o600)
                except OSError:
                    pass

        if not self.admin_password and not self.admin_token:
            generated = secrets.token_urlsafe(12)
            self.admin_password = generated
            logger.warning(
                "ADMIN_PASSWORD is not set; generated temporary admin password: %s",
                generated,
            )


settings = Settings()
