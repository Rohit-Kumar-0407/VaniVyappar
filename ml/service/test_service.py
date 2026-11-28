"""Fast, offline tests for the parse-only HTTP contract.

Run from ``ml/`` with ``python -m pytest service/test_service.py -q``.
The real trained artifact is used for parse tests; the 503 test points the app
at an empty temporary directory.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from service.app import app


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "model_version": "v1"}


def test_model_info(client: TestClient) -> None:
    response = client.get("/model/info")
    assert response.status_code == 200
    body = response.json()
    assert body["version"] == "v1"
    assert body["approach"] == "char-ngram-tfidf-logreg + crf-viterbi"
    assert body["intent_accuracy_test"] == pytest.approx(0.9982)
    assert body["slot_f1_test"] == pytest.approx(0.9302)


def test_parse_simple_add_stock(client: TestClient) -> None:
    response = client.post(
        "/parse",
        json={"text": "gehu 3 packet mil gaye", "language": "hi_en"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["language"] == "hi_en"
    assert len(body["intents"]) == 1
    intent = body["intents"][0]
    assert intent["type"] == "add_stock"
    assert intent["issues"] == []
    fields = intent["fields"]
    assert fields["product"]["value"] == "gehu"
    assert fields["product"]["state"] == "needs_check"
    assert fields["product"]["raw_span"] == "gehu"
    assert fields["quantity"]["value"] == "3"
    assert fields["quantity"]["raw_span"] == "3"
    assert fields["unit"]["value"] == "packet"
    assert all(entry["candidates"] == [] for entry in fields.values())
    assert all(0.0 < entry["confidence"] <= 1.0 for entry in fields.values())
    assert set(body) == {"language", "intents"}
    assert set(intent) == {"type", "issues", "fields"}


def test_parse_compound_utterance(client: TestClient) -> None:
    response = client.post(
        "/parse",
        json={
            "text": "gehu 4 packet mil gaye, Sharma ji ko chawal 2 carton bhej do",
            "language": "hi_en",
        },
    )
    assert response.status_code == 200
    intents = response.json()["intents"]
    assert [intent["type"] for intent in intents] == ["add_stock", "create_order"]
    order = intents[1]["fields"]
    assert order["customer"]["value"] == "Sharma ji"
    assert order["items"]["value"] == [
        {"product": "chawal", "quantity": "2", "unit": "carton"},
    ]
    assert order["items"]["state"] == "needs_check"
    assert order["delivery_date"]["state"] == "blank"
    assert "missing delivery_date" in intents[1]["issues"]


def test_malformed_body_returns_422(client: TestClient) -> None:
    assert client.post("/parse", json={"text": 42, "language": "hi_en"}).status_code == 422
    assert client.post("/parse", json={"text": "gehu 2 packet"}).status_code == 422
    assert client.post(
        "/parse", json={"text": "gehu 2 packet", "language": "hi_en", "extra": 1},
    ).status_code == 422


def test_missing_artifact_returns_503(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, tmp_path: Path,
) -> None:
    monkeypatch.setenv("ML_MODEL_DIR", str(tmp_path / "not-there"))
    for response in (
        client.get("/health"),
        client.get("/model/info"),
        client.post("/parse", json={"text": "gehu 2 packet", "language": "hi_en"}),
    ):
        assert response.status_code == 503
        assert "artifact" in response.json()["detail"]
