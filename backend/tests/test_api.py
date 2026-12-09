"""Integration tests through the HTTP API with a temporary data dir."""
from __future__ import annotations

import json
from datetime import timedelta

from fastapi.testclient import TestClient
from sqlmodel import Session, select

from app import clock, db
from app import models as m
from app.game.ledger import snapshot
from app.main import create_app
from app.seed.lore import seed
from app.services import core

from .conftest import PASSWORD, ist


def status(c):
    r = c.get("/api/status")
    assert r.status_code == 200, r.text
    return r.json()


def qid(st, template):
    return next(q["id"] for q in st["quests"] if q["template_id"] == template)


# ---------- fresh start ----------
def test_fresh_start_invariants(client, session):
    st = status(client)
    h = st["hero"]
    assert (h["level"], h["xp_total"], h["rank"], h["title"], h["crystals"]) == (0, 0, None, "Unawakened", 0)
    assert all(v["level"] == 0 and v["total"] == 0 for v in h["stats"].values())
    assert h["hp"] is None and h["mp"] == 0
    assert st["streak"] == 0
    assert session.exec(select(m.LedgerEvent)).all() == []
    assert session.exec(select(m.JournalEntry)).all() == []
    assert session.exec(select(m.TitleUnlock)).all() == []
    assert len(session.exec(select(m.Weapon)).all()) == 3       # every weapon seeded, none levelled (no progress table yet)
    assert st["dailies_total"] == 10 and st["dailies_done"] == 0
    titles = {t["id"]: t["unlocked"] for t in st["collection"]["titles"]}
    assert titles["t_unawakened"] and sum(titles.values()) == 1


def test_seed_is_idempotent_and_respects_edits(client, session, settings):
    again = seed(session, settings.lore_path)
    assert again == {"created": 0, "updated": 0}
    r = client.patch("/api/content/template/d_wake", json={"fields": {"xp": 25, "title": "Dawn"}})
    assert r.status_code == 200
    seed(session, settings.lore_path)
    session.expire_all()
    t = session.get(m.QuestTemplate, "d_wake")
    assert (t.xp, t.title) == (25, "Dawn")
    assert session.get(m.Quest, "mm00").title == "Know your burn rate"


def test_todo_values_become_placeholders(client):
    todos = client.get("/api/content/todos").json()
    keys = {(t["kind"], t["id"]) for t in todos}
    assert ("lore", "treasury.monthly_expenses") in keys
    assert ("reward", "rs_custom") in keys
    r = client.patch("/api/content/lore/treasury.monthly_expenses", json={"fields": {"value": 18000}})
    assert r.status_code == 200
    assert ("lore", "treasury.monthly_expenses") not in {(t["kind"], t["id"]) for t in client.get("/api/content/todos").json()}


# ---------- the core loop ----------
def test_first_quest_awakens_and_level_two_lands_day_one(client):
    st = status(client)
    r = client.post(f"/api/quests/{qid(st, 'd_train')}/complete", headers={"Idempotency-Key": "k1"})
    body = r.json()
    assert r.status_code == 200, body
    types = [e["type"] for e in body["events"]]
    assert types[0] == "awakening"
    assert body["hero"]["level"] == 1 and body["hero"]["rank"] == "E" and body["hero"]["title"] == "Village Apprentice"
    assert "title_unlock" in types
    assert any("Awakening complete" in t for t in body["system_messages"])
    assert body["crystals"] == 3 + 5   # quest + level reward
    for t in ("d_wake", "d_meditate", "d_noshorts", "d_protein", "d_light", "d_atom"):  # 180 XP of honest dailies
        body = client.post(f"/api/quests/{qid(st, t)}/complete").json()
    assert body["hero"]["level"] >= 2


def test_double_completion_awards_once(client, session):
    st = status(client)
    q = qid(st, "d_wake")
    a = client.post(f"/api/quests/{q}/complete", headers={"Idempotency-Key": "same"}).json()
    b = client.post(f"/api/quests/{q}/complete", headers={"Idempotency-Key": "same"}).json()
    assert b.get("replayed") and a["xp_awarded"] == b["xp_awarded"]
    c = client.post(f"/api/quests/{q}/complete", headers={"Idempotency-Key": "other"})
    assert c.status_code == 409
    assert status(client)["hero"]["xp_total"] == 20


