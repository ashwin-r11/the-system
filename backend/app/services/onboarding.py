"""The intro: the first-login questions that turn the generic starter world into the player's own.

Answers are written as user edits (`modified_fields`), so re-seeding from HERO_LORE.md never overwrites them.
Running the intro again (Settings → Run the intro again) updates the same rows instead of adding new ones.
"""
from __future__ import annotations

from datetime import date
from typing import Any, Optional

from sqlmodel import Session, select

from .. import clock
from .. import models as m
from ..game import config as gconfig
from .core import add_message, ensure_today, get_setting, set_setting

GOAL_QUEST_KEY = "onboarding.goal_quest_id"
GOAL_COUNTDOWN_ID = "main_goal"
GOAL_XP, GOAL_CRYSTALS = 500, 50


def _mark(row: Any, *fields: str) -> None:
    row.modified_fields = sorted(set(row.modified_fields or []) | set(fields))
    row.needs_input = False
    row.source = "user"


def _add_months(d: date, months: int) -> date:
    y, mo = divmod(d.month - 1 + months, 12)
    y, mo = d.year + y, mo + 1
    for day in (d.day, 30, 29, 28):
        try:
            return date(y, mo, day)
        except ValueError:
            continue
    return date(y, mo, 28)


def state(s: Session) -> dict:
    hero = s.get(m.Hero, 1)
    cfg = gconfig.load_config({o.key: o.value for o in s.exec(select(m.ConfigOverride)).all()})
    dailies = s.exec(select(m.QuestTemplate).where(m.QuestTemplate.kind == "daily").order_by(m.QuestTemplate.sort)).all()
    oath = s.get(m.SystemLine, "oath")
    currency = s.get(m.LoreValue, "treasury.currency")
    return {
        "done": bool(get_setting(s, "onboarded", False)),
        "answers": {
            "name": hero.name if hero else "",
            "hero_class": hero.hero_class if hero else "",
            "home": (hero.home if hero else None) or "",
            "timezone": get_setting(s, "timezone") or clock.tz_name(),
            "sleep_hours": cfg.get_path("resources.hp_sleep_target_last"),
            "deep_minutes": cfg.get_path("resources.mp_daily_target_min"),
            "motto": (oath.template.replace("[ SYSTEM ] ", "") if oath else ""),
            "currency": (currency.value if currency else None) or "",
        },
        "dailies": [{"id": t.id, "title": t.title, "flavour": t.flavour or next(iter((t.flavour_by_weekday or {}).values()), ""),
                     "active": t.active} for t in dailies],
    }


def _override(s: Session, key: str, value: Any) -> None:
    value = gconfig.validate_override(key, value)
    row = s.get(m.ConfigOverride, key) or m.ConfigOverride(key=key, updated_at_utc=clock.now_utc())
    row.value, row.updated_at_utc = value, clock.now_utc()
    s.add(row)


