"""Pure game-engine tests: curves, pacing, HP/MP, daily generation, awards, ledger, streaks, parser."""
import math
from dataclasses import dataclass
from datetime import date, datetime

import pytest

from app.game.config import ConfigError, load_config
from app.game.curves import hero_level, stat_level, stat_xp_to_next, total_xp_for_level, xp_to_next
from app.game.ledger import detect_events, snapshot
from app.game.parser import ParseError, parse
from app.game.quests import clamp_multiplier, daily_spec, generate_dailies, linked_log_satisfied, quest_award
from app.game.resources import hp, mp
from app.game.schedule import next_block
from app.game.streaks import hero_streak

CFG = load_config()


# ---------- curves ----------
def test_hero_curve_boundaries():
    assert xp_to_next(0, CFG) == 50          # Awakening
    assert xp_to_next(1, CFG) == 100
    assert xp_to_next(2, CFG) == round(100 * 2 ** 1.4) == 264
    assert xp_to_next(50, CFG) == round(100 * 50 ** 1.4)


def test_stat_curve_boundaries():
    assert stat_xp_to_next(0, CFG) == 20
    assert stat_level(19, CFG).level == 0
    assert stat_level(20, CFG).level == 1
    assert stat_xp_to_next(1, CFG) == 40
    assert stat_xp_to_next(50, CFG) == round(40 * 50 ** 1.3)


def test_level_state_from_total():
    s = hero_level(0, CFG)
    assert (s.level, s.xp_into_level, s.xp_to_next) == (0, 0, 50)
    s = hero_level(49, CFG)
    assert s.level == 0 and s.xp_remaining == 1
    s = hero_level(50, CFG)
    assert s.level == 1 and s.xp_into_level == 0
    s = hero_level(150, CFG)
    assert s.level == 2


@pytest.mark.parametrize("level, expected_day", [(1, 1), (2, 1), (5, 6), (10, 35), (20, 193)])
def test_pacing_at_270_xp_per_day(level, expected_day):
    """game-engine skill: Awakening + Lv2 on day 1, Lv5 ~day 6, Lv10 ~day 35, Lv20 ~day 193 (±10%)."""
    day = math.ceil(total_xp_for_level(level, CFG) / 270)
    if expected_day <= 1:
        assert day == 1
    else:
        assert abs(day - expected_day) <= max(1, 0.1 * expected_day), (level, day)


def test_pacing_level_20_by_june_2027():
    days = (date(2027, 6, 30) - date(2026, 12, 9)).days + 1
    assert hero_level(270 * days, CFG).level in range(19, 22)


# ---------- config ----------
def test_config_overrides_and_validation():
    cfg = load_config({"hero_curve.awakening_xp": 60, "resources.mp_daily_target_min": 120})
    assert xp_to_next(0, cfg) == 60
    assert cfg.get_path("resources.mp_daily_target_min") == 120
    with pytest.raises(ConfigError):
        load_config({"nope.key": 1})
    with pytest.raises(ConfigError):
        load_config({"hero_curve.base": "lots"})
    with pytest.raises(ConfigError):
        load_config({"hero_curve.base": -5})


# ---------- HP / MP ----------
def test_hp_samples():
    assert hp(None, [], CFG) is None                       # nothing logged yet
    assert hp(8, [8] * 7, CFG) == 100
    assert hp(7.5, [7.5], CFG) == round(100 * (0.6 * 7.5 / 8 + 0.4 * 1)) == 96
    assert hp(4, [4, 6, 6], CFG) == round(100 * (0.6 * 0.5 + 0.4 * (16 / 3) / 7.5))
    assert hp(12, [12], CFG) == 100                        # clamped
    assert hp(0, [0], CFG) == 0


def test_hp_without_todays_sleep_uses_last_logged():
    assert hp(None, [7.5, 6.0], CFG) == hp(6.0, [7.5, 6.0], CFG)


def test_mp_samples():
    assert mp(0, CFG) == 0
    assert mp(60, CFG) == 57
    assert mp(105, CFG) == 100
    assert mp(500, CFG) == 100


# ---------- dailies ----------
TRAIN = {
    "id": "d_train", "title": "Training ground",
    "flavour_by_weekday": {"mon": "Pull", "sun": "Rest"},
    "stat_by_weekday": {"mon": "STR", "sun": "VIT"},
    "xp_by_weekday": {"mon": 50, "sun": 30}, "crystals": 3, "completion": {"kind": "check"},
}
SLEEP = {"id": "d_sleep", "title": "Restoration", "flavour": "Sleep", "stat": "VIT", "xp": 40, "crystals": 3,
         "completion": {"kind": "linked_log", "log": "sleep", "op": ">=", "value": 7.5}, "in_recovery_week": True}


