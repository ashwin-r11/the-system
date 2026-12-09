"""Quick-log grammar shared by the command palette (and later POST /api/log for Hermes).

Examples: "sleep 7.5", "slept 7h", "deep 90 lean", "study 45", "meditate 10", "train pull",
"done d_wake", "journal". Parsing is deliberately simple and forgiving.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

LOG_ALIASES = {
    "sleep": "sleep", "slept": "sleep",
    "deep": "deep_work", "deepwork": "deep_work", "focus": "deep_work",
    "study": "study", "read": "study", "light": "study", "lamp": "study",
    "meditate": "meditation", "meditation": "meditation", "med": "meditation",
    "train": "training", "trained": "training", "workout": "training", "gym": "training",
}
UNITS = {"sleep": "hours", "deep_work": "minutes", "study": "minutes", "meditation": "minutes", "training": "minutes"}
LATER = {"spend", "save", "met", "sip", "weight"}


@dataclass(frozen=True)
class Command:
    action: str                 # "log" | "done" | "open" | "help"
    kind: str | None = None     # log kind
    value: float | None = None
    unit: str | None = None
    tag: str | None = None
    target: str | None = None   # quest id/name for "done", page for "open"


class ParseError(ValueError):
    pass


_NUM = re.compile(r"^(\d+(?:\.\d+)?)(h|hr|hrs|hours|m|min|mins|minutes)?$")


def _number(token: str, kind: str) -> float:
    m = _NUM.match(token.lower())
    if not m:
        raise ParseError(f"Expected a number, got '{token}'.")
    value, suffix = float(m.group(1)), m.group(2)
    if suffix and suffix.startswith("h") and UNITS[kind] == "minutes":
        value *= 60
    if suffix and suffix.startswith("m") and UNITS[kind] == "hours":
        value /= 60
    return value


def parse(text: str, default_training_minutes: int = 45) -> Command:
    words = text.strip().split()
    if not words:
        raise ParseError("Empty command.")
    head, rest = words[0].lower(), words[1:]
    if head in ("help", "?"):
        return Command("help")
    if head in ("journal", "chronicle"):
        return Command("open", target="chronicle")
    if head == "done":
        if not rest:
            raise ParseError("Which quest? e.g. 'done d_wake' or 'done rise'.")
        return Command("done", target=" ".join(rest))
    if head in LATER:
        raise ParseError(f"'{head}' unlocks in a later phase.")
    kind = LOG_ALIASES.get(head)
    if kind is None:
        raise ParseError(f"Unknown command '{head}'. Try: sleep 7.5 · deep 90 lean · study 45 · meditate 10 · train pull · done <quest>")
    if kind == "training":
        value = float(default_training_minutes)
        words_left = list(rest)
        if words_left and _NUM.match(words_left[0].lower()):   # "train 60 zone 2": first number is minutes
            value = _number(words_left.pop(0), kind)
        return Command("log", kind, value, UNITS[kind], " ".join(words_left) or None)
    if not rest:
        raise ParseError(f"How much? e.g. '{head} {'7.5' if kind == 'sleep' else '60'}'.")
    value = _number(rest[0], kind)
    if value <= 0 or (kind == "sleep" and value > 24) or (UNITS[kind] == "minutes" and value > 24 * 60):
        raise ParseError("That number doesn't look right.")
    tag = " ".join(rest[1:]) or None
    return Command("log", kind, value, UNITS[kind], tag)