def apply(s: Session, *, name: str, hero_class: str, home: Optional[str], timezone: str, sleep_hours: float,
          deep_minutes: int, dailies: list[str], goal: Optional[str], goal_months: Optional[int],
          motto: Optional[str], currency: Optional[str]) -> dict:
    first_time = not get_setting(s, "onboarded", False)

    chosen = set(dailies)
    templates = s.exec(select(m.QuestTemplate).where(m.QuestTemplate.kind == "daily")).all()
    unknown = chosen - {t.id for t in templates}
    if unknown:
        raise ValueError(f"Unknown daily quests: {sorted(unknown)}")

    # Time zone next: "today" below must be the player's today.
    clock.set_timezone(timezone)
    set_setting(s, "timezone", timezone)
    today = clock.today_ist()

    hero = s.get(m.Hero, 1)
    if hero is None:
        raise ValueError("The world isn't seeded yet. Restart the server.")
    hero.name, hero.hero_class, hero.home = name.strip(), hero_class.strip(), (home or "").strip() or None
    _mark(hero, "name", "hero_class", "home")
    has_progress = s.exec(select(m.LedgerEvent).limit(1)).first() is not None
    if first_time and not has_progress:
        hero.journey_start = today.isoformat()
        for c in s.exec(select(m.Countdown).where(m.Countdown.kind == "since")).all():
            if c.label.lower().startswith("journey"):
                c.date = today.isoformat()
                s.add(c)
    s.add(hero)

    # Targets: HP from sleep, MP from deep work. The Restoration daily follows the sleep target.
    _override(s, "resources.hp_sleep_target_last", float(sleep_hours))
    _override(s, "resources.hp_sleep_target_avg7", float(sleep_hours))
    _override(s, "resources.mp_daily_target_min", int(deep_minutes))
    restoration = s.get(m.QuestTemplate, "d_sleep")
    if restoration:
        restoration.completion = {**(restoration.completion or {}), "value": float(sleep_hours)}
        restoration.flavour = f"Sleep {sleep_hours:g} hours or more. HP is the root of every other stat."
        _mark(restoration, "completion", "flavour")
        s.add(restoration)

    # Daily quests the player chose.
    for t in templates:
        t.active = t.id in chosen
        _mark(t, "active")
        s.add(t)
    for q in s.exec(select(m.Quest).where(m.Quest.type == "daily", m.Quest.day_ist == today.isoformat(),
                                         m.Quest.status == "open")).all():
        if q.template_id not in chosen:
            s.delete(q)
        elif q.template_id == "d_sleep" and restoration:
            q.completion, q.flavour = restoration.completion, restoration.flavour
            s.add(q)

    # Main goal: one quest (updated in place when the intro runs again) plus an optional countdown.
    goal = (goal or "").strip()
    quest_id = get_setting(s, GOAL_QUEST_KEY)
    quest = s.get(m.Quest, quest_id) if quest_id else None
    due = _add_months(today, goal_months).isoformat() if goal and goal_months else None
    if goal:
        if quest is None:
            quest = m.Quest(id=f"goal_{clock.new_id().lower()}", type="main", region_id="village", title=goal,
                            primary_stat="FOC", xp=GOAL_XP, crystals=GOAL_CRYSTALS, completion={"kind": "check"}, sort=0)
            set_setting(s, GOAL_QUEST_KEY, quest.id)
        quest.title, quest.due_date = goal, due
        quest.flavour = "Your main quest, chosen in the intro. Break it into side quests as you go."
        _mark(quest, "title", "flavour", "due_date")
        s.add(quest)
    elif quest is not None and quest.status == "open":
        s.delete(quest)
        set_setting(s, GOAL_QUEST_KEY, None)
    countdown = s.get(m.Countdown, GOAL_COUNTDOWN_ID)
    if goal and due:
        countdown = countdown or m.Countdown(id=GOAL_COUNTDOWN_ID, label="", date=due, kind="until", sort=1)
        countdown.label, countdown.date = goal[:40], due
        _mark(countdown, "label", "date")
        s.add(countdown)
    elif countdown is not None:
        s.delete(countdown)

    motto = (motto or "").strip()
    if motto:
        oath = s.get(m.SystemLine, "oath") or m.SystemLine(key="oath", template="")
        oath.template = f"[ SYSTEM ] {motto}"
        _mark(oath, "template")
        s.add(oath)

    currency = (currency or "").strip()
    if currency:
        row = s.get(m.LoreValue, "treasury.currency") or m.LoreValue(key="treasury.currency")
        row.value = currency
        _mark(row, "value")
        s.add(row)

    set_setting(s, "onboarded", True)
    if first_time:
        add_message(s, "intro", f"[ SYSTEM ] Hero registered: {hero.name}, {hero.hero_class}. Level 0. Unranked. Clear 50 XP of quests to Awaken.")
    s.commit()
    ensure_today(s)
    return state(s)


def reset(s: Session) -> dict:
    """Show the intro again on the next load. Nothing is deleted."""
    set_setting(s, "onboarded", False)
    s.commit()
    return state(s)
