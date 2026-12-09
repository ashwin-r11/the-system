"""Daily generation (weekday-aware), completion rules and XP awards. Pure functions."""
from __future__ import annotations

import operator
from dataclasses import dataclass, field
from datetime import date
from typing import Any

from .config import Config

WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
STATS = ["STR", "AGI", "VIT", "INT", "FOC", "CHA"]

OPS = {">=": operator.ge, ">": operator.gt, "<=": operator.le, "<": operator.lt, "==": operator.eq}


@dataclass(frozen=True)
class DailySpec:
    """What a daily quest instance looks like on a given day."""
    template_id: str
    day_ist: str
    title: str
    flavour: str
    primary_stat: str
    secondary_stat: str | None
    xp: int
    crystals: int
    completion: dict[str, Any] = field(default_factory=dict)


def weekday_key(d: date) -> str:
    return WEEKDAYS[d.weekday()]


def daily_spec(template: dict[str, Any], d: date) -> DailySpec:
    """Resolve a daily template for one day: *_by_weekday fields override the plain ones."""
    wk = weekday_key(d)
    flavour = (template.get("flavour_by_weekday") or {}).get(wk) or template.get("flavour") or ""
    stat = (template.get("stat_by_weekday") or {}).get(wk) or template.get("stat")
    xp = (template.get("xp_by_weekday") or {}).get(wk, template.get("xp", 0))
    return DailySpec(
        template_id=template["id"],
        day_ist=d.isoformat(),
        title=template["title"],
        flavour=flavour,
        primary_stat=stat,
        secondary_stat=template.get("secondary_stat"),
        xp=int(xp or 0),
        crystals=int(template.get("crystals") or 0),
        completion=dict(template.get("completion") or {"kind": "check"}),
    )


def generate_dailies(templates: list[dict[str, Any]], d: date, recovery_week: bool = False) -> list[DailySpec]:
    """All active daily templates for day `d`. In Recovery Week only the kept templates appear."""
    out = []
    for t in templates:
        if not t.get("active", True):
            continue
        if recovery_week and not t.get("in_recovery_week", False):
            continue
        out.append(daily_spec(t, d))
    return out


def linked_log_satisfied(completion: dict[str, Any], log_total: float | None, has_entry: bool) -> bool:
    """A linked_log quest auto-completes when today's logs of that kind meet the rule.

    Without an op/value (e.g. the journal), any entry today satisfies it.
    """
    if completion.get("kind") != "linked_log":
        return False
    op = completion.get("op")
    if op is None:
        return has_entry
    if log_total is None:
        return False
    return OPS[op](log_total, float(completion["value"]))


@dataclass(frozen=True)
class Award:
    hero_xp: int
    stat: str | None
    stat_xp: int
    secondary_stat: str | None
    secondary_xp: int
    crystals: int
    multiplier: float


def clamp_multiplier(m: float, cfg: Config) -> float:
    lo, hi = cfg["multiplier"]["min"], cfg["multiplier"]["max"]
    return round(max(lo, min(hi, m)), 4)


def quest_award(xp: int, crystals: int, primary: str | None, secondary: str | None,
                multiplier: float, cfg: Config) -> Award:
    m = clamp_multiplier(multiplier, cfg)
    hero_xp = round(xp * m)
    sec_xp = round(hero_xp * cfg["stat_curve"]["secondary_share"]) if secondary else 0
    return Award(hero_xp, primary, hero_xp if primary else 0, secondary, sec_xp, int(crystals), m)
