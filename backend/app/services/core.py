"""Glue between the database and the pure game engine: load facts, call game/, persist results."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import func
from sqlmodel import Session, select

from .. import clock
from .. import models as m
from ..game import config as gconfig
from ..game.curves import LevelState
from ..game.ledger import Snapshot, detect_events, snapshot
from ..game.quests import STATS, generate_dailies, linked_log_satisfied, quest_award
from ..game.resources import hp as hp_formula
from ..game.resources import mp as mp_formula
from ..game.schedule import next_block
from ..game.streaks import hero_streak

# Quick-log kinds that also satisfy a daily template (beyond the template's own linked_log rule).
LOG_SATISFIES = {"training": ("d_train", 1), "study": ("d_light", 45), "meditation": ("d_meditate", 10)}


class GameError(Exception):
    def __init__(self, status: int, code: str, message: str, extra: dict | None = None):
        super().__init__(message)
        self.status, self.code, self.message, self.extra = status, code, message, extra or {}


# ───────────── config, settings ─────────────

def get_config(s: Session) -> gconfig.Config:
    overrides = {o.key: o.value for o in s.exec(select(m.ConfigOverride)).all()}
    return gconfig.load_config(overrides)


def get_setting(s: Session, key: str, default: Any = None) -> Any:
    row = s.get(m.Setting, key)
    return default if row is None else row.value


def set_setting(s: Session, key: str, value: Any) -> None:
    row = s.get(m.Setting, key) or m.Setting(key=key)
    row.value = value
    s.add(row)


# ───────────── system messages ─────────────

def line(s: Session, key: str, **fmt: Any) -> str:
    row = s.get(m.SystemLine, key)
    template = row.template if row else f"[ SYSTEM ] {key}"
    try:
        return template.format(**fmt)
    except (KeyError, IndexError):
        return template


def add_message(s: Session, key: str, text: str) -> m.SystemMessage:
    now = clock.now_utc()
    msg = m.SystemMessage(id=clock.new_id(), created_at_utc=now, day_ist=clock.day_ist(now), key=key, text=text)
    s.add(msg)
    return msg


# ───────────── daily generation (lazy, idempotent) ─────────────

def ensure_today(s: Session) -> str:
    today = clock.today_ist()
    day = today.isoformat()
    hero = s.get(m.Hero, 1)
    if hero is None:
        return day
    if day < hero.journey_start:
        return day   # nothing before the journey starts
    existing = {q.template_id for q in s.exec(select(m.Quest).where(m.Quest.type == "daily", m.Quest.day_ist == day)).all()}
    templates = s.exec(select(m.QuestTemplate).where(m.QuestTemplate.kind == "daily").order_by(m.QuestTemplate.sort)).all()
    recovery = (get_setting(s, "recovery_week_until") or "") >= day
    specs = generate_dailies([t.model_dump() for t in templates], today, recovery_week=recovery)
    created = 0
    for i, spec in enumerate(specs):
        if spec.template_id in existing:
            continue
        s.add(m.Quest(
            id=f"{spec.template_id}@{day}", template_id=spec.template_id, type="daily", region_id=hero.region_id,
            title=spec.title, flavour=spec.flavour, primary_stat=spec.primary_stat, secondary_stat=spec.secondary_stat,
            xp=spec.xp, crystals=spec.crystals, completion=spec.completion, day_ist=day, sort=i, source="lore",
        ))
        created += 1
    if created and not existing:
        day_n = (today - date.fromisoformat(hero.journey_start)).days + 1
        add_message(s, "morning", line(s, "morning", n=day_n))
    if created:
        s.commit()
    return day


# ───────────── snapshot & hero view ─────────────

def current_snapshot(s: Session, cfg: gconfig.Config) -> Snapshot:
    return snapshot(s.exec(select(m.LedgerEvent)).all(), cfg)


def _lv(ls: LevelState) -> dict:
    return {"level": ls.level, "xp": ls.xp_into_level, "xp_to_next": ls.xp_to_next, "total": ls.total_xp}


def _sum_logs(s: Session, kind: str, day: str) -> tuple[float | None, int]:
    rows = s.exec(select(m.ActivityLog).where(m.ActivityLog.kind == kind, m.ActivityLog.day_ist == day,
                                              m.ActivityLog.deleted_at.is_(None))).all()  # type: ignore[union-attr]
    return (sum(r.value for r in rows) if rows else None), len(rows)


def resources(s: Session, cfg: gconfig.Config) -> dict:
    today = clock.today_ist()
    start = (today - timedelta(days=6)).isoformat()
    rows = s.exec(select(m.ActivityLog).where(m.ActivityLog.kind == "sleep", m.ActivityLog.day_ist >= start,
                                              m.ActivityLog.deleted_at.is_(None))).all()  # type: ignore[union-attr]
    by_day: dict[str, float] = {}
    for r in rows:
        by_day[r.day_ist] = r.value     # latest entry per day wins
    nights = [by_day[d] for d in sorted(by_day)]
    last = by_day.get(today.isoformat())
    hp_value = hp_formula(last, nights, cfg)
    deep, _ = _sum_logs(s, "deep_work", today.isoformat())
    return {
        "hp": hp_value, "hp_stale": last is None, "hp_max": 100,
        "mp": mp_formula(deep or 0, cfg), "mp_max": 100, "deep_work_min": deep or 0,
        "mp_target_min": cfg["resources"]["mp_daily_target_min"], "sleep_last_h": last,
    }


def hero_state(s: Session, cfg: gconfig.Config, snap: Snapshot | None = None) -> dict:
    hero = s.get(m.Hero, 1)
    assert hero is not None
    snap = snap or current_snapshot(s, cfg)
    title = s.get(m.Title, hero.title_id)
    region = s.get(m.Region, hero.region_id)
    today = clock.today_ist()
    return {
        "name": hero.name, "class": hero.hero_class, "title": title.title if title else "Unawakened",
        "rank": snap.rank, "region": region.name if region else None,
        "level": snap.level, "xp": snap.hero.xp_into_level, "xp_to_next": snap.hero.xp_to_next, "xp_total": snap.hero.total_xp,
        "stats": {k: _lv(v) for k, v in snap.stats.items()},
        "crystals": snap.crystals,
        "day_number": max(0, (today - date.fromisoformat(hero.journey_start)).days + 1),
        "journey_start": hero.journey_start,
        **resources(s, cfg),
    }


def quest_view(q: m.Quest) -> dict:
    return {
        "id": q.id, "template_id": q.template_id, "type": q.type, "title": q.title, "flavour": q.flavour,
        "stat": q.primary_stat, "secondary_stat": q.secondary_stat, "xp": q.xp, "crystals": q.crystals,
        "completion": q.completion, "status": q.status, "due_date": q.due_date, "day_ist": q.day_ist,
        "needs_input": q.needs_input,
    }


def today_quests(s: Session) -> list[m.Quest]:
    day = clock.day_ist()
    return list(s.exec(select(m.Quest).where(m.Quest.type == "daily", m.Quest.day_ist == day).order_by(m.Quest.sort)).all())


def streak_days(s: Session, days_back: int = 28) -> dict[str, tuple[int, int]]:
    start = (clock.today_ist() - timedelta(days=days_back)).isoformat()
    rows = s.exec(select(m.Quest.day_ist, m.Quest.status, func.count()).where(
        m.Quest.type == "daily", m.Quest.day_ist >= start).group_by(m.Quest.day_ist, m.Quest.status)).all()
    out: dict[str, list[int]] = {}
    for day, status, n in rows:
        d = out.setdefault(day, [0, 0])
        d[1] += n
        if status == "done":
            d[0] += n
    return {k: (v[0], v[1]) for k, v in out.items()}


# ───────────── completing and undoing ─────────────

def _event(s: Session, source: str, source_id: str | None, *, hero_xp=0, stat=None, stat_xp=0, crystals=0,
           multiplier=1.0, note="") -> m.LedgerEvent:
    now = clock.now_utc()
    e = m.LedgerEvent(id=clock.new_id(), created_at_utc=now, day_ist=clock.day_ist(now), source=source,
                      source_id=source_id, hero_xp=hero_xp, stat=stat, stat_xp=stat_xp, crystals=crystals,
                      multiplier=multiplier, note=note)
    s.add(e)
    return e


def _unlock_title(s: Session, title_id: str, messages: list[str], events: list[dict]) -> bool:
    if s.get(m.TitleUnlock, title_id) is not None or s.get(m.Title, title_id) is None:
        return False
    now = clock.now_utc()
    s.add(m.TitleUnlock(title_id=title_id, unlocked_at_utc=now, day_ist=clock.day_ist(now)))
    t = s.get(m.Title, title_id)
    events.append({"type": "title_unlock", "title_id": title_id, "title": t.title})
    return True


def complete_quest(s: Session, quest_id: str, idempotency_key: str | None = None, *, via_log: bool = False) -> dict:
    cfg = get_config(s)
    if idempotency_key:
        prior = s.exec(select(m.QuestCompletion).where(m.QuestCompletion.idempotency_key == idempotency_key)).first()
        if prior is not None:
            return {**prior.response, "replayed": True}
    q = s.get(m.Quest, quest_id)
    if q is None:
        raise GameError(404, "not_found", "No such quest.")
    today = clock.day_ist()
    if q.status == "done":
        raise GameError(409, "already_done", "Quest already cleared.")
    if q.type == "daily" and q.day_ist != today:
        raise GameError(409, "wrong_day", "Daily quests can only be cleared on their own day.")
    kind = (q.completion or {}).get("kind", "check")
    if kind == "linked_log" and not via_log:
        c = q.completion
        raise GameError(409, "needs_log", "Log it to clear this quest.",
                        {"log": c.get("log"), "op": c.get("op"), "value": c.get("value"), "unit": c.get("unit")})

    before = current_snapshot(s, cfg)
    award = quest_award(q.xp, q.crystals, q.primary_stat, q.secondary_stat, 1.0, cfg)
    events: list[m.LedgerEvent] = [_event(s, "quest", q.id, hero_xp=award.hero_xp, stat=award.stat, stat_xp=award.stat_xp,
                                          crystals=award.crystals, multiplier=award.multiplier, note=q.title)]
    if award.secondary_stat and award.secondary_xp:
        events.append(_event(s, "quest", q.id, stat=award.secondary_stat, stat_xp=award.secondary_xp,
                             multiplier=award.multiplier, note=f"{q.title} (secondary)"))
    s.flush()
    mid = current_snapshot(s, cfg)
    levels = max(0, mid.level - before.level)
    if levels:
        events.append(_event(s, "level_reward", q.id, crystals=levels * cfg["rewards"]["crystals_per_level"],
                             note=f"Level rewards ×{levels}"))
        s.flush()
    after = current_snapshot(s, cfg)

    progress = [e.as_dict() for e in detect_events(before, after)]
    messages = [line(s, "quest_complete", title=q.title, xp=award.hero_xp, stat=award.stat or "", stat_xp=award.stat_xp)]
    hero = s.get(m.Hero, 1)
    for ev in progress:
        if ev["type"] == "awakening":
            messages.append(line(s, "awakening"))
            if hero.title_id == "t_unawakened":
                hero.title_id = "t_apprentice"
                s.add(hero)
            _unlock_title(s, "t_apprentice", messages, progress)
        elif ev["type"] == "level_up":
            messages.append(line(s, "level_up", old=ev["from"], new=ev["to"], xp_to_next=after.hero.xp_to_next))
    if q.type == "daily":
        _unlock_title(s, "t_first_light", messages, progress)

    q.status, q.completed_at = "done", clock.now_utc()
    s.add(q)
    day_quests = today_quests(s) if q.type == "daily" else []
    if day_quests and all(x.status == "done" or x.id == q.id for x in day_quests):
        messages.append(line(s, "daily_all_clear"))
        progress.append({"type": "daily_all_clear"})
    for text in messages:
        add_message(s, "event", text)

    completion = m.QuestCompletion(id=clock.new_id(), quest_id=q.id, day_ist=today, idempotency_key=idempotency_key,
                                   created_at_utc=clock.now_utc(), event_ids=[e.id for e in events])
    s.add(completion)
    s.flush()
    response = {
        "quest": quest_view(q), "xp_awarded": award.hero_xp, "multiplier": award.multiplier, "stat": award.stat,
        "stat_xp": award.stat_xp, "crystals": sum(e.crystals for e in events), "drops": [], "events": progress,
        "hero": hero_state(s, cfg, after), "system_messages": messages,
    }
    completion.response = response
    s.add(completion)
    s.commit()
    return response


def undo_quest(s: Session, quest_id: str) -> dict:
    cfg = get_config(s)
    q = s.get(m.Quest, quest_id)
    if q is None or q.status != "done":
        raise GameError(409, "not_done", "Nothing to undo.")
    if q.type == "daily" and q.day_ist != clock.day_ist():
        raise GameError(409, "wrong_day", "Only today's dailies can be undone.")
    comp = s.exec(select(m.QuestCompletion).where(m.QuestCompletion.quest_id == quest_id,
                                                  m.QuestCompletion.undone_at.is_(None))  # type: ignore[union-attr]
                  .order_by(m.QuestCompletion.created_at_utc.desc())).first()  # type: ignore[attr-defined]
    before = current_snapshot(s, cfg)
    if comp is not None:
        for eid in comp.event_ids:
            orig = s.get(m.LedgerEvent, eid)
            if orig is None or orig.reversed_by:
                continue
            rev = _event(s, orig.source, orig.source_id, hero_xp=-orig.hero_xp, stat=orig.stat, stat_xp=-orig.stat_xp,
                         crystals=-orig.crystals, multiplier=orig.multiplier, note=f"Undo: {orig.note}")
            rev.reverses = orig.id
            orig.reversed_by = rev.id
            s.add(orig)
        comp.undone_at = clock.now_utc()
        s.add(comp)
    # A linked-log quest is undone by voiding today's logs of that kind, or it would re-clear itself.
    if (q.completion or {}).get("kind") == "linked_log" and q.completion.get("log") not in (None, "journal_entry"):
        for lg in s.exec(select(m.ActivityLog).where(m.ActivityLog.kind == q.completion["log"], m.ActivityLog.day_ist == q.day_ist,
                                                     m.ActivityLog.deleted_at.is_(None))).all():  # type: ignore[union-attr]
            lg.deleted_at = clock.now_utc()
            s.add(lg)
    q.status, q.completed_at = "open", None
    s.add(q)
    s.flush()
    after = current_snapshot(s, cfg)
    text = f"[ SYSTEM ] Undone: {q.title}. −{max(0, before.hero.total_xp - after.hero.total_xp)} XP"
    add_message(s, "undo", text)
    s.commit()
    return {"quest": quest_view(q), "events": [e.as_dict() for e in detect_events(before, after)],
            "hero": hero_state(s, cfg, after), "system_messages": [text]}


# ───────────── logs ─────────────

def evaluate_linked(s: Session, day: str) -> list[dict]:
    """Auto-complete today's quests whose logs now satisfy them. Returns the completion responses."""
    results = []
    for q in s.exec(select(m.Quest).where(m.Quest.type == "daily", m.Quest.day_ist == day, m.Quest.status == "open")).all():
        c = q.completion or {}
        satisfied = False
        if c.get("kind") == "linked_log":
            if c.get("log") == "journal_entry":
                satisfied = s.get(m.JournalEntry, day) is not None
            else:
                total, n = _sum_logs(s, c.get("log"), day)
                satisfied = linked_log_satisfied(c, total, n > 0)
        else:
            for kind, (tid, minimum) in LOG_SATISFIES.items():
                if q.template_id == tid:
                    total, n = _sum_logs(s, kind, day)
                    satisfied = n > 0 and (total or 0) >= minimum
        if satisfied:
            results.append(complete_quest(s, q.id, via_log=True))
    return results


