"""CORS options for the API, read from the CORS_ALLOWED_ORIGINS setting.

The frontend sends its tokens in the Authorization header, never in cookies, so the API
does not need credentialed cross-origin requests. A wildcard therefore never comes with
credentials: Starlette would otherwise echo any caller's Origin back, letting every
website make credentialed requests.
"""

from __future__ import annotations

from typing import Any
from urllib.parse import urlsplit


def parse_origins(setting: str) -> list[str]:
    """Split the comma-separated setting into clean origins.

    Raises ValueError for an entry that is not a bare http(s) origin, so a typo fails at
    start-up instead of silently blocking the frontend.
    """
    entries = [part.strip().rstrip("/") for part in (setting or "").split(",")]
    entries = [e for e in entries if e]
    if not entries or entries == ["*"]:
        return ["*"]
    if "*" in entries:
        raise ValueError("CORS_ALLOWED_ORIGINS: '*' cannot be combined with named origins")
    origins: list[str] = []
    for entry in entries:
        parts = urlsplit(entry)
        if parts.scheme not in ("http", "https") or not parts.netloc or parts.path or parts.query or parts.fragment:
            raise ValueError(f"CORS_ALLOWED_ORIGINS: {entry!r} is not an origin such as https://host")
        origins.append(f"{parts.scheme}://{parts.netloc}")
    return list(dict.fromkeys(origins))


def cors_options(setting: str) -> dict[str, Any]:
    """Keyword arguments for Starlette's CORSMiddleware."""
    origins = parse_origins(setting)
    allow_all = origins == ["*"]
    return {
        "allow_origins": origins,
        "allow_credentials": not allow_all,
        "allow_methods": ["*"],
        "allow_headers": ["*"],
    }
