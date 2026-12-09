"""HTTP API. Every route except /api/auth/* and /healthz needs a session; mutating routes also need the
`X-System: 1` header (a cheap CSRF guard: browsers can't send custom headers cross-site without CORS)."""
from __future__ import annotations

import json
from datetime import date, timedelta
from typing import Any, Optional

from fastapi import APIRouter, Depends, File, Header, HTTPException, Request, Response, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from .. import clock
from .. import models as m
from ..db import get_session
from ..game import config as gconfig
from ..game.parser import ParseError, parse
from ..services import auth as auth_svc
from ..services import core, data, onboarding, vault

router = APIRouter(prefix="/api")


def settings_of(request: Request):
    return request.app.state.settings


# ───────────── auth ─────────────

class LoginBody(BaseModel):
    password: str = Field(max_length=200)


@router.get("/auth/state")
def auth_state(request: Request, s: Session = Depends(get_session)):
    return {"has_password": auth_svc.has_password(s),
            "logged_in": auth_svc.valid_session(s, request.cookies.get(auth_svc.COOKIE))}


@router.post("/auth/login")
def auth_login(body: LoginBody, request: Request, response: Response, s: Session = Depends(get_session)):
    ip = request.client.host if request.client else "?"
    if auth_svc.rate_limited(s, ip):
        raise HTTPException(429, "Too many attempts. Wait 15 minutes.")
    token = auth_svc.login(s, body.password, ip, request.headers.get("user-agent", ""))
    if token is None:
        raise HTTPException(401, "Wrong password." if auth_svc.has_password(s) else "No password set. Run: python tasks.py set-password")
    response.set_cookie(auth_svc.COOKIE, token, max_age=auth_svc.SESSION_DAYS * 86400, httponly=True, samesite="lax",
                        secure=request.url.scheme == "https", path="/")
    return {"ok": True}


@router.post("/auth/logout")
def auth_logout(request: Request, response: Response, s: Session = Depends(get_session)):
    auth_svc.logout(s, request.cookies.get(auth_svc.COOKIE))
    response.delete_cookie(auth_svc.COOKIE, path="/")
    return {"ok": True}


# ───────────── status, quests, logs ─────────────

def game_error(e: core.GameError) -> JSONResponse:
    return JSONResponse(status_code=e.status, content={"error": e.code, "detail": e.message, **e.extra})


@router.get("/status")
def status(s: Session = Depends(get_session)):
    return core.status_payload(s)


@router.get("/quests")
def quests(type: str = "main", s: Session = Depends(get_session)):
    core.ensure_today(s)
    q = select(m.Quest).where(m.Quest.type == type)
    if type == "daily":
        q = q.where(m.Quest.day_ist == clock.day_ist())
    rows = s.exec(q.order_by(m.Quest.sort)).all()
    regions = {r.id: r for r in s.exec(select(m.Region)).all()}
    return [{**core.quest_view(x), "region": regions[x.region_id].name if x.region_id in regions else None,
             "region_state": regions[x.region_id].state if x.region_id in regions else None} for x in rows]


@router.post("/quests/{quest_id}/complete")
def complete(quest_id: str, idempotency_key: Optional[str] = Header(default=None), s: Session = Depends(get_session)):
    core.ensure_today(s)
    try:
        return core.complete_quest(s, quest_id, idempotency_key)
    except core.GameError as e:
        return game_error(e)


@router.post("/quests/{quest_id}/undo")
def undo(quest_id: str, s: Session = Depends(get_session)):
    try:
        return core.undo_quest(s, quest_id)
    except core.GameError as e:
        return game_error(e)


class LogBody(BaseModel):
    kind: str = Field(pattern="^(sleep|deep_work|study|meditation|training)$")
    value: float = Field(gt=0, le=1440)
    unit: Optional[str] = None
    tag: Optional[str] = Field(default=None, max_length=80)
    note: str = Field(default="", max_length=500)


UNITS = {"sleep": "hours", "deep_work": "minutes", "study": "minutes", "meditation": "minutes", "training": "minutes"}


@router.post("/logs")
def add_log(body: LogBody, s: Session = Depends(get_session)):
    if body.kind == "sleep" and body.value > 24:
        raise HTTPException(422, "Sleep is in hours (0–24).")
    return core.add_log(s, body.kind, body.value, UNITS[body.kind], body.tag, body.note)


