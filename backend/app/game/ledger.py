"""The XP ledger: progress is derived from append-only events, never mutated directly.

An undo is a reversal event with negated amounts; the original gets `reversed_by` set by the caller.
Totals are therefore plain sums, and `snapshot()` can always be rebuilt from the events.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Iterable, Protocol

from .config import Config
from .curves import LevelState, hero_level, stat_level
from .quests import STATS


class EventLike(Protocol):
    hero_xp: int
    stat: str | None
    stat_xp: int
    crystals: int


@dataclass(frozen=True)
class Snapshot:
    hero: LevelState
    stat_xp: dict[str, int]
    stats: dict[str, LevelState]
    crystals: int

    @property
    def level(self) -> int:
        return self.hero.level

    @property
    def rank(self) -> str | None:
        # Phase 1: Awakening (Lv >= 1) grants rank E. Higher ranks come only from gates (Phase 2).
        return "E" if self.hero.level >= 1 else None


def snapshot(events: Iterable[EventLike], cfg: Config) -> Snapshot:
    total = 0
    crystals = 0
    sx = {s: 0 for s in STATS}
    for e in events:
        total += e.hero_xp
        crystals += e.crystals
        if e.stat:
            sx[e.stat] = sx.get(e.stat, 0) + e.stat_xp
    return Snapshot(
        hero=hero_level(total, cfg),
        stat_xp=sx,
        stats={s: stat_level(v, cfg) for s, v in sx.items()},
        crystals=max(0, crystals),
    )


@dataclass
class ProgressEvent:
    type: str
    data: dict = field(default_factory=dict)

    def as_dict(self) -> dict:
        return {"type": self.type, **self.data}


def detect_events(before: Snapshot, after: Snapshot) -> list[ProgressEvent]:
    """Events in the order the UI plays them: Awakening, level-ups, stat level-ups."""
    out: list[ProgressEvent] = []
    if before.level == 0 and after.level >= 1:
        out.append(ProgressEvent("awakening", {"from": 0, "to": 1, "rank": "E"}))
        start = 1
    else:
        start = before.level
    for lv in range(start, after.level):
        out.append(ProgressEvent("level_up", {"from": lv, "to": lv + 1}))
    if after.level < before.level:
        out.append(ProgressEvent("level_down", {"from": before.level, "to": after.level}))
    for s in STATS:
        b, a = before.stats[s].level, after.stats[s].level
        if a > b:
            out.append(ProgressEvent("stat_level_up", {"stat": s, "from": b, "to": a}))
    return out


def levels_gained(before: Snapshot, after: Snapshot) -> int:
    return max(0, after.level - before.level)
