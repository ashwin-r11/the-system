"""Hero and stat level curves. Everything starts at level 0."""
from __future__ import annotations

from dataclasses import dataclass

from .config import Config


def xp_to_next(level: int, cfg: Config) -> int:
    c = cfg["hero_curve"]
    if level <= 0:
        return int(c["awakening_xp"])
    return round(c["base"] * level ** c["exponent"])


def stat_xp_to_next(level: int, cfg: Config) -> int:
    c = cfg["stat_curve"]
    if level <= 0:
        return int(c["first_level_xp"])
    return round(c["base"] * level ** c["exponent"])


@dataclass(frozen=True)
class LevelState:
    level: int
    xp_into_level: int   # XP earned inside the current level
    xp_to_next: int      # size of the current level
    total_xp: int

    @property
    def xp_remaining(self) -> int:
        return self.xp_to_next - self.xp_into_level


def _level_from_total(total: int, step) -> LevelState:
    total = max(0, int(total))
    level, remaining = 0, total
    while True:
        need = step(level)
        if remaining < need:
            return LevelState(level, remaining, need, total)
        remaining -= need
        level += 1


def hero_level(total_xp: int, cfg: Config) -> LevelState:
    return _level_from_total(total_xp, lambda lv: xp_to_next(lv, cfg))


def stat_level(total_xp: int, cfg: Config) -> LevelState:
    return _level_from_total(total_xp, lambda lv: stat_xp_to_next(lv, cfg))


def total_xp_for_level(level: int, cfg: Config) -> int:
    return sum(xp_to_next(lv, cfg) for lv in range(level))