def test_daily_spec_is_weekday_aware():
    mon, sun = date(2026, 12, 14), date(2026, 12, 13)
    m, s = daily_spec(TRAIN, mon), daily_spec(TRAIN, sun)
    assert (m.flavour, m.primary_stat, m.xp) == ("Pull", "STR", 50)
    assert (s.flavour, s.primary_stat, s.xp) == ("Rest", "VIT", 30)


def test_generate_dailies_recovery_and_inactive():
    d = date(2026, 12, 9)
    assert [q.template_id for q in generate_dailies([TRAIN, SLEEP], d)] == ["d_train", "d_sleep"]
    assert [q.template_id for q in generate_dailies([TRAIN, SLEEP], d, recovery_week=True)] == ["d_sleep"]
    assert generate_dailies([{**TRAIN, "active": False}], d) == []


def test_linked_log_rules():
    c = SLEEP["completion"]
    assert linked_log_satisfied(c, 7.5, True)
    assert not linked_log_satisfied(c, 7.4, True)
    assert not linked_log_satisfied(c, None, False)
    assert linked_log_satisfied({"kind": "linked_log", "log": "journal_entry"}, None, True)
    assert not linked_log_satisfied({"kind": "check"}, 100, True)


def test_award_and_multiplier_clamp():
    a = quest_award(50, 3, "INT", "FOC", 1.0, CFG)
    assert (a.hero_xp, a.stat_xp, a.secondary_xp, a.crystals) == (50, 50, 25, 3)
    assert clamp_multiplier(2.0, CFG) == 1.2
    assert clamp_multiplier(0.1, CFG) == 0.8
    assert quest_award(50, 0, "STR", None, 5, CFG).hero_xp == 60


# ---------- ledger ----------
@dataclass
class E:
    hero_xp: int
    stat: str | None
    stat_xp: int
    crystals: int = 0


def test_snapshot_fresh_start():
    s = snapshot([], CFG)
    assert s.level == 0 and s.hero.total_xp == 0 and s.rank is None and s.crystals == 0
    assert all(v.level == 0 for v in s.stats.values())


def test_detect_awakening_then_level_up_on_day_one():
    before = snapshot([], CFG)
    after = snapshot([E(160, "VIT", 160)], CFG)
    types = [e.type for e in detect_events(before, after)]
    assert types[:2] == ["awakening", "level_up"]
    assert after.rank == "E"
    assert "stat_level_up" in types


def test_undo_reverses_totals():
    award, reversal = E(55, "STR", 55, 3), E(-55, "STR", -55, -3)
    s = snapshot([award, reversal], CFG)
    assert s.hero.total_xp == 0 and s.stat_xp["STR"] == 0 and s.crystals == 0 and s.level == 0
    ev = detect_events(snapshot([award], CFG), s)
    assert ev[0].type == "level_down"


# ---------- streaks ----------
def test_hero_streak():
    days = {"2026-12-09": (10, 10), "2026-12-10": (7, 10), "2026-12-11": (2, 10)}
    assert hero_streak(days, date(2026, 12, 11), CFG) == 2      # today not done yet: still 2
    days["2026-12-11"] = (8, 10)
    assert hero_streak(days, date(2026, 12, 11), CFG) == 3
    assert hero_streak(days, date(2026, 12, 13), CFG) == 0      # missed a day: streak ends


# ---------- parser ----------
@pytest.mark.parametrize("text, kind, value, tag", [
    ("sleep 7.5", "sleep", 7.5, None),
    ("slept 450m", "sleep", 7.5, None),
    ("deep 90 lean", "deep_work", 90, "lean"),
    ("deep 1.5h", "deep_work", 90, None),
    ("study 45", "study", 45, None),
    ("meditate 10", "meditation", 10, None),
    ("train pull", "training", 45, "pull"),
    ("train 60 zone 2", "training", 60, "zone 2"),
])
def test_parse_logs(text, kind, value, tag):
    c = parse(text)
    assert (c.action, c.kind, c.value, c.tag) == ("log", kind, value, tag)


def test_parse_other_and_errors():
    assert parse("done d_wake").target == "d_wake"
    assert parse("journal").target == "chronicle"
    for bad in ["", "sleep", "sleep lots", "sleep 30", "dance 5", "spend 450 food"]:
        with pytest.raises(ParseError):
            parse(bad)


# ---------- schedule ----------
def test_next_block():
    blocks = [{"time": "06:00", "block": "Wake"}, {"time": "office", "block": "Work"}, {"time": "22:30", "block": "Sleep"}]
    nb = next_block(blocks, datetime(2026, 12, 9, 21, 12))
    assert nb["block"] == "Sleep" and nb["minutes_until"] == 78
    assert next_block(blocks, datetime(2026, 12, 9, 23, 0)) is None
