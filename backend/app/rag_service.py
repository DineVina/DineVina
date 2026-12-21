"""Retrieve public frontend guides using a pinned Gemini embedding model."""

from __future__ import annotations

import json
import logging
import math
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import lancedb
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator

router = APIRouter()
logger = logging.getLogger(__name__)
MODEL = "gemini-embedding-001"
DIMENSIONS = 768
MAX_DISTANCE = 0.35


class RagQuestion(BaseModel):
    question: str = Field(min_length=1, max_length=400)

    @field_validator("question")
    @classmethod
    def nonempty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Vui lòng nhập câu hỏi.")
        return cleaned


def query_vector(question: str) -> list[float]:
    key = (
        os.getenv("GEMINI_API_KEY", "").strip()
        or os.getenv("F9_LLM_API_KEY", "").strip()
    )
    if not key:
        raise RuntimeError("embedding provider unavailable")
    body = {
        "model": f"models/{MODEL}",
        "content": {"parts": [{"text": question}]},
        "taskType": "RETRIEVAL_QUERY",
        "outputDimensionality": DIMENSIONS,
    }
    request = Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:embedContent",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
        method="POST",
    )
    try:
        with urlopen(request, timeout=5) as response:
            vector = json.load(response)["embedding"]["values"]
    except (HTTPError, URLError, TimeoutError, KeyError, ValueError, OSError):
        raise RuntimeError("embedding provider unavailable") from None
    if len(vector) != DIMENSIONS or not all(
        isinstance(v, (float, int)) and math.isfinite(v) for v in vector
    ):
        raise RuntimeError("invalid embedding")
    return vector


def retrieve(question: str) -> list[dict]:
    root = Path(os.getenv("F9_RAG_INDEX_DIR", "/app/rag-index"))
    manifest = json.loads((root / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("model") != MODEL or manifest.get("dimensions") != DIMENSIONS:
        raise RuntimeError("incompatible index")
    vector = query_vector(question)
    table = lancedb.connect(str(root / "lancedb")).open_table("frontend_guides")
    matches = table.search(vector).distance_type("cosine").limit(3).to_list()
    result = []
    for match in matches:
        if match["_distance"] > MAX_DISTANCE or match.get("url") not in {
            "/",
            "/gioi-thieu",
        }:
            continue
        result.append(
            {"title": match["title"], "text": match["text"], "url": match["url"]}
        )
    return result


@router.post("/api/assistant/guides")
def answer_guide_question(payload: RagQuestion) -> dict:
    try:
        sources = retrieve(payload.question)
    except Exception:  # noqa: BLE001 -- keep provider and index failures private
        logger.warning("Frontend guide retrieval unavailable")
        raise HTTPException(
            status_code=503, detail="Tra cứu hướng dẫn tạm thời không khả dụng."
        ) from None
    return {
        "sources": sources,
        "answer": sources[0]["text"]
        if sources
        else "Chưa có đủ thông tin để trả lời câu hỏi này.",
    }