def test_undo_reverses_everything_and_snapshot_rebuilds(client, session):
    st = status(client)
    q = qid(st, "d_train")
    client.post(f"/api/quests/{q}/complete")
    r = client.post(f"/api/quests/{q}/undo").json()
    h = r["hero"]
    assert (h["level"], h["xp_total"], h["crystals"], h["rank"]) == (0, 0, 0, None)
    assert all(v["total"] == 0 for v in h["stats"].values())
    events = session.exec(select(m.LedgerEvent)).all()
    assert len(events) == 4 and all(e.reversed_by or e.reverses for e in events)
    rebuilt = snapshot(events, core.get_config(session))
    assert rebuilt.hero.total_xp == h["xp_total"]
    assert status(client)["quests"][0]["status"] in ("open", "done")


def test_linked_quest_needs_a_log(client):
    st = status(client)
    r = client.post(f"/api/quests/{qid(st, 'd_sleep')}/complete")
    assert r.status_code == 409 and r.json()["error"] == "needs_log" and r.json()["log"] == "sleep"


def test_sleep_log_updates_hp_and_clears_restoration(client):
    r = client.post("/api/command", json={"text": "sleep 7.5"}).json()
    assert r["ok"] and r["hero"]["hp"] == 96 and not r["hero"]["hp_stale"]
    assert any(c["quest"]["template_id"] == "d_sleep" for c in r["completions"])
    r = client.post("/api/command", json={"text": "deep 60 lean"}).json()
    assert r["hero"]["mp"] == 57
    assert any(c["quest"]["template_id"] == "d_deep" for c in r["completions"])


def test_undo_linked_quest_voids_its_log(client):
    client.post("/api/command", json={"text": "sleep 8"})
    st = status(client)
    q = qid(st, "d_sleep")
    client.post(f"/api/quests/{q}/undo")
    st = status(client)
    assert next(x for x in st["quests"] if x["id"] == q)["status"] == "open"
    assert st["hero"]["hp"] is None


def test_ist_day_boundary(client, session):
    status(client)   # generates 9 Dec dailies
    clock.freeze(ist(2026, 12, 9, 23, 59))
    a = clock.day_ist()
    clock.freeze(ist(2026, 12, 10, 0, 1))
    b = clock.day_ist()
    assert (a, b) == ("2026-12-09", "2026-12-10")
    st = status(client)
    assert st["day_ist"] == "2026-12-10" and st["dailies_total"] == 10
    r = client.post("/api/quests/d_wake@2026-12-09/complete")
    assert r.status_code == 409 and r.json()["error"] == "wrong_day"


def test_daily_generation_is_idempotent(client, session):
    status(client)
    status(client)
    core.ensure_today(session)
    rows = session.exec(select(m.Quest).where(m.Quest.type == "daily", m.Quest.day_ist == "2026-12-09")).all()
    assert len(rows) == 10


def test_weekday_aware_training(client):
    st = status(client)   # Wed 9 Dec 2026
    t = next(q for q in st["quests"] if q["template_id"] == "d_train")
    assert t["stat"] == "STR" and t["flavour"].startswith("Strength: legs and push")
    clock.freeze(ist(2026, 12, 13))   # Sunday
    t = next(q for q in status(client)["quests"] if q["template_id"] == "d_train")
    assert (t["stat"], t["xp"]) == ("VIT", 30)


def test_streak_counts_days_over_70_percent(client):
    st = status(client)
    for q in st["quests"]:
        if q["completion"].get("kind") != "linked_log":
            client.post(f"/api/quests/{q['id']}/complete")
    client.post("/api/command", json={"text": "sleep 8"})
    assert status(client)["streak"] == 1


# ---------- chronicle and vault ----------
JOURNAL = {"energy": 4, "mood": "focused", "happened": "Set up The System.", "felt": "Excited", "differently": "Sleep earlier",
           "wins": "Phase 1 started", "tomorrow_one": "Measure the vessel", "free_text": ""}


def test_journal_clears_quest_and_writes_day_note(client, settings):
    r = client.put("/api/journal/2026-12-09", json=JOURNAL).json()
    assert any(c["quest"]["template_id"] == "d_journal" for c in r["completions"])
    assert r["vault"] == "written"
    note = settings.vault_export_dir / "Days" / "2026" / "2026-12-09.md"
    text = note.read_text(encoding="utf-8")
    assert text.startswith("---\ntype: system-day\ndate: 2026-12-09\nday_number: 1\n")
    assert "tags: [system/day, system/stat/foc, chronicle]" in text
    assert "- **What happened:** Set up The System." in text
    assert text.rstrip().endswith("%% the-system:end %%\n## My notes".rstrip())
    # The player's notes below the marker survive a regeneration byte for byte.
    note.write_text(text + "My own words.\n", encoding="utf-8")
    client.put("/api/journal/2026-12-09", json={**JOURNAL, "wins": "Two wins"})
    text2 = note.read_text(encoding="utf-8")
    assert "Two wins" in text2 and text2.endswith("## My notes\nMy own words.\n")
    # Unchanged → no write
    assert client.post("/api/vault/export-all").json()["unchanged"] == 1


