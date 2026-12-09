"""App factory: one process serving the API and the built frontend on one port."""
from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse
from sqlmodel import Session

from . import clock, db
from . import models as m
from .api.routes import router
from .seed.lore import seed
from .services import auth as auth_svc
from .services import data
from .settings import Settings, load_settings

log = logging.getLogger("the-system")
OPEN_API = ("/api/auth/",)
MUTATING = {"POST", "PUT", "PATCH", "DELETE"}


def prepare(settings: Settings) -> None:
    """Migrate, seed (idempotent), make folders. Safe to run on every start."""
    for p in (settings.data_dir, settings.backups_dir, settings.exports_dir):
        p.mkdir(parents=True, exist_ok=True)
    db.migrate(settings.db_path)
    db.init_engine(settings)
    with Session(db.engine()) as s:
        row = s.get(m.Setting, "timezone")
        try:
            clock.set_timezone(row.value if row and row.value else settings.timezone)
        except ValueError:
            log.warning("unknown time zone %r, using UTC", row.value if row else settings.timezone)
            clock.set_timezone("UTC")
        seed(s, settings.lore_path)


async def backup_loop(settings: Settings) -> None:
    while True:
        try:
            if data.backup_due(settings):
                path = await asyncio.to_thread(data.backup_now, settings, "auto")
                log.info("backup written: %s", path.name)
        except Exception:  # noqa: BLE001
            log.exception("backup failed")
        await asyncio.sleep(600)


def create_app(settings: Settings | None = None, *, run_background: bool = True) -> FastAPI:
    settings = settings or load_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        prepare(settings)
        task = asyncio.create_task(backup_loop(settings)) if run_background else None
        yield
        if task:
            task.cancel()

    app = FastAPI(title="The System", lifespan=lifespan, docs_url="/api/docs" if settings.debug else None,
                  redoc_url=None, openapi_url="/api/openapi.json" if settings.debug else None)
    app.state.settings = settings

    @app.middleware("http")
    async def guard(request: Request, call_next):
        path = request.url.path
        if path.startswith("/api/") and not path.startswith(OPEN_API):
            if request.method in MUTATING and request.headers.get("x-system") != "1":
                return JSONResponse({"detail": "Missing X-System header."}, status_code=403)
            with Session(db.engine()) as s:
                if not auth_svc.valid_session(s, request.cookies.get(auth_svc.COOKIE)):
                    return JSONResponse({"detail": "Login required.", "error": "auth"}, status_code=401)
        elif path.startswith(OPEN_API) and request.method in MUTATING and request.headers.get("x-system") != "1":
            return JSONResponse({"detail": "Missing X-System header."}, status_code=403)
        response = await call_next(request)
        if path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "same-origin"
        return response

    @app.get("/healthz")
    def healthz():
        return PlainTextResponse("ok")

    app.include_router(router)

    static = settings.static_dir

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        target = (static / full_path).resolve()
        if full_path and target.is_file() and static.resolve() in target.parents:
            headers = {"Cache-Control": "public, max-age=31536000, immutable"} if "/assets/" in f"/{full_path}" else {}
            return FileResponse(target, headers=headers)
        index = static / "index.html"
        if index.exists():
            return FileResponse(index, headers={"Cache-Control": "no-cache"})
        return PlainTextResponse("Frontend not built. Run: python tasks.py build", status_code=503)

    return app


app = create_app()  # uvicorn app.main:app
