"""All tables. Content tables are seeded from HERO_LORE.md and editable; progress tables are cleared by
New Game; app tables hold settings and auth. Timestamps are UTC; `day_ist` is the local day (the player's time zone)."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from sqlalchemy import JSON, UniqueConstraint
from sqlmodel import Field, SQLModel


def J(default: Any = None) -> Any:
    """A JSON column."""
    factory = (lambda: list(default)) if isinstance(default, list) else (lambda: dict(default)) if isinstance(default, dict) else None
    # sa_type (not sa_column) so mixin columns are copied per table instead of shared.
    if factory:
        return Field(default_factory=factory, sa_type=JSON, nullable=False)
    return Field(default=default, sa_type=JSON, nullable=True)


class ContentMixin(SQLModel):
    source: str = "lore"                      # 'lore' | 'user'
    modified_fields: list = J([])             # fields edited in the app: seeding never overwrites them
    needs_input: bool = False                 # a TODO from lore: show an editable placeholder


# ───────────────────────── content ─────────────────────────

class Hero(ContentMixin, table=True):
    id: int = Field(default=1, primary_key=True)
    name: str
    hero_class: str
    title_id: str = "t_unawakened"
    region_id: str = "village"
    journey_start: str                        # YYYY-MM-DD (IST)
    home: Optional[str] = None
    born_year: Optional[int] = None
    height_cm: Optional[int] = None
    extra: dict = J({})                       # body targets, tracking cadence, baseline


class Stat(ContentMixin, table=True):
    code: str = Field(primary_key=True)
    name: str
    meaning: str = ""
    feeds: str = ""
    sort: int = 0


class Region(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    order: int
    name: str
    subtitle: str = ""
    dates: str = ""
    rank_on_clear: Optional[str] = None
    description: str = ""
    state: str = "locked"                     # locked | active | cleared


class GateItem(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    region_id: str = Field(index=True)
    text: str
    auto_rule: Optional[str] = None
    sort: int = 0
    done_at: Optional[datetime] = None
    done_by: Optional[str] = None             # manual | auto


class QuestTemplate(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    kind: str = Field(index=True)             # daily | weekly | recurring
    title: str
    flavour: str = ""
    flavour_by_weekday: dict = J({})
    stat: Optional[str] = None
    stat_by_weekday: dict = J({})
    secondary_stat: Optional[str] = None
    xp: int = 0
    xp_by_weekday: dict = J({})
    crystals: int = 0
    completion: dict = J({})
    day: Optional[str] = None
    every: Optional[str] = None
    active: bool = True
    in_recovery_week: bool = False
    sort: int = 0


class Quest(ContentMixin, table=True):
    """A quest instance (generated daily) or a one-off quest (main/side)."""
    id: str = Field(primary_key=True)         # dailies: "<template>@<day>"; lore: lore id; user: ULID
    template_id: Optional[str] = Field(default=None, index=True)
    type: str = Field(index=True)             # daily | weekly | main | side
    region_id: Optional[str] = None
    title: str
    flavour: str = ""
    primary_stat: Optional[str] = None
    secondary_stat: Optional[str] = None
    xp: int = 0
    crystals: int = 0
    due_date: Optional[str] = None
    completion: dict = J({})
    day_ist: Optional[str] = Field(default=None, index=True)
    status: str = "open"                      # open | done
    completed_at: Optional[datetime] = None
    sort: int = 0


class Weapon(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    name: str
    skill: str = ""
    sort: int = 0


class WeaponLevelReq(ContentMixin, table=True):
    id: str = Field(primary_key=True)         # "<weapon>:<level>"
    weapon_id: str = Field(index=True)
    level: int
    text: Optional[str] = None


class Title(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    title: str
    unlock: str = ""
    sort: int = 0


class BuffRule(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    type: str
    name: str
    rule: str = ""
    effect: str = ""
    cleanse: Optional[str] = None


class RewardItem(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    name: str
    price: int = 0
    sort: int = 0


class PartyClass(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    name: str
    role: str = ""
    gives: str = ""
    recruit: str = ""


class TreasuryTarget(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    name: str
    target_text: Optional[str] = None
    target_inr: Optional[int] = None
    milestones: list = J([])
    note: str = ""


class Scroll(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    title: str
    url: Optional[str] = None
    region_id: Optional[str] = None


class SystemLine(ContentMixin, table=True):
    key: str = Field(primary_key=True)
    template: str


class Countdown(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    label: str
    date: str
    kind: str = "until"                       # since | until
    sort: int = 0


class ScheduleBlock(ContentMixin, table=True):
    id: str = Field(primary_key=True)
    day_type: str = "weekday"
    time: str
    block: str
    sort: int = 0


class LoreValue(ContentMixin, table=True):
    """Lore values without a table of their own (treasury numbers, rules, hobbies, …)."""
    key: str = Field(primary_key=True)
    value: Any = J(None)


# ───────────────────────── progress (cleared by New Game) ─────────────────────────

class LedgerEvent(SQLModel, table=True):
    id: str = Field(primary_key=True)
    created_at_utc: datetime
    day_ist: str = Field(index=True)
    source: str                               # quest | level_reward | manual | review | gate | loot
    source_id: Optional[str] = Field(default=None, index=True)
    hero_xp: int = 0
    stat: Optional[str] = None
    stat_xp: int = 0
    crystals: int = 0
    multiplier: float = 1.0
    note: str = ""
    reverses: Optional[str] = None            # set on a reversal event
    reversed_by: Optional[str] = None         # set on the original when undone


class QuestCompletion(SQLModel, table=True):
    __table_args__ = (UniqueConstraint("idempotency_key"),)
    id: str = Field(primary_key=True)
    quest_id: str = Field(index=True)
    day_ist: str = Field(index=True)
    idempotency_key: Optional[str] = None
    created_at_utc: datetime
    undone_at: Optional[datetime] = None
    event_ids: list = J([])
    response: dict = J({})                    # the original response, replayed on a repeated request


class ActivityLog(SQLModel, table=True):
    id: str = Field(primary_key=True)
    kind: str = Field(index=True)             # sleep | deep_work | study | meditation | training
    day_ist: str = Field(index=True)
    value: float
    unit: str
    tag: Optional[str] = None
    note: str = ""
    created_at_utc: datetime
    deleted_at: Optional[datetime] = None


class JournalEntry(SQLModel, table=True):
    day_ist: str = Field(primary_key=True)
    energy: Optional[int] = None
    mood: str = ""
    happened: str = ""
    felt: str = ""
    differently: str = ""
    wins: str = ""
    tomorrow_one: str = ""
    free_text: str = ""
    created_at_utc: datetime
    updated_at_utc: datetime
    exported_hash: Optional[str] = None


class TitleUnlock(SQLModel, table=True):
    title_id: str = Field(primary_key=True)
    unlocked_at_utc: datetime
    day_ist: str


class SystemMessage(SQLModel, table=True):
    id: str = Field(primary_key=True)
    created_at_utc: datetime = Field(index=True)
    day_ist: str
    key: str
    text: str


# ───────────────────────── app ─────────────────────────

class Setting(SQLModel, table=True):
    key: str = Field(primary_key=True)
    value: Any = J(None)


class ConfigOverride(SQLModel, table=True):
    key: str = Field(primary_key=True)
    value: Any = J(None)
    updated_at_utc: datetime


class Auth(SQLModel, table=True):
    id: int = Field(default=1, primary_key=True)
    password_hash: str
    updated_at_utc: datetime


class Session(SQLModel, table=True):
    token_hash: str = Field(primary_key=True)
    created_at_utc: datetime
    expires_at_utc: datetime
    user_agent: str = ""


class LoginAttempt(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    ip: str = Field(index=True)
    at_utc: datetime


class Meta(SQLModel, table=True):
    key: str = Field(primary_key=True)
    value: Any = J(None)


PROGRESS_TABLES = [LedgerEvent, QuestCompletion, ActivityLog, JournalEntry, TitleUnlock, SystemMessage]
CONTENT_TABLES = [Hero, Stat, Region, GateItem, QuestTemplate, Quest, Weapon, WeaponLevelReq, Title, BuffRule,
                  RewardItem, PartyClass, TreasuryTarget, Scroll, SystemLine, Countdown, ScheduleBlock, LoreValue]
APP_TABLES = [Setting, ConfigOverride, Meta]