def test_empty_journal_does_not_count(client):
    r = client.put("/api/journal/2026-12-09", json={"energy": 3})
    assert r.status_code == 422


def test_journal_rejects_future_and_pre_journey(client):
    assert client.put("/api/journal/2026-12-10", json=JOURNAL).status_code == 422
    assert client.put("/api/journal/2026-12-01", json=JOURNAL).status_code == 422


# ---------- settings, config ----------
def test_config_override_changes_the_game(client):
    r = client.put("/api/config", json={"key": "hero_curve.awakening_xp", "value": 20})
    assert r.status_code == 200
    st = status(client)
    assert st["hero"]["xp_to_next"] == 20
    assert client.put("/api/config", json={"key": "hero_curve.base", "value": "x"}).status_code == 422
    client.delete("/api/config/hero_curve.awakening_xp")
    assert status(client)["hero"]["xp_to_next"] == 50


# ---------- data ----------
def test_new_game_resets_after_backup(client, settings, session):
    st = status(client)
    client.post(f"/api/quests/{qid(st, 'd_train')}/complete")
    client.put("/api/journal/2026-12-09", json=JOURNAL)
    client.patch("/api/content/template/d_wake", json={"fields": {"xp": 25}})
    assert client.post("/api/data/new-game", json={"confirm": "new game"}).status_code == 422
    clock.freeze(ist(2026, 12, 12, 9, 0))
    r = client.post("/api/data/new-game", json={"confirm": "NEW GAME"}).json()
    assert r["ok"] and (settings.backups_dir / r["backup"]).exists() and (settings.archive_dir / r["archive"]).exists()
    h = r["status"]["hero"]
    assert (h["level"], h["rank"], h["title"], h["xp_total"], h["crystals"], h["day_number"]) == (0, None, "Unawakened", 0, 0, 1)
    assert h["journey_start"] == "2026-12-12"
    session.expire_all()
    assert session.exec(select(m.JournalEntry)).all() == []
    assert session.get(m.QuestTemplate, "d_wake").xp == 25     # content edits survive


def test_export_import_roundtrip(client, session):
    st = status(client)
    client.post(f"/api/quests/{qid(st, 'd_train')}/complete")
    exported = client.get("/api/data/export").content
    payload = json.loads(exported)
    assert "auth" not in payload["tables"] and "session" not in payload["tables"]
    client.post(f"/api/quests/{qid(st, 'd_wake')}/complete")
    r = client.post("/api/data/import", files={"file": ("x.json", exported, "application/json")})
    assert r.status_code == 200, r.text
    assert status(client)["hero"]["xp_total"] == 50
    bad = client.post("/api/data/import", files={"file": ("x.json", b'{"app":"nope"}', "application/json")})
    assert bad.status_code == 422


def test_restart_loses_nothing(client, settings):
    st = status(client)
    client.post(f"/api/quests/{qid(st, 'd_train')}/complete")
    client.post("/api/command", json={"text": "sleep 7"})
    before = status(client)["hero"]
    app2 = create_app(settings, run_background=False)
    with TestClient(app2) as c2:
        c2.headers.update({"X-System": "1"})
        assert c2.post("/api/auth/login", json={"password": PASSWORD}).status_code == 200
        after = c2.get("/api/status").json()["hero"]
    assert after == before


def test_backup_now(client, settings):
    r = client.post("/api/data/backup").json()
    assert (settings.backups_dir / r["file"]).exists()


# ---------- security ----------
def test_auth_and_csrf_guards(client, settings):
    assert client.post("/api/command", json={"text": "sleep 7"}, headers={"X-System": ""}).status_code == 403
    anon = TestClient(client.app)
    assert anon.get("/api/status").status_code == 401
    r = anon.post("/api/auth/login", json={"password": "wrong"}, headers={"X-System": "1"})
    assert r.status_code == 401
    for _ in range(6):
        r = anon.post("/api/auth/login", json={"password": "wrong"}, headers={"X-System": "1"})
    assert r.status_code == 429


def test_logs_alone_give_no_xp(client):
    client.post("/api/command", json={"text": "train pull"})
    st = status(client)
    # training clears the training quest (real action); no other XP source exists for logging itself
    assert st["hero"]["xp_total"] == 50
    client.post("/api/command", json={"text": "train pull"})
    assert status(client)["hero"]["xp_total"] == 50
