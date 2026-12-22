"""CORS_ALLOWED_ORIGINS: parsing, and the headers a real Starlette app sends."""

import pytest
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

from api.cors import cors_options, parse_origins


def _client(setting: str) -> TestClient:
    app = FastAPI()
    app.add_middleware(CORSMiddleware, **cors_options(setting))

    @app.get("/ping")
    def ping():
        return {"ok": True}

    return TestClient(app)


def _preflight(client: TestClient, origin: str):
    return client.options(
        "/ping",
        headers={"Origin": origin, "Access-Control-Request-Method": "GET",
                 "Access-Control-Request-Headers": "authorization"},
    )


@pytest.mark.parametrize("setting", ["", "*", " * ", ",", None])
def test_unset_or_wildcard_allows_any_origin(setting):
    assert parse_origins(setting) == ["*"]


def test_named_origins_are_cleaned_and_deduplicated():
    setting = " https://assistant.example.org/ ,http://localhost:3000,https://assistant.example.org"
    assert parse_origins(setting) == ["https://assistant.example.org", "http://localhost:3000"]


@pytest.mark.parametrize(
    "setting",
    [
        "assistant.example.org",            # no scheme
        "ftp://assistant.example.org",      # wrong scheme
        "https://assistant.example.org/app",  # a path is not an origin
        "https://assistant.example.org?x=1",
        "https://",
        "*,https://assistant.example.org",  # wildcard mixed with names
    ],
)
def test_malformed_settings_fail_loudly(setting):
    with pytest.raises(ValueError):
        parse_origins(setting)


def test_wildcard_never_comes_with_credentials():
    options = cors_options("*")
    assert options["allow_origins"] == ["*"]
    assert options["allow_credentials"] is False


def test_wildcard_app_answers_any_origin_without_credentials():
    response = _client("*").get("/ping", headers={"Origin": "https://anywhere.example"})
    assert response.headers["access-control-allow-origin"] == "*"
    assert "access-control-allow-credentials" not in response.headers


def test_allow_list_admits_listed_origin_and_its_preflight():
    client = _client("https://assistant.example.org,http://localhost:3000")
    response = client.get("/ping", headers={"Origin": "https://assistant.example.org"})
    assert response.headers["access-control-allow-origin"] == "https://assistant.example.org"

    preflight = _preflight(client, "http://localhost:3000")
    assert preflight.status_code == 200
    assert preflight.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_allow_list_refuses_other_origins():
    client = _client("https://assistant.example.org")
    response = client.get("/ping", headers={"Origin": "https://evil.example"})
    assert "access-control-allow-origin" not in response.headers

    preflight = _preflight(client, "https://evil.example")
    assert preflight.status_code == 400
    assert "access-control-allow-origin" not in preflight.headers
