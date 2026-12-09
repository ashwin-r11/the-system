"""Game config: defaults.yaml merged with overrides (dotted keys) stored in the database.

Pure: no web or database imports. The API layer loads overrides and calls `load_config`.
"""
from __future__ import annotations

from copy import deepcopy
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

DEFAULTS_PATH = Path(__file__).with_name("defaults.yaml")


@lru_cache(maxsize=1)
def defaults() -> dict[str, Any]:
    return yaml.safe_load(DEFAULTS_PATH.read_text(encoding="utf-8"))


def flatten(d: dict[str, Any], prefix: str = "") -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in d.items():
        key = f"{prefix}{k}"
        if isinstance(v, dict):
            out.update(flatten(v, key + "."))
        else:
            out[key] = v
    return out


class ConfigError(ValueError):
    pass


def validate_override(key: str, value: Any) -> Any:
    """Overrides must name an existing key and keep its type (int/float are interchangeable)."""
    flat = flatten(defaults())
    if key not in flat:
        raise ConfigError(f"Unknown config key: {key}")
    default = flat[key]
    if isinstance(default, bool):
        if not isinstance(value, bool):
            raise ConfigError(f"{key} must be true/false")
        return value
    if isinstance(default, (int, float)):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ConfigError(f"{key} must be a number")
        if value < 0:
            raise ConfigError(f"{key} must not be negative")
        return float(value) if isinstance(default, float) else (int(value) if float(value).is_integer() else value)
    return value


class Config(dict):
    """Nested dict with attribute-free access: cfg['hero_curve']['base']; also cfg.get_path('a.b')."""

    def get_path(self, dotted: str) -> Any:
        node: Any = self
        for part in dotted.split("."):
            node = node[part]
        return node


def load_config(overrides: dict[str, Any] | None = None) -> Config:
    cfg = deepcopy(defaults())
    for key, value in (overrides or {}).items():
        value = validate_override(key, value)
        node = cfg
        *parents, leaf = key.split(".")
        for p in parents:
            node = node[p]
        node[leaf] = value
    return Config(cfg)
