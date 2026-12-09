"""Chronicle → Obsidian: one Day note per journal entry, in the obsidian-vault-sync Day-note format.

Only the part above `%% the-system:end %%` is (re)written; the player's notes below it survive byte for byte.
Writes are atomic and skipped when nothing changed.
"""
from __future__ import annotations

import hashlib
import io
import os
import zipfile
from datetime import date
from pathlib import Path

from sqlmodel import Session, select

from .. import models as m
from ..game.ledger import snapshot
from ..settings import Settings
from .core import get_config, get_setting

MARKER = "%% the-system:end %%"
TAIL = f"{MARKER}\n## My notes\n"
STAT_KEYS = ["STR", "AGI", "VIT", "INT", "FOC", "CHA"]


def vault_dir(s: Session, settings: Settings) -> Path:
    custom = get_setting(s, "vault_export_dir")
    return Path(custom).expanduser() if custom else settings.vault_export_dir


def _yaml_scalar(v) -> str:
    if v is None:
        return ""
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, (int, float)):
        return f"{v:g}" if isinstance(v, float) else str(v)
    if isinstance(v, list):
        return "[" + ", ".join(str(x) for x in v) + "]"
    s = str(v)
    if s == "" or any(ch in s for ch in ':#[]{},&*!|>\'"%@`') or s.strip() != s:
        return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'
    return s


def _md_text(v: str) -> str:
    return " ".join((v or "").split()) or "—"


def render_day(s: Session, day: str) -> str:
    """The generated (above-marker) part of a Day note."""
    cfg = get_config(s)
    hero = s.get(m.Hero, 1)
    entry = s.get(m.JournalEntry, day)
    d = date.fromisoformat(day)
    day_number = (d - date.fromisoformat(hero.journey_start)).days + 1
    events_all = s.exec(select(m.LedgerEvent)).all()
    upto = [e for e in events_all if e.day_ist <= day]
    today_ev = [e for e in events_all if e.day_ist == day]
    snap = snapshot(upto, cfg)
    xp_stat = {k: sum(e.stat_xp for e in today_ev if e.stat == k) for k in STAT_KEYS}
    logs = s.exec(select(m.ActivityLog).where(m.ActivityLog.day_ist == day, m.ActivityLog.deleted_at.is_(None))).all()  # type: ignore[union-attr]
    sleep = next((lg.value for lg in reversed(logs) if lg.kind == "sleep"), None)
    deep = sum(lg.value for lg in logs if lg.kind == "deep_work")
    training = next((lg.tag or "session" for lg in logs if lg.kind == "training"), None)
    quests = s.exec(select(m.Quest).where(m.Quest.type == "daily", m.Quest.day_ist == day)).all()
    awarded_ids = {e.source_id for e in today_ev if e.source == "quest" and e.hero_xp > 0 and not e.reversed_by}
    cleared_today = [q for q in s.exec(select(m.Quest).where(m.Quest.status == "done")).all() if q.id in awarded_ids]
    iso = d.isocalendar()
    tags = ["system/day"] + [f"system/stat/{k.lower()}" for k in STAT_KEYS if xp_stat[k] > 0] + (["chronicle"] if entry else [])
    fm = {
        "type": "system-day", "date": day, "day_number": day_number, "week": f"{iso[0]}-W{iso[1]:02d}",
        "region": hero.region_id, "hero_level": snap.level, "rank": snap.rank or "unranked",
        "xp_today": sum(e.hero_xp for e in today_ev), "xp_total": snap.hero.total_xp,
        "hp": None, "mp": None, "sleep_h": sleep, "deep_work_min": int(deep), "training": training,
        "dailies_done": sum(q.status == "done" for q in quests), "dailies_total": len(quests),
        "crystals_today": sum(e.crystals for e in today_ev),
        **{f"xp_{k.lower()}": xp_stat[k] for k in STAT_KEYS},
        "energy": entry.energy if entry else None, "mood": entry.mood if entry else None,
        "buffs": [], "debuffs": [], "tags": tags, "generated_by": "the-system",
    }
    lines = ["---"] + [f"{k}: {_yaml_scalar(v)}".rstrip() for k, v in fm.items()] + ["---"]
    pretty = d.strftime("%a ") + str(d.day) + d.strftime(" %b %Y")
    lines += [f"# Day {day_number} · {pretty}", "",
              f"> [!summary] Lv {snap.level} · {('Rank ' + snap.rank) if snap.rank else 'Unranked'} · "
              f"+{fm['xp_today']} XP · {fm['dailies_done']}/{fm['dailies_total']} dailies", ""]
    if cleared_today:
        lines += ["## Quests cleared"]
        lines += [f"- {q.title} · +{q.xp} XP · {q.primary_stat or ''}".rstrip(" ·") for q in cleared_today]
        lines += [""]
    if entry:
        lines += ["## Journal",
                  f"- **Energy:** {entry.energy if entry.energy is not None else '—'} · **Mood:** {_md_text(entry.mood)}",
                  f"- **What happened:** {_md_text(entry.happened)}",
                  f"- **What I felt:** {_md_text(entry.felt)}",
                  f"- **What I'll do differently:** {_md_text(entry.differently)}",
                  f"- **Wins:** {_md_text(entry.wins)}",
                  f"- **Tomorrow's one thing:** {_md_text(entry.tomorrow_one)}"]
        if entry.free_text.strip():
            lines += ["", entry.free_text.strip()]
        lines += [""]
    return "\n".join(lines) + "\n"


def merge_with_existing(generated: str, existing: str | None) -> str:
    if existing and MARKER in existing:
        return generated + existing[existing.index(MARKER):]
    return generated + TAIL


def write_atomic(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        f.write(content)
    os.replace(tmp, path)


def export_day(s: Session, settings: Settings, day: str) -> str:
    """Returns 'written' | 'unchanged' | 'unavailable'."""
    root = vault_dir(s, settings)
    path = root / "Days" / day[:4] / f"{day}.md"
    generated = render_day(s, day)
    digest = hashlib.sha256(generated.encode()).hexdigest()
    entry = s.get(m.JournalEntry, day)
    try:
        existing = path.read_text(encoding="utf-8") if path.exists() else None
        if existing is not None and entry and entry.exported_hash == digest and existing.startswith(generated):
            return "unchanged"
        content = merge_with_existing(generated, existing)
        if existing == content:
            status = "unchanged"
        else:
            write_atomic(path, content)
            status = "written"
    except OSError:
        return "unavailable"
    if entry:
        entry.exported_hash = digest
        s.add(entry)
        s.commit()
    return status


def export_all(s: Session, settings: Settings) -> dict[str, int]:
    counts = {"written": 0, "unchanged": 0, "unavailable": 0}
    for e in s.exec(select(m.JournalEntry)).all():
        counts[export_day(s, settings, e.day_ist)] += 1
    return counts


def zip_all(s: Session) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for e in s.exec(select(m.JournalEntry).order_by(m.JournalEntry.day_ist)).all():
            z.writestr(f"The System/Days/{e.day_ist[:4]}/{e.day_ist}.md", render_day(s, e.day_ist) + TAIL)
    return buf.getvalue()
