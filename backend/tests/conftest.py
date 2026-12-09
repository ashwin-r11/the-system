from __future__ import annotations

from dataclasses import replace
from datetime import datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app import clock, db
from app.main import create_app
from app.services import auth
from app.settings import load_settings

PASSWORD = "test-password-123"
TZ = "Asia/Kolkata"  # tests were written against this zone
clock.set_timezone(TZ)


def ist(y, mo, d, h=10, mi=0):
    return datetime(y, mo, d, h, mi, tzinfo=clock.IST)


@pytest.fixture
def settings(tmp_path: Path):
    base = load_settings()
    return replace(base, data_dir=tmp_path / "data", vault_export_dir=tmp_path / "vault" / "The System", debug=True,
                   timezone=TZ)


@pytest.fixture
def client(settings):
    clock.freeze(ist(2026, 12, 9, 10, 0))
    app = create_app(settings, run_background=False)
    with TestClient(app) as c:
        with Session(db.engine()) as s:
            auth.set_password(s, PASSWORD)
        c.headers.update({"X-System": "1"})
        r = c.post("/api/auth/login", json={"password": PASSWORD})
        assert r.status_code == 200, r.text
        yield c
    clock.reset()


@pytest.fixture
def session(client):
    with Session(db.engine()) as s:
        yield s