@router.get("/logs")
def list_logs(day: Optional[str] = None, s: Session = Depends(get_session)):
    day = day or clock.day_ist()
    rows = s.exec(select(m.ActivityLog).where(m.ActivityLog.day_ist == day, m.ActivityLog.deleted_at.is_(None))  # type: ignore[union-attr]
                  .order_by(m.ActivityLog.created_at_utc)).all()
    return [{"id": r.id, "kind": r.kind, "value": r.value, "unit": r.unit, "tag": r.tag, "at": r.created_at_utc.isoformat()} for r in rows]


@router.delete("/logs/{log_id}")
def delete_log(log_id: str, s: Session = Depends(get_session)):
    row = s.get(m.ActivityLog, log_id)
    if row is None or row.deleted_at is not None:
        raise HTTPException(404, "No such log.")
    row.deleted_at = clock.now_utc()
    s.add(row)
    s.commit()
    return {"ok": True, "hero": core.hero_state(s, core.get_config(s))}


class CommandBody(BaseModel):
    text: str = Field(max_length=200)


@router.post("/command")
def command(body: CommandBody, s: Session = Depends(get_session)):
    """The quick-log parser. Later reused by POST /api/log for Hermes (Phase 3)."""
    cfg = core.get_config(s)
    try:
        cmd = parse(body.text, cfg["quick_log"]["default_training_minutes"])
    except ParseError as e:
        return {"ok": False, "system_messages": [f"[ SYSTEM ] {e}"]}
    if cmd.action == "help":
        return {"ok": True, "system_messages": ["[ SYSTEM ] Commands: sleep 7.5 · deep 90 lean · study 45 · meditate 10 · train pull · done <quest> · journal"]}
    if cmd.action == "open":
        return {"ok": True, "open": cmd.target, "system_messages": []}
    if cmd.action == "done":
        core.ensure_today(s)
        target = (cmd.target or "").lower()
        candidates = [q for q in core.today_quests(s) if q.status == "open"]
        match = next((q for q in candidates if q.template_id == target), None) or \
            next((q for q in candidates if target in q.title.lower()), None)
        if match is None:
            return {"ok": False, "system_messages": [f"[ SYSTEM ] No open daily quest matches '{cmd.target}'."]}
        try:
            return {"ok": True, **core.complete_quest(s, match.id)}
        except core.GameError as e:
            return {"ok": False, "error": e.code, "quest_id": match.id, "system_messages": [f"[ SYSTEM ] {e.message}"]}
    return {"ok": True, **core.add_log(s, cmd.kind, cmd.value, cmd.unit, cmd.tag)}


# ───────────── chronicle ─────────────

class JournalBody(BaseModel):
    energy: Optional[int] = Field(default=None, ge=1, le=5)
    mood: str = Field(default="", max_length=40)
    happened: str = Field(default="", max_length=4000)
    felt: str = Field(default="", max_length=4000)
    differently: str = Field(default="", max_length=4000)
    wins: str = Field(default="", max_length=4000)
    tomorrow_one: str = Field(default="", max_length=400)
    free_text: str = Field(default="", max_length=20000)


def _journal_view(e: m.JournalEntry) -> dict:
    return {k: getattr(e, k) for k in ("day_ist", "energy", "mood", "happened", "felt", "differently", "wins", "tomorrow_one", "free_text")}


@router.get("/journal")
def journal_list(s: Session = Depends(get_session)):
    rows = s.exec(select(m.JournalEntry).order_by(m.JournalEntry.day_ist.desc())).all()  # type: ignore[attr-defined]
    return [_journal_view(e) for e in rows]


@router.get("/journal/{day}")
def journal_get(day: str, s: Session = Depends(get_session)):
    e = s.get(m.JournalEntry, day)
    return _journal_view(e) if e else None


@router.put("/journal/{day}")
def journal_put(day: str, body: JournalBody, request: Request, s: Session = Depends(get_session)):
    try:
        d = date.fromisoformat(day)
    except ValueError:
        raise HTTPException(422, "Bad date.")
    hero = s.get(m.Hero, 1)
    today = clock.today_ist()
    if d > today or day < hero.journey_start:
        raise HTTPException(422, "Entries can be written from the journey start up to today.")
    if not any(str(v or "").strip() for v in (body.mood, body.happened, body.felt, body.differently, body.wins, body.tomorrow_one, body.free_text)):
        raise HTTPException(422, "Write at least one line. An empty entry doesn't count.")
    core.ensure_today(s)
    now = clock.now_utc()
    e = s.get(m.JournalEntry, day) or m.JournalEntry(day_ist=day, created_at_utc=now, updated_at_utc=now)
    for k, v in body.model_dump().items():
        setattr(e, k, v)
    e.updated_at_utc = now
    s.add(e)
    s.commit()
    completions = core.evaluate_linked(s, day) if day == today.isoformat() else []
    export = vault.export_day(s, settings_of(request), day)
    msgs = ["[ SYSTEM ] Chronicle saved."] + [x for c in completions for x in c["system_messages"]]
    return {"entry": _journal_view(e), "completions": completions, "vault": export,
            "hero": core.hero_state(s, core.get_config(s)), "system_messages": msgs}


