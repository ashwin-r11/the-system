"""HP (from sleep) and MP (from today's deep work)."""
from __future__ import annotations

from .config import Config


def clamp(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def hp(last_night_h: float | None, nights_7d: list[float], cfg: Config) -> int | None:
    """HP = clamp(round(100 * (0.6 * min(last/8, 1) + 0.4 * min(avg7/7.5, 1))), 0, 100).

    `last_night_h` is the sleep logged for today (None if not logged yet: the UI then shows the
    previous value greyed). `nights_7d` are the logged nights in the last 7 days including today.
    Returns None when no sleep has ever been logged in the window.
    """
    r = cfg["resources"]
    if last_night_h is None and not nights_7d:
        return None
    last = last_night_h if last_night_h is not None else (nights_7d[-1] if nights_7d else 0.0)
    avg7 = sum(nights_7d) / len(nights_7d) if nights_7d else last
    value = 100 * (
        r["hp_weight_last"] * min(last / r["hp_sleep_target_last"], 1)
        + r["hp_weight_avg7"] * min(avg7 / r["hp_sleep_target_avg7"], 1)
    )
    return int(clamp(round(value), 0, 100))


def mp(deep_work_min_today: float, cfg: Config) -> int:
    target = cfg["resources"]["mp_daily_target_min"]
    if target <= 0:
        return 100
    return int(clamp(round(deep_work_min_today / target * 100), 0, 100))
