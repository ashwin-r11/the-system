"""Seed content from the fenced ```yaml blocks in HERO_LORE.md.

Rules (data-and-seeding skill): upsert by id; never overwrite a field listed in `modified_fields`;
TODO/null values become nulls with `needs_input`; idempotent; content only, never progress.
"""
from __future__ import annotations

import logging
import re
from pathlib import Path
from typing import Any

import yaml
from sqlmodel import Session, SQLModel

from .. import clock
from .. import models as m

log = logging.getLogger(__name__)
_BLOCK = re.compile(r"```yaml\s*\n(.*?)```", re.S)

STATS = [
    ("STR", "Strength", "Strength training, bodyweight skills"),
    ("AGI", "Agility", "Cardio, sport, mobility"),
    ("VIT", "Vitality", "Sleep on time, fixed wake, good food, rest days, health care"),
    ("INT", "Intelligence", "Study, reading, courses, projects, notes"),
    ("FOC", "Focus", "Deep-work blocks, meditation, journaling, reviews, money discipline"),
    ("CHA", "Charisma", "Writing, talks, meeting people, calls home, helping others"),
]
MAIN_REGION = {"village": "village", "forest": "forest", "guild": "guild", "forge": "forge", "capital": "capital",
               "citadel": "citadel"}


def parse_lore(path: Path) -> dict[str, Any]:
    data: dict[str, Any] = {}
    for block in _BLOCK.findall(path.read_text(encoding="utf-8")):
        parsed = yaml.safe_load(block) or {}
        for k, v in parsed.items():
            if k in data:
                raise ValueError(f"Duplicate lore key: {k}")
            data[k] = v
    return data


def _is_todo(v: Any) -> bool:
    return isinstance(v, str) and "TODO" in v


def _clean(v: Any) -> Any:
    return None if (v == "TODO" or v is None) else v


def _needs(*values: Any) -> bool:
    return any(v is None or _is_todo(v) for v in values)


class Seeder:
    def __init__(self, session: Session):
        self.s = session
        self.created = 0
        self.updated = 0

    def upsert(self, model: type[SQLModel], pk: Any, data: dict[str, Any], *, needs_input: bool = False,
               create_only: dict[str, Any] | None = None) -> SQLModel:
        row = self.s.get(model, pk)
        if row is None:
            pk_name = list(model.__table__.primary_key.columns.keys())[0]  # type: ignore[attr-defined]
            row = model(**{pk_name: pk}, **data, **(create_only or {}), source="lore", needs_input=needs_input)
            self.s.add(row)
            self.created += 1
            return row
        modified = set(row.modified_fields or [])
        changed = False
        for k, v in data.items():
            if k in modified:
                continue
            if getattr(row, k) != v:
                setattr(row, k, v)
                changed = True
        if "needs_input" not in modified and row.needs_input != needs_input and not modified & set(data):
            row.needs_input = needs_input
            changed = True
        if changed:
            self.s.add(row)
            self.updated += 1
        return row


def _date(v: Any) -> str:
    """Lore dates: an ISO date, or "today" / TODO / empty for the day the app is first seeded."""
    if v is None or str(v).strip().lower() in ("today", "todo", ""):
        return clock.day_ist()
    return str(v)


