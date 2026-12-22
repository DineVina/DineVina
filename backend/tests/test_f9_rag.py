import json

import lancedb
from app import rag_service
from fastapi import FastAPI
from fastapi.testclient import TestClient


def _index(path):
    (path / "manifest.json").write_text(
        json.dumps(
            {
                "model": rag_service.MODEL,
                "dimensions": rag_service.DIMENSIONS,
            }
        )
    )
    db = lancedb.connect(str(path / "lancedb"))
    v = [1.0] + [0.0] * (rag_service.DIMENSIONS - 1)
    opposite = [-1.0] + [0.0] * (rag_service.DIMENSIONS - 1)
    db.create_table(
        "frontend_guides",
        data=[
            {"title": "Đặt bàn", "text": "Bạn cần đăng nhập.", "url": "/", "vector": v},
            {
                "title": "Không liên quan",
                "text": "Không nên hiện.",
                "url": "/",
                "vector": opposite,
            },
            {
                "title": "Unsafe URL",
                "text": "Không nên hiện.",
                "url": "https://example.com",
                "vector": v,
            },
        ],
    )
    return v


def _client():
    app = FastAPI()
    app.include_router(rag_service.router)
    return TestClient(app)


def test_retrieval_returns_relevant_safe_source_and_abstains(tmp_path, monkeypatch):
    vector = _index(tmp_path)
    monkeypatch.setenv("F9_RAG_INDEX_DIR", str(tmp_path))
    monkeypatch.setattr(rag_service, "query_vector", lambda _: vector)
    response = _client().post(
        "/api/assistant/guides", json={"question": "Đặt bàn thế nào?"}
    )
    assert response.status_code == 200
    assert response.json()["answer"] == "Bạn cần đăng nhập."
    assert [s["title"] for s in response.json()["sources"]] == ["Đặt bàn"]
    monkeypatch.setattr(rag_service, "MAX_DISTANCE", -1)
    response = _client().post(
        "/api/assistant/guides", json={"question": "Không liên quan"}
    )
    assert response.json()["sources"] == []
    assert "Chưa có đủ thông tin" in response.json()["answer"]


def test_retrieval_fails_closed_and_validates_input(tmp_path, monkeypatch):
    monkeypatch.setenv("F9_RAG_INDEX_DIR", str(tmp_path))
    client = _client()
    assert (
        client.post("/api/assistant/guides", json={"question": "   "}).status_code
        == 422
    )
    assert (
        client.post("/api/assistant/guides", json={"question": "a" * 401}).status_code
        == 422
    )
    response = client.post("/api/assistant/guides", json={"question": "Đặt bàn"})
    assert response.status_code == 503
    assert str(tmp_path) not in response.text
