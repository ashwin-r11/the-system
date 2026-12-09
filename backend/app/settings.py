"""Runtime settings from environment variables. Paths default to the repo layout on the laptop;
on the server, set them in the environment file (see README)."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
DEFAULT_TZ = "UTC"  # override with SYSTEM_TZ; the intro saves the player's own zone


def _path(name: str, default: Path) -> Path:
    v = os.environ.get(name)
    return Path(v).expanduser().resolve() if v else default


@dataclass(frozen=True)
class Settings:
    data_dir: Path
    vault_export_dir: Path
    lore_path: Path
    static_dir: Path
    host: str
    port: int
    debug: bool
    timezone: str = DEFAULT_TZ

    @property
    def db_path(self) -> Path:
        return self.data_dir / "system.db"

    @property
    def backups_dir(self) -> Path:
        return self.data_dir / "backups"

    @property
    def exports_dir(self) -> Path:
        return self.data_dir / "exports"

    @property
    def archive_dir(self) -> Path:
        return self.data_dir / "archive"


def load_settings() -> Settings:
    return Settings(
        data_dir=_path("SYSTEM_DATA_DIR", REPO / "data"),
        vault_export_dir=_path("VAULT_EXPORT_DIR", REPO / "vault" / "The System"),
        lore_path=_path("SYSTEM_LORE_PATH", REPO / "HERO_LORE.md"),
        static_dir=_path("SYSTEM_STATIC_DIR", REPO / "frontend" / "dist"),
        host=os.environ.get("SYSTEM_HOST", "0.0.0.0"),
        port=int(os.environ.get("SYSTEM_PORT", "8420")),
        debug=os.environ.get("SYSTEM_DEBUG", "0") == "1",
        timezone=os.environ.get("SYSTEM_TZ", DEFAULT_TZ),
    )