def add_log(s: Session, kind: str, value: float, unit: str, tag: str | None = None, note: str = "") -> dict:
    cfg = get_config(s)
    ensure_today(s)
    day = clock.day_ist()
    if kind == "sleep":   # one sleep entry per night: replace today's
        for old in s.exec(select(m.ActivityLog).where(m.ActivityLog.kind == "sleep", m.ActivityLog.day_ist == day,
                                                      m.ActivityLog.deleted_at.is_(None))).all():  # type: ignore[union-attr]
            old.deleted_at = clock.now_utc()
            s.add(old)
    entry = m.ActivityLog(id=clock.new_id(), kind=kind, day_ist=day, value=value, unit=unit, tag=tag, note=note,
                          created_at_utc=clock.now_utc())
    s.add(entry)
    pretty = {"sleep": f"Sleep logged: {value:g} h", "deep_work": f"Deep work logged: {value:g} min",
              "study": f"Study logged: {value:g} min", "meditation": f"Meditation logged: {value:g} min",
              "training": f"Training logged: {tag or 'session'}"}.get(kind, f"{kind} logged")
    msgs = [f"[ SYSTEM ] {pretty}."]
    s.commit()
    res = resources(s, cfg)
    if kind == "sleep" and res["hp"] is not None and res["hp"] < cfg["resources"]["hp_low_threshold"]:
        msgs.append(line(s, "hp_low"))
    for t in msgs:
        add_message(s, "log", t)
    s.commit()
    completions = evaluate_linked(s, day)
    return {
        "log": {"id": entry.id, "kind": kind, "value": value, "unit": unit, "tag": tag, "day_ist": day},
        "completions": completions,
        "hero": hero_state(s, cfg),
        "system_messages": msgs + [x for c in completions for x in c["system_messages"]],
    }