# ───────────── settings, config, content ─────────────

class SettingsBody(BaseModel):
    effects: Optional[str] = Field(default=None, pattern="^(auto|full|lite|minimal)$")
    comfort: Optional[bool] = None
    sound: Optional[bool] = None
    vault_export_dir: Optional[str] = Field(default=None, max_length=500)


@router.get("/settings")
def get_settings(request: Request, s: Session = Depends(get_session)):
    st = settings_of(request)
    return {**core.public_settings(s), "vault_default": str(st.vault_export_dir),
            "vault_effective": str(vault.vault_dir(s, st)), "data_dir": str(st.data_dir)}


@router.put("/settings")
def put_settings(body: SettingsBody, request: Request, s: Session = Depends(get_session)):
    for k, v in body.model_dump(exclude_unset=True).items():
        core.set_setting(s, k, (v or None) if k == "vault_export_dir" else v)
    s.commit()
    return get_settings(request, s)


@router.get("/config")
def get_config(s: Session = Depends(get_session)):
    defaults = gconfig.flatten(gconfig.defaults())
    overrides = {o.key: o.value for o in s.exec(select(m.ConfigOverride)).all()}
    return [{"key": k, "default": v, "value": overrides.get(k, v), "overridden": k in overrides} for k, v in defaults.items()]


class ConfigBody(BaseModel):
    key: str
    value: Any


@router.put("/config")
def put_config(body: ConfigBody, s: Session = Depends(get_session)):
    try:
        value = gconfig.validate_override(body.key, body.value)
    except gconfig.ConfigError as e:
        raise HTTPException(422, str(e))
    row = s.get(m.ConfigOverride, body.key) or m.ConfigOverride(key=body.key, updated_at_utc=clock.now_utc())
    row.value, row.updated_at_utc = value, clock.now_utc()
    s.add(row)
    s.commit()
    return get_config(s)


@router.delete("/config/{key}")
def reset_config(key: str, s: Session = Depends(get_session)):
    row = s.get(m.ConfigOverride, key)
    if row:
        s.delete(row)
        s.commit()
    return get_config(s)


EDITABLE = {
    "template": (m.QuestTemplate, {"title", "flavour", "xp", "crystals", "active", "stat"}),
    "quest": (m.Quest, {"title", "flavour", "xp", "crystals", "due_date"}),
    "lore": (m.LoreValue, {"value"}),
    "reward": (m.RewardItem, {"name", "price"}),
    "title": (m.Title, {"title", "unlock"}),
    "countdown": (m.Countdown, {"label", "date"}),
}


@router.get("/content/templates")
def content_templates(s: Session = Depends(get_session)):
    rows = s.exec(select(m.QuestTemplate).order_by(m.QuestTemplate.kind, m.QuestTemplate.sort)).all()
    return [r.model_dump() for r in rows]


@router.get("/content/todos")
def content_todos(s: Session = Depends(get_session)):
    out = []
    for kind, (model, fields) in EDITABLE.items():
        for r in s.exec(select(model).where(model.needs_input == True)).all():  # noqa: E712
            pk = r.key if kind == "lore" else r.id
            label = getattr(r, "title", None) or getattr(r, "name", None) or getattr(r, "label", None) or pk
            out.append({"kind": kind, "id": pk, "label": label, "fields": sorted(fields), "row": r.model_dump()})
    return out


class PatchBody(BaseModel):
    fields: dict[str, Any]


