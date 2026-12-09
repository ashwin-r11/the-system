"""SQLite engine (WAL), sessions and migrations."""
from __future__ import annotations

from pathlib import Path
from typing import Iterator

from alembic import command
from alembic.config import Config as AlembicConfig
from sqlalchemy import event
from sqlalchemy.engine import Engine
from sqlmodel import Session, create_engine

from .settings import Settings

BACKEND = Path(__file__).resolve().parents[1]
_engine: Engine | None = None


def _pragmas(dbapi_conn, _record) -> None:
    cur = dbapi_conn.cursor()
    cur.execute("PRAGMA journal_mode=WAL")
    cur.execute("PRAGMA foreign_keys=ON")
    cur.execute("PRAGMA busy_timeout=5000")
    cur.execute("PRAGMA synchronous=NORMAL")
    cur.close()


def make_engine(db_path: Path) -> Engine:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    eng = create_engine(f"sqlite:///{db_path.as_posix()}", connect_args={"check_same_thread": False})
    event.listen(eng, "connect", _pragmas)
    return eng


def init_engine(settings: Settings) -> Engine:
    global _engine
    if _engine is not None:
        _engine.dispose()
    _engine = make_engine(settings.db_path)
    return _engine


def engine() -> Engine:
    assert _engine is not None, "init_engine() first"
    return _engine


def get_session() -> Iterator[Session]:
    with Session(engine()) as s:
        yield s


def migrate(db_path: Path) -> None:
    cfg = AlembicConfig(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "migrations"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_path.as_posix()}")
    command.upgrade(cfg, "head")
