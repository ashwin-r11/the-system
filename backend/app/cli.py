"""Command line: python -m app.cli set-password | serve | backup | restore FILE"""
from __future__ import annotations

import getpass
import sys
from pathlib import Path

from sqlmodel import Session

from . import db
from .main import prepare
from .services import auth, data
from .settings import load_settings


def main(argv: list[str]) -> int:
    settings = load_settings()
    cmd = argv[0] if argv else ""
    if cmd == "set-password":
        prepare(settings)
        pw = getpass.getpass("New password (8+ characters): ")
        if pw != getpass.getpass("Repeat: "):
            print("Passwords don't match.")
            return 1
        with Session(db.engine()) as s:
            try:
                auth.set_password(s, pw)
            except ValueError as e:
                print(e)
                return 1
        print("Password set. All devices are logged out.")
        return 0
    if cmd == "serve":
        import uvicorn
        print(f"The System on http://{settings.host}:{settings.port}  (phones: http://<this-PC-LAN-IP>:{settings.port})")
        uvicorn.run("app.main:app", host=settings.host, port=settings.port, workers=1, proxy_headers=False,
                    log_level="info")
        return 0
    if cmd == "backup":
        prepare(settings)
        print(f"Backup written: {data.backup_now(settings, 'manual')}")
        return 0
    if cmd == "restore" and len(argv) == 2:
        data.restore_backup(settings, Path(argv[1]).resolve())
        print("Restored. Start the server again.")
        return 0
    print(__doc__)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