@router.patch("/content/{kind}/{pk:path}")
def content_patch(kind: str, pk: str, body: PatchBody, s: Session = Depends(get_session)):
    if kind not in EDITABLE:
        raise HTTPException(404, "Unknown content kind.")
    model, allowed = EDITABLE[kind]
    row = s.get(model, pk)
    if row is None:
        raise HTTPException(404, "Not found.")
    bad = set(body.fields) - allowed
    if bad:
        raise HTTPException(422, f"Not editable: {sorted(bad)}")
    for k, v in body.fields.items():
        if k in ("xp", "crystals", "price") and (not isinstance(v, int) or v < 0):
            raise HTTPException(422, f"{k} must be a whole number ≥ 0")
        setattr(row, k, v)
    row.modified_fields = sorted(set(row.modified_fields or []) | set(body.fields))
    row.needs_input = False
    row.source = row.source if row.source == "user" else "lore"
    s.add(row)
    # Keep today's open daily instances in step with an edited template.
    if kind == "template":
        for q in s.exec(select(m.Quest).where(m.Quest.template_id == pk, m.Quest.day_ist == clock.day_ist(), m.Quest.status == "open")).all():
            for k in ("title", "flavour", "xp", "crystals"):
                if k in body.fields:
                    setattr(q, k, body.fields[k])
            s.add(q)
    s.commit()
    return row.model_dump()


# ───────────── intro (first-login questions) ─────────────

class OnboardingBody(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    hero_class: str = Field(min_length=1, max_length=40)
    home: Optional[str] = Field(default=None, max_length=60)
    timezone: str = Field(min_length=1, max_length=64)
    sleep_hours: float = Field(ge=4, le=12)
    deep_minutes: int = Field(ge=15, le=600)
    dailies: list[str] = Field(min_length=1, max_length=50)
    goal: Optional[str] = Field(default=None, max_length=120)
    goal_months: Optional[int] = Field(default=None, ge=1, le=60)
    motto: Optional[str] = Field(default=None, max_length=80)
    currency: Optional[str] = Field(default=None, max_length=8)


@router.get("/onboarding")
def onboarding_state(s: Session = Depends(get_session)):
    return onboarding.state(s)


@router.post("/onboarding")
def onboarding_apply(body: OnboardingBody, s: Session = Depends(get_session)):
    try:
        result = onboarding.apply(s, **body.model_dump())
    except (ValueError, gconfig.ConfigError) as e:
        s.rollback()
        raise HTTPException(422, str(e))
    return {**result, "status": core.status_payload(s)}


@router.post("/onboarding/reset")
def onboarding_reset(s: Session = Depends(get_session)):
    return onboarding.reset(s)


# ───────────── data: export, import, backups, New Game, vault ─────────────

@router.get("/data/export")
def data_export(s: Session = Depends(get_session)):
    payload = data.export_json(s)
    name = f"the-system-{clock.day_ist()}.json"
    return Response(json.dumps(payload, ensure_ascii=False, indent=1), media_type="application/json",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.post("/data/import")
async def data_import(request: Request, file: UploadFile = File(...), s: Session = Depends(get_session)):
    raw = await file.read()
    if len(raw) > 50 * 1024 * 1024:
        raise HTTPException(413, "File too large.")
    try:
        payload = json.loads(raw)
        counts = data.import_json(s, settings_of(request), payload)
    except (ValueError, data.ImportError_) as e:
        raise HTTPException(422, f"Import failed, nothing changed: {e}")
    return {"ok": True, "counts": counts}


@router.post("/data/backup")
def data_backup(request: Request):
    p = data.backup_now(settings_of(request), "manual")
    return {"ok": True, "file": p.name}


@router.get("/data/backups")
def data_backups(request: Request):
    return [{"file": p.name, "bytes": p.stat().st_size} for p in reversed(data.list_backups(settings_of(request)))]


class NewGameBody(BaseModel):
    confirm: str


@router.post("/data/new-game")
def new_game(body: NewGameBody, request: Request, s: Session = Depends(get_session)):
    if body.confirm != "NEW GAME":
        raise HTTPException(422, "Type NEW GAME to confirm.")
    result = data.new_game(s, settings_of(request))
    return {"ok": True, **result, "status": core.status_payload(s)}


@router.post("/vault/export-all")
def vault_export_all(request: Request, s: Session = Depends(get_session)):
    return vault.export_all(s, settings_of(request))


@router.get("/vault/zip")
def vault_zip(s: Session = Depends(get_session)):
    return Response(vault.zip_all(s), media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="chronicle-{clock.day_ist()}.zip"'})


# ───────────── debug (SYSTEM_DEBUG=1 only) ─────────────

class ShiftBody(BaseModel):
    hours: float = Field(ge=-24 * 400, le=24 * 400)


@router.post("/debug/shift")
def debug_shift(body: ShiftBody, request: Request, s: Session = Depends(get_session)):
    if not settings_of(request).debug:
        raise HTTPException(404, "Not found")
    clock.shift(timedelta(hours=body.hours))
    return {"now_ist": clock.now_ist().isoformat(), "status": core.status_payload(s)}
