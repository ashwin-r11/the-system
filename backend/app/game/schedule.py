"""Next event: the next block of today's schedule (from `weekday_schedule` in lore)."""
from __future__ import annotations

from datetime import datetime, timedelta


def next_block(blocks: list[dict], now_local: datetime) -> dict | None:
    """`blocks` have "time" ("HH:MM"; non-time entries like "office" are skipped) and "block".
    Returns {"block", "time", "minutes_until", "progress"} where progress is how far we are
    through the gap since the previous block (0..1), or None if nothing is left today."""
    timed = []
    for b in blocks:
        t = str(b.get("time", ""))
        if len(t) == 5 and t[2] == ":" and t.replace(":", "").isdigit():
            hh, mm = int(t[:2]), int(t[3:])
            timed.append((now_local.replace(hour=hh, minute=mm, second=0, microsecond=0), b))
    timed.sort(key=lambda x: x[0])
    prev = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    for at, b in timed:
        if at > now_local:
            span = (at - prev).total_seconds() or 1
            done = (now_local - prev).total_seconds()
            return {
                "block": b["block"],
                "time": b["time"],
                "minutes_until": int((at - now_local + timedelta(seconds=59)).total_seconds() // 60),
                "progress": round(max(0.0, min(1.0, done / span)), 3),
            }
        prev = at
    return None
