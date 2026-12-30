"""Small in-process caches for read-heavy, rarely-changing data.

Only discovery metadata is cached here. Booking/availability data must stay
fresh and is intentionally never cached across requests.
"""

from __future__ import annotations

import time
from typing import Any

_FILTER_OPTIONS_TTL_SECONDS = 180.0
_filter_options_cache: dict[tuple[int, bool] | int, tuple[float, Any]] = {}


def get_filter_options_cache(engine_key: tuple[int, bool] | int) -> Any | None:
    entry = _filter_options_cache.get(engine_key)
    if entry is None:
        return None
    expires_at, value = entry
    if time.monotonic() >= expires_at:
        _filter_options_cache.pop(engine_key, None)
        return None
    return value


def set_filter_options_cache(engine_key: tuple[int, bool] | int, value: Any) -> None:
    _filter_options_cache[engine_key] = (
        time.monotonic() + _FILTER_OPTIONS_TTL_SECONDS,
        value,
    )


def invalidate_filter_options_cache() -> None:
    _filter_options_cache.clear()
