"""The intro: generic world on a fresh install, answers become the player's own, re-runs update in place."""
from sqlmodel import select

from app import clock
from app import models as m

ANSWERS = {
    "name": "Robin", "hero_class": "Scholar", "home": "Lisbon", "timezone": "Europe/Lisbon",
    "sleep_hours": 8, "deep_minutes": 90, "dailies": ["d_sleep", "d_wake", "d_deep", "d_journal"],
    "goal": "Finish my thesis", "goal_months": 6, "motto": "Small steps, every day.", "currency": "€",
}


def test_fresh_install_is_generic_and_needs_the_intro(client):
    st = client.get("/api/status").json()
    assert st["onboarded"] is False
    assert st["hero"]["name"] == "Hero" and st["hero"]["level"] == 0 and st["hero"]["rank"] is None
    intro = client.get("/api/onboarding").json()
    assert intro["done"] is False and len(intro["dailies"]) == 10


def test_intro_answers_shape_the_world(client, session):
    try:
        r = client.post("/api/onboarding", json=ANSWERS)
        assert r.status_code == 200, r.text
        st = r.json()["status"]
        assert st["onboarded"] is True and st["timezone"] == "Europe/Lisbon"
        assert (st["hero"]["name"], st["hero"]["class"]) == ("Robin", "Scholar")
        assert sorted(q["template_id"] for q in st["quests"]) == sorted(ANSWERS["dailies"])
        assert st["oath"] == "[ SYSTEM ] Small steps, every day."
        goal = next(c for c in st["countdowns"] if c["label"] == "Finish my thesis")
        assert goal["kind"] == "until"
        main = client.get("/api/quests?type=main").json()
        assert any(q["title"] == "Finish my thesis" for q in main)
        sleep = next(q for q in st["quests"] if q["template_id"] == "d_sleep")
        assert sleep["completion"]["value"] == 8
        # Fresh start rule still holds.
        assert (st["hero"]["level"], st["hero"]["xp_total"], st["hero"]["rank"]) == (0, 0, None)

        # Running the intro again updates in place (one goal quest, no duplicates) and re-adds dailies.
        again = {**ANSWERS, "goal": "Finish and defend my thesis", "dailies": ["d_sleep", "d_train"]}
        st2 = client.post("/api/onboarding", json=again).json()["status"]
        assert sorted(q["template_id"] for q in st2["quests"]) == ["d_sleep", "d_train"]
        goals = session.exec(select(m.Quest).where(m.Quest.id.startswith("goal_"))).all()
        assert [g.title for g in goals] == ["Finish and defend my thesis"]

        # Answers survive a re-seed (they are user edits).
        from app.seed.lore import seed
        seed(session, client.app.state.settings.lore_path)
        session.expire_all()
        assert session.get(m.Hero, 1).name == "Robin"
    finally:
        clock.set_timezone("Asia/Kolkata")


def test_intro_rejects_bad_answers(client):
    assert client.post("/api/onboarding", json={**ANSWERS, "timezone": "Mars/Olympus"}).status_code == 422
    assert client.post("/api/onboarding", json={**ANSWERS, "dailies": ["nope"]}).status_code == 422
    assert client.post("/api/onboarding", json={**ANSWERS, "dailies": []}).status_code == 422
    assert clock.tz_name() == "Asia/Kolkata"


def test_intro_can_be_run_again(client):
    try:
        client.post("/api/onboarding", json=ANSWERS)
        assert client.post("/api/onboarding/reset").json()["done"] is False
        assert client.get("/api/status").json()["onboarded"] is False
    finally:
        clock.set_timezone("Asia/Kolkata")
