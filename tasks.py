#!/usr/bin/env python3
"""The System: one task runner for Windows (PowerShell) and Linux.

    python tasks.py setup          create .venv, install backend + frontend deps
    python tasks.py set-password   set the single-user login password
    python tasks.py dev            backend with reload (8420) + Vite dev server (5173)
    python tasks.py serve          build the frontend, then run one process on 0.0.0.0:8420
    python tasks.py build          build the frontend into frontend/dist
    python tasks.py test           pytest + vitest
    python tasks.py check          lint (compat), typecheck, bundle budget, privacy checks, tests
    python tasks.py e2e            Playwright device projects (builds and starts the app itself)
    python tasks.py backup         make a SQLite backup now
    python tasks.py restore FILE   restore a backup (stop the server first)
"""
from __future__ import annotations

import gzip
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
VENV = ROOT / ".venv"
IS_WIN = os.name == "nt"
VPY = VENV / ("Scripts/python.exe" if IS_WIN else "bin/python")
NPM = "npm.cmd" if IS_WIN else "npm"
NPX = "npx.cmd" if IS_WIN else "npx"
JS_BUDGET_GZ = 250 * 1024  # device-compat: initial JS <= 250 KB gzipped


def run(cmd: list[str | Path], cwd: Path = ROOT, env: dict | None = None) -> None:
    print(f"\n> {' '.join(str(c) for c in cmd)}", flush=True)
    r = subprocess.run([str(c) for c in cmd], cwd=cwd, env={**os.environ, **(env or {})})
    if r.returncode != 0:
        sys.exit(r.returncode)


def py() -> Path:
    if not VPY.exists():
        sys.exit("No .venv yet. Run: python tasks.py setup")
    return VPY


def setup() -> None:
    if not VPY.exists():
        run([sys.executable, "-m", "venv", VENV])
    run([VPY, "-m", "pip", "install", "--upgrade", "pip"])
    run([VPY, "-m", "pip", "install", "-e", f"{BACKEND}[dev]"])
    run([NPM, "ci" if (FRONTEND / "package-lock.json").exists() else "install"], cwd=FRONTEND)
    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "vault").mkdir(exist_ok=True)
    print("\nSetup done. Next: python tasks.py set-password, then python tasks.py serve")


def set_password() -> None:
    run([py(), "-m", "app.cli", "set-password"], cwd=BACKEND)


def build() -> None:
    run([NPM, "run", "build"], cwd=FRONTEND)


def serve() -> None:
    build()
    run([py(), "-m", "app.cli", "serve"], cwd=BACKEND)


def dev() -> None:
    backend = subprocess.Popen(
        [str(py()), "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8420",
         "--reload", "--reload-dir", "app"],
        cwd=BACKEND, env={**os.environ, "SYSTEM_DEBUG": "1"},
    )
    try:
        run([NPM, "run", "dev", "--", "--host"], cwd=FRONTEND)
    finally:
        backend.terminate()


def test() -> None:
    run([py(), "-m", "pytest", "-q"], cwd=BACKEND)
    run([NPM, "run", "test"], cwd=FRONTEND)


def privacy_check() -> None:
    """data/ and vault/ hold personal data: they must stay git-ignored."""
    for folder in ("data", "vault"):
        r = subprocess.run(["git", "check-ignore", "-q", folder], cwd=ROOT)
        if r.returncode != 0:
            sys.exit(f"PRIVACY: {folder}/ is not git-ignored. Fix .gitignore before committing.")
    tracked = subprocess.run(["git", "ls-files", "data", "vault"], cwd=ROOT, capture_output=True, text=True).stdout
    if tracked.strip():
        sys.exit(f"PRIVACY: personal files are tracked by git:\n{tracked}")
    print("privacy: data/ and vault/ are ignored and untracked")


def bundle_budget() -> None:
    index = (FRONTEND / "dist" / "index.html").read_text(encoding="utf-8")
    total = 0
    for js in (FRONTEND / "dist" / "assets").glob("*.js"):
        # Only count scripts referenced from index.html (the initial load); lazy chunks are excluded.
        if js.name in index:
            total += len(gzip.compress(js.read_bytes(), 9))
    print(f"initial JS: {total / 1024:.1f} KB gzipped (budget {JS_BUDGET_GZ // 1024} KB)")
    if total > JS_BUDGET_GZ:
        sys.exit("Bundle budget exceeded")


def check() -> None:
    privacy_check()
    run([NPM, "run", "lint"], cwd=FRONTEND)
    build()
    bundle_budget()
    test()


def e2e() -> None:
    build()
    run([NPX, "playwright", "test"], cwd=FRONTEND)


def backup() -> None:
    run([py(), "-m", "app.cli", "backup"], cwd=BACKEND)


def restore(path: str) -> None:
    run([py(), "-m", "app.cli", "restore", path], cwd=BACKEND)


COMMANDS = {
    "setup": setup, "set-password": set_password, "dev": dev, "serve": serve, "build": build,
    "test": test, "check": check, "e2e": e2e, "backup": backup,
}

if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "restore" and len(sys.argv) == 3:
        restore(sys.argv[2])
    elif len(sys.argv) == 2 and sys.argv[1] in COMMANDS:
        COMMANDS[sys.argv[1]]()
    else:
        print(__doc__)
        sys.exit(1)
