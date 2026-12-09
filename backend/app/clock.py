"""Time: store UTC, compute the local day (the player's time zone) for dailies, caps, streaks and MP.

Names ending in `_ist` are historical: they mean "in the player's zone", which was IST on the first install.

The clock can be shifted (tests, and the debug time-travel in SYSTEM_DEBUG mode).
"""
from __future__ import annotations

import secrets
import time
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from .settings import DEFAULT_TZ

IST = ZoneInfo(DEFAULT_TZ)  # the player's zone; see set_timezone
_tz_name = DEFAULT_TZ
_offset = timedelta(0)
_fixed: datetime | None = None


def set_timezone(name: str) -> str:
    """Switch the local zone (IANA name such as "Europe/Berlin"). Raises ValueError for unknown names."""
    global IST, _tz_name
    try:
        zone = ZoneInfo(name)
    except Exception as e:  # ZoneInfoNotFoundError, ValueError
        raise ValueError(f"Unknown time zone: {name}") from e
    IST, _tz_name = zone, name
    return name


def tz_name() -> str:
    return _tz_name


def now_utc() -> datetime:
    if _fixed is not None:
        return _fixed
    return datetime.now(timezone.utc) + _offset


def now_ist() -> datetime:
    return now_utc().astimezone(IST)


def day_ist(dt: datetime | None = None) -> str:
    dt = dt or now_utc()
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(IST).date().isoformat()


def today_ist() -> date:
    return date.fromisoformat(day_ist())


def freeze(at: datetime | None) -> None:
    """Pin the clock (tests). Pass None to release."""
    global _fixed
    _fixed = at


def shift(delta: timedelta) -> None:
    """Debug time-travel: move the clock forward or back."""
    global _offset
    _offset += delta


def reset() -> None:
    global _offset, _fixed
    _offset, _fixed = timedelta(0), None


_CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"


def new_id() -> str:
    """ULID-style sortable id (48-bit ms time + 80 random bits), generated on the server."""
    ms = int(time.time() * 1000)
    n = (ms << 80) | secrets.randbits(80)
    out = []
    for _ in range(26):
        out.append(_CROCKFORD[n & 31])
        n >>= 5
    return "".join(reversed(out))
