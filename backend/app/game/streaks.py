"""Hero streak: consecutive IST days with at least 70% of dailies done. Derived, never stored.

Freeze tokens arrive in Phase 2. A missed day only ends the streak; it never removes XP or levels.
"""
from __future__ import annotations

from datetime import date, timedelta

from .config import Config


def day_counts(done: int, total: int, cfg: Config) -> bool:
    return total > 0 and done / total >= cfg["streaks"]["hero_day_threshold"]


def hero_streak(days: dict[str, tuple[int, int]], today: date, cfg: Config) -> int:
    """`days` maps 'YYYY-MM-DD' -> (done, total). Today counts if it already qualifies;
    if not, the streak still stands from yesterday (the day isn't over)."""
    d = today if day_counts(*days.get(today.isoformat(), (0, 0)), cfg) else today - timedelta(days=1)
    n = 0
    while day_counts(*days.get(d.isoformat(), (0, 0)), cfg):
        n += 1
        d -= timedelta(days=1)
    return n