def seed(session: Session, lore_path: Path, journey_start_default: str | None = None) -> dict[str, int]:
    lore = parse_lore(lore_path)
    sd = Seeder(session)

    h = lore["hero"]
    sd.upsert(m.Hero, 1, {
        "name": h["name"], "hero_class": h["class"], "home": h.get("home"), "born_year": h.get("born_year"),
        "height_cm": h.get("height_cm"),
        "extra": {k: h.get(k) for k in ("body_targets_12_months", "body_tracking", "baseline")},
    }, create_only={
        "journey_start": journey_start_default or _date(h.get("journey_start")),
        "title_id": "t_unawakened", "region_id": h.get("starting_region", "village"),
    })

    for i, (code, name, feeds) in enumerate(STATS):
        sd.upsert(m.Stat, code, {"name": name, "meaning": name, "feeds": feeds, "sort": i})

    for r in lore["regions"]:
        sd.upsert(m.Region, r["id"], {
            "order": r["order"], "name": r["name"], "subtitle": r.get("subtitle", ""), "dates": str(r.get("dates", "")),
            "rank_on_clear": r.get("rank_on_clear"), "description": r.get("description", ""),
        }, needs_input=_needs(r.get("dates")), create_only={"state": "active" if r["order"] == 1 else "locked"})

    for region_id, items in lore["gates"].items():
        for i, g in enumerate(items):
            sd.upsert(m.GateItem, g["id"], {"region_id": region_id, "text": g["text"], "auto_rule": g.get("auto"), "sort": i})

    kept = set((lore.get("recovery_week") or {}).get("daily_templates_kept", []))
    for kind in ("daily", "weekly", "recurring"):
        for i, t in enumerate(lore.get(f"{kind}_templates", [])):
            sd.upsert(m.QuestTemplate, t["id"], {
                "kind": kind, "title": t["title"], "flavour": t.get("flavour", ""),
                "flavour_by_weekday": t.get("flavour_by_weekday") or {}, "stat": t.get("stat"),
                "stat_by_weekday": t.get("stat_by_weekday") or {}, "secondary_stat": t.get("secondary_stat"),
                "xp": int(t.get("xp") or 0), "xp_by_weekday": t.get("xp_by_weekday") or {},
                "crystals": int(t.get("crystals") or 0), "completion": t.get("completion") or {"kind": "check"},
                "day": t.get("day"), "every": t.get("every"), "in_recovery_week": t["id"] in kept, "sort": i,
            })

    sort = 0
    for key, items in lore.items():
        if not key.startswith("main_quests_"):
            continue
        region = MAIN_REGION[key.removeprefix("main_quests_").split("_")[0]]
        for q in items:
            sort += 1
            sd.upsert(m.Quest, q["id"], {
                "type": "main", "region_id": region, "title": q["title"], "flavour": q.get("flavour", ""),
                "primary_stat": q.get("stat"), "secondary_stat": q.get("secondary_stat"), "xp": int(q.get("xp") or 0),
                "crystals": int(q.get("crystals") or 0), "due_date": q.get("due"),
                "completion": q.get("completion") or {"kind": "check"}, "sort": sort,
            }, needs_input=_is_todo(q.get("title")) or _is_todo(q.get("flavour", "")))

    for i, w in enumerate(lore["weapons"]):
        sd.upsert(m.Weapon, w["id"], {"name": w["name"], "skill": w.get("skill", ""), "sort": i})
        for lvl, text in (w.get("levels") or {}).items():
            sd.upsert(m.WeaponLevelReq, f"{w['id']}:{lvl}", {"weapon_id": w["id"], "level": int(lvl), "text": _clean(text)},
                      needs_input=_needs(_clean(text)))

    for p in lore["party_classes"]:
        sd.upsert(m.PartyClass, p["id"], {k: p.get(k, "") for k in ("name", "role", "gives", "recruit")})

    for b in lore["buff_rules"]:
        sd.upsert(m.BuffRule, b["id"], {k: b.get(k) or "" for k in ("type", "name", "rule", "effect")} | {"cleanse": b.get("cleanse")})

    for i, t in enumerate(lore["titles_and_achievements"]):
        sd.upsert(m.Title, t["id"], {"title": t["title"], "unlock": t.get("unlock", ""), "sort": i})

    tr = lore["treasury"]
    for t in tr["targets"]:
        target_inr = _clean(t.get("target_inr"))
        sd.upsert(m.TreasuryTarget, t["id"], {
            "name": t["name"], "target_text": _clean(t.get("target")), "target_inr": target_inr,
            "milestones": t.get("milestones") or [], "note": t.get("note", ""),
        }, needs_input=t["id"] == "sip" and _clean(t.get("start_monthly_inr")) is None)
    for k in ("currency", "known_costs", "monthly_expenses", "rules", "spend_categories"):
        v = _clean(tr.get(k))
        sd.upsert(m.LoreValue, f"treasury.{k}", {"value": v}, needs_input=v is None)
    sd.upsert(m.LoreValue, "treasury.sip_start_monthly_inr",
              {"value": _clean(next((t.get("start_monthly_inr") for t in tr["targets"] if t["id"] == "sip"), None))},
              needs_input=True)

    for i, r in enumerate(lore["reward_shop"]):
        sd.upsert(m.RewardItem, r["id"], {"name": r["name"], "price": int(r["price"]), "sort": i}, needs_input=_is_todo(r["name"]))

    for i, b in enumerate(lore["weekday_schedule"]):
        sd.upsert(m.ScheduleBlock, f"weekday:{i:02d}", {"day_type": "weekday", "time": str(b["time"]), "block": b["block"], "sort": i})

    for i, sc in enumerate(lore["scrolls"]):
        url = _clean(sc.get("url"))
        sd.upsert(m.Scroll, f"scroll_{i:02d}", {"title": sc["title"], "url": url, "region_id": sc.get("region")},
                  needs_input=_is_todo(sc["title"]) or sc.get("url") == "TODO")

    for k, v in lore["system_lines"].items():
        sd.upsert(m.SystemLine, k, {"template": v})

    for i, c in enumerate(lore["countdowns"]):
        cid = re.sub(r"[^a-z0-9]+", "_", c["label"].lower()).strip("_")
        relative = str(c["date"]).strip().lower() in ("today", "todo", "")
        data = {"label": c["label"], "kind": c["kind"], "sort": i}
        if relative:  # fixed once, on first seed; never moved by later restarts
            sd.upsert(m.Countdown, cid, data, create_only={"date": _date(c["date"])})
        else:
            sd.upsert(m.Countdown, cid, data | {"date": str(c["date"])})

    for k in ("weekend", "hobbies", "calendar_facts", "reminders", "recovery_week"):
        if k in lore:
            sd.upsert(m.LoreValue, k, {"value": lore[k]})

    session.commit()
    return {"created": sd.created, "updated": sd.updated}
