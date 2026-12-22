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
    return list(dict.fromkeys(_normalise(entry) for entry in entries))


_DEFAULT_PORTS = {"http": 80, "https": 443}


def _normalise(entry: str) -> str:
    """Return the entry exactly as a browser would send it in the Origin header.

    Starlette compares origins as plain strings, so `https://Host:443` would never match the
    browser's `https://host`. Scheme and host are lower-cased and a default port is dropped;
    anything that cannot be an origin raises.
    """
    parts = urlsplit(entry)
    scheme = parts.scheme.lower()
    error = f"CORS_ALLOWED_ORIGINS: {entry!r} is not an origin such as https://host"
    if scheme not in _DEFAULT_PORTS or not parts.netloc or parts.path or parts.query or parts.fragment:
        raise ValueError(error)
    if "@" in parts.netloc:
        raise ValueError(error)
    try:
        port = parts.port
    except ValueError as exc:
        raise ValueError(error) from exc
    host = (parts.hostname or "").lower()
    if not host:
        raise ValueError(error)
    if ":" in host:  # IPv6 literal
        host = f"[{host}]"
    if port is None or port == _DEFAULT_PORTS[scheme]:
        return f"{scheme}://{host}"
    return f"{scheme}://{host}:{port}"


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
