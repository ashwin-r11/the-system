"""Throwaway server for Playwright: a fresh temp data dir per run, port 8431, fixture password.
Never touches data/ or vault/. Started by playwright.config.ts (webServer)."""
import os
import shutil
import sys
import tempfile
from pathlib import Path

E2E_PASSWORD = "e2e-fixture-password"  # test-only value, matches tests/e2e/fixtures.ts
PORT = 8431

root = Path(tempfile.gettempdir()) / "the-system-e2e"
shutil.rmtree(root, ignore_errors=True)
root.mkdir(parents=True)
os.environ.update(SYSTEM_DATA_DIR=str(root / "data"), VAULT_EXPORT_DIR=str(root / "vault"),
                  SYSTEM_HOST="127.0.0.1", SYSTEM_PORT=str(PORT), SYSTEM_DEBUG="1")

backend = Path(__file__).resolve().parents[3] / "backend"
sys.path.insert(0, str(backend))
os.chdir(backend)

from sqlmodel import Session  # noqa: E402

from app import db  # noqa: E402
from app.main import prepare  # noqa: E402
from app.services import auth  # noqa: E402
from app.settings import load_settings  # noqa: E402

prepare(load_settings())
with Session(db.engine()) as s:
    auth.set_password(s, E2E_PASSWORD)
    # Skip the intro for the shared server (intro.spec.ts drives it with stubbed responses).
    from app import models as m  # noqa: E402
    s.merge(m.Setting(key="onboarded", value=True))
    s.commit()

import uvicorn  # noqa: E402

uvicorn.run("app.main:app", host="127.0.0.1", port=PORT, workers=1, log_level="warning")
