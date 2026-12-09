"""Single-user password login with server-side sessions."""
from __future__ import annotations

import hashlib
import secrets
from datetime import timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from sqlmodel import Session, delete, select

from .. import clock
from .. import models as m

SESSION_DAYS = 30
MAX_ATTEMPTS = 5
WINDOW = timedelta(minutes=15)
COOKIE = "system_session"
_ph = PasswordHasher()


def has_password(s: Session) -> bool:
    return s.get(m.Auth, 1) is not None


def set_password(s: Session, password: str) -> None:
    if len(password) < 8:
        raise ValueError("Use at least 8 characters.")
    row = s.get(m.Auth, 1) or m.Auth(id=1, password_hash="", updated_at_utc=clock.now_utc())
    row.password_hash = _ph.hash(password)
    row.updated_at_utc = clock.now_utc()
    s.add(row)
    s.exec(delete(m.Session))  # type: ignore[call-overload]  (log out every device)
    s.commit()


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def rate_limited(s: Session, ip: str) -> bool:
    since = clock.now_utc() - WINDOW
    n = len(s.exec(select(m.LoginAttempt).where(m.LoginAttempt.ip == ip, m.LoginAttempt.at_utc >= since)).all())
    return n >= MAX_ATTEMPTS


def login(s: Session, password: str, ip: str, user_agent: str) -> str | None:
    row = s.get(m.Auth, 1)
    if row is None:
        return None
    try:
        _ph.verify(row.password_hash, password)
    except (VerifyMismatchError, InvalidHashError):
        s.add(m.LoginAttempt(ip=ip, at_utc=clock.now_utc()))
        s.commit()
        return None
    s.exec(delete(m.LoginAttempt).where(m.LoginAttempt.ip == ip))  # type: ignore[call-overload]
    token = secrets.token_urlsafe(32)
    now = clock.now_utc()
    s.add(m.Session(token_hash=_hash_token(token), created_at_utc=now, expires_at_utc=now + timedelta(days=SESSION_DAYS),
                    user_agent=user_agent[:200]))
    s.commit()
    return token


def valid_session(s: Session, token: str | None) -> bool:
    if not token:
        return False
    row = s.get(m.Session, _hash_token(token))
    if row is None:
        return False
    exp = row.expires_at_utc
    if exp.tzinfo is None:
        from datetime import timezone
        exp = exp.replace(tzinfo=timezone.utc)
    return exp > clock.now_utc()


def logout(s: Session, token: str | None) -> None:
    if token:
        row = s.get(m.Session, _hash_token(token))
        if row:
            s.delete(row)
            s.commit()