# ───────────── status payload ─────────────

def status_payload(s: Session) -> dict:
    cfg = get_config(s)
    ensure_today(s)
    hero = hero_state(s, cfg)
    quests = today_quests(s)
    days = streak_days(s)
    today = clock.today_ist()
    heat = []
    for i in range(27, -1, -1):
        d = (today - timedelta(days=i)).isoformat()
        done, total = days.get(d, (0, 0))
        heat.append({"day": d, "ratio": round(done / total, 2) if total else None})
    countdowns = []
    for c in s.exec(select(m.Countdown).order_by(m.Countdown.sort)).all():
        delta = (date.fromisoformat(c.date) - today).days
        countdowns.append({"label": c.label, "date": c.date, "kind": c.kind,
                           "days": (-delta + 1) if c.kind == "since" else delta})
    blocks = [{"time": b.time, "block": b.block} for b in s.exec(select(m.ScheduleBlock).order_by(m.ScheduleBlock.sort)).all()]
    feed = s.exec(select(m.SystemMessage).order_by(m.SystemMessage.created_at_utc.desc()).limit(30)).all()  # type: ignore[attr-defined]
    unlocked = {t.title_id: t for t in s.exec(select(m.TitleUnlock)).all()}
    titles = s.exec(select(m.Title).order_by(m.Title.sort)).all()
    regions = s.exec(select(m.Region).order_by(m.Region.order)).all()
    return {
        "now_utc": clock.now_utc().isoformat(),
        "now_ist": clock.now_ist().isoformat(),
        "day_ist": today.isoformat(),
        "hero": hero,
        "quests": [quest_view(q) for q in quests],
        "dailies_done": sum(q.status == "done" for q in quests), "dailies_total": len(quests),
        "streak": hero_streak(days, today, cfg), "heatmap": heat,
        "countdowns": countdowns,
        "next_event": next_block(blocks, clock.now_ist().replace(tzinfo=None)),
        "feed": [{"id": f.id, "at": f.created_at_utc.isoformat(), "text": f.text, "key": f.key} for f in feed],
        "buffs": [],
        "collection": {
            "titles": [{"id": t.id, "title": t.title, "unlock": t.unlock,
                        "unlocked": t.id == "t_unawakened" or t.id in unlocked,
                        "day_ist": unlocked[t.id].day_ist if t.id in unlocked else None} for t in titles],
        },
        "regions": [{"id": r.id, "name": r.name, "subtitle": r.subtitle, "state": r.state, "order": r.order} for r in regions],
        "oath": line(s, "oath"),
        "settings": public_settings(s),
        "onboarded": bool(get_setting(s, "onboarded", False)),
        "timezone": clock.tz_name(),
    }


def public_settings(s: Session) -> dict:
    return {
        "effects": get_setting(s, "effects", "auto"),
        "comfort": bool(get_setting(s, "comfort", False)),
        "sound": bool(get_setting(s, "sound", True)),
        "vault_export_dir": get_setting(s, "vault_export_dir"),
    }


def stats_keys() -> list[str]:
    return list(STATS)


def debug_now() -> datetime:
    return clock.now_utc()
