"""Backups, JSON export/import and the New Game reset (data-and-seeding skill)."""
from __future__ import annotations

import json
import logging
import shutil
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import text
from sqlmodel import Session, SQLModel, select

from .. import clock
from .. import models as m
from ..seed.lore import seed
from ..settings import Settings
from .core import add_message, ensure_today

log = logging.getLogger(__name__)
KEEP_BACKUPS = 14
EXPORT_FORMAT = 1
# Auth and sessions never leave the machine in an export.
EXPORT_TABLES: list[type[SQLModel]] = m.CONTENT_TABLES + m.PROGRESS_TABLES + m.APP_TABLES


def _stamp() -> str:
    return clock.now_ist().strftime("%Y%m%d-%H%M%S")


# ───────────── backups (SQLite online backup API, never a raw copy of an open DB) ─────────────

def backup_now(settings: Settings, label: str = "auto") -> Path:
    settings.backups_dir.mkdir(parents=True, exist_ok=True)
    dest = settings.backups_dir / f"system-{_stamp()}-{label}.db"
    src = sqlite3.connect(settings.db_path)
    dst = sqlite3.connect(dest)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    prune_backups(settings)
    return dest


def list_backups(settings: Settings) -> list[Path]:
    if not settings.backups_dir.exists():
        return []
    return sorted(settings.backups_dir.glob("system-*.db"))


def prune_backups(settings: Settings) -> None:
    autos = [p for p in list_backups(settings) if p.stem.endswith("-auto")]
    for old in autos[:-KEEP_BACKUPS]:
        old.unlink(missing_ok=True)


def backup_due(settings: Settings, now: datetime | None = None) -> bool:
    """Due at 03:00 IST each day, or at startup when the newest backup is over 24 h old (laptop sleeps)."""
    now = now or clock.now_utc()
    autos = [p for p in list_backups(settings) if p.stem.endswith("-auto")]
    if not autos:
        return settings.db_path.exists()
    newest = datetime.fromtimestamp(autos[-1].stat().st_mtime, tz=timezone.utc)
    if now - newest > timedelta(hours=24):
        return True
    ist = now.astimezone(clock.IST)
    three = ist.replace(hour=3, minute=0, second=0, microsecond=0)
    return ist >= three and newest.astimezone(clock.IST) < three


def restore_backup(settings: Settings, path: Path) -> None:
    """Restore a backup file over the live DB (the server must be stopped)."""
    if not path.exists():
        raise FileNotFoundError(path)
    if settings.db_path.exists():
        backup_now(settings, "pre-restore")
    for suffix in ("-wal", "-shm"):
        Path(str(settings.db_path) + suffix).unlink(missing_ok=True)
    src = sqlite3.connect(path)
    dst = sqlite3.connect(settings.db_path)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()


# ───────────── JSON export / import ─────────────

def schema_version(s: Session) -> str | None:
    try:
        return s.exec(text("SELECT version_num FROM alembic_version")).first()[0]  # type: ignore[call-overload,index]
    except Exception:  # noqa: BLE001
        return None


def _row(obj: SQLModel) -> dict[str, Any]:
    out = {}
    for k, v in obj.model_dump().items():
        out[k] = v.isoformat() if isinstance(v, datetime) else v
    return out


def export_json(s: Session) -> dict[str, Any]:
    return {
        "app": "the-system", "format": EXPORT_FORMAT, "schema_version": schema_version(s),
        "exported_at_utc": clock.now_utc().isoformat(),
        "note": "Contains personal data (journal, logs). Keep it private.",
        "tables": {t.__tablename__: [_row(r) for r in s.exec(select(t)).all()] for t in EXPORT_TABLES},
    }


def write_export(s: Session, settings: Settings, label: str = "export") -> Path:
    settings.exports_dir.mkdir(parents=True, exist_ok=True)
    path = settings.exports_dir / f"system-{_stamp()}-{label}.json"
    path.write_text(json.dumps(export_json(s), ensure_ascii=False, indent=1), encoding="utf-8")
    return path


class ImportError_(ValueError):
    pass


def _coerce(model: type[SQLModel], row: dict[str, Any]) -> SQLModel:
    data = dict(row)
    for name, field in model.model_fields.items():
        v = data.get(name)
        if isinstance(v, str) and "datetime" in str(field.annotation):
            data[name] = datetime.fromisoformat(v)
    return model(**data)


def import_json(s: Session, settings: Settings, payload: dict[str, Any]) -> dict[str, int]:
    if payload.get("app") != "the-system" or payload.get("format") != EXPORT_FORMAT:
        raise ImportError_("This file is not a The System export.")
    current = schema_version(s)
    if payload.get("schema_version") != current:
        raise ImportError_(f"Schema version mismatch: file {payload.get('schema_version')}, app {current}.")
    tables = payload.get("tables") or {}
    by_name = {t.__tablename__: t for t in EXPORT_TABLES}
    unknown = set(tables) - set(by_name)
    if unknown:
        raise ImportError_(f"Unknown tables: {sorted(unknown)}")
    rows = {name: [_coerce(by_name[name], r) for r in tables.get(name, [])] for name in by_name}  # validate all first
    backup_now(settings, "pre-import")
    counts = {}
    try:
        for t in EXPORT_TABLES:
            s.exec(text(f'DELETE FROM "{t.__tablename__}"'))  # type: ignore[call-overload]
        for name, objs in rows.items():
            for o in objs:
                s.add(o)
            counts[name] = len(objs)
        s.commit()
    except Exception:
        s.rollback()
        raise
    return counts


# ───────────── New Game ─────────────

def new_game(s: Session, settings: Settings) -> dict[str, str]:
    """Backup + export, archive progress, clear it, re-seed, reset the hero with journey start = today."""
    backup = backup_now(settings, "pre-newgame")
    export = write_export(s, settings, "pre-newgame")
    settings.archive_dir.mkdir(parents=True, exist_ok=True)
    archive = settings.archive_dir / f"archive_{_stamp()}.db"
    shutil.copy2(backup, archive)

    for t in m.PROGRESS_TABLES:
        s.exec(text(f'DELETE FROM "{t.__tablename__}"'))  # type: ignore[call-overload]
    s.exec(text("DELETE FROM quest WHERE type = 'daily'"))  # type: ignore[call-overload]
    for q in s.exec(select(m.Quest)).all():
        q.status, q.completed_at = "open", None
        s.add(q)
    for g in s.exec(select(m.GateItem)).all():
        g.done_at, g.done_by = None, None
        s.add(g)
    for r in s.exec(select(m.Region)).all():
        r.state = "active" if r.order == 1 else "locked"
        s.add(r)
    for key in ("recovery_week_until",):
        row = s.get(m.Setting, key)
        if row:
            s.delete(row)
    hero = s.get(m.Hero, 1)
    today = clock.day_ist()
    if hero:
        hero.title_id, hero.region_id, hero.journey_start = "t_unawakened", "village", today
        s.add(hero)
    s.commit()
    seed(s, settings.lore_path)
    add_message(s, "new_game", f"[ SYSTEM ] New game. Day 1 begins {today}. Level 0. Unranked. The journey begins again.")
    s.commit()
    ensure_today(s)
    return {"backup": backup.name, "export": export.name, "archive": archive.name}
