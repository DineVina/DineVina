#!/usr/bin/env python3
"""Build a Gemini/LanceDB index from the public frontend guides."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import lancedb

ROOT = Path(__file__).resolve().parent.parent
MODEL = "gemini-embedding-001"
DIMENSIONS = 768
MAX_TOKENS = 350
OVERLAP = 50


def call_gemini(method: str, payload: dict) -> dict:
    key = os.getenv("GEMINI_API_KEY") or os.getenv("F9_LLM_API_KEY")
    if not key:
        raise RuntimeError("Set GEMINI_API_KEY or F9_LLM_API_KEY")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:{method}"
    req = Request(
        url,
        data=json.dumps(payload).encode(),
        method="POST",
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": key,
        },
    )
    try:
        with urlopen(req, timeout=30) as response:
            return json.load(response)
    except HTTPError as exc:
        raise RuntimeError(f"Gemini {method} failed: HTTP {exc.code}") from None
    except (URLError, TimeoutError):
        raise RuntimeError(f"Gemini {method} unavailable") from None


def build(output: Path, source_dir: Path) -> None:
    files = sorted(source_dir.glob("*.md"))
    if not files:
        raise RuntimeError("No frontend guides found")
    if output.exists() and any(output.iterdir()):
        raise RuntimeError("Output directory must be empty")
    output.mkdir(parents=True, exist_ok=True)
    rows = []
    for file in files:
        content = file.read_text(encoding="utf-8").strip()
        tokens = call_gemini(
            "countTokens", {"contents": [{"parts": [{"text": content}]}]}
        )["totalTokens"]
        if tokens > MAX_TOKENS:
            raise RuntimeError(
                f"{file.name}: {tokens} tokens exceeds {MAX_TOKENS}; split at a section boundary"
            )
        result = call_gemini(
            "embedContent",
            {
                "model": f"models/{MODEL}",
                "content": {"parts": [{"text": content}]},
                "taskType": "RETRIEVAL_DOCUMENT",
                "outputDimensionality": DIMENSIONS,
            },
        )
        vector = result["embedding"]["values"]
        if len(vector) != DIMENSIONS:
            raise RuntimeError("Embedding dimension mismatch")
        rows.append(
            {
                "id": file.stem,
                "title": content.splitlines()[0].lstrip("# "),
                "text": content,
                "source_path": f"raw/{file.name}",
                "url": "/gioi-thieu" if file.stem == "gioi-thieu" else "/",
                "sha256": hashlib.sha256(content.encode()).hexdigest(),
                "token_count": tokens,
                "vector": vector,
            }
        )
    db = lancedb.connect(str(output / "lancedb"))
    db.create_table("frontend_guides", data=rows)
    (output / "embeddings.jsonl").write_text(
        "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
        encoding="utf-8",
    )
    (output / "manifest.json").write_text(
        json.dumps(
            {
                "model": MODEL,
                "dimensions": DIMENSIONS,
                "chunk_max_tokens": MAX_TOKENS,
                "chunk_overlap_tokens": OVERLAP,
                "chunking": "one short guide per chunk",
                "count": len(rows),
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(
        f"Built {len(rows)} embeddings; max tokens: {max(r['token_count'] for r in rows)}"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--source-dir", type=Path, default=ROOT / "rag/frontend-guides")
    args = parser.parse_args()
    build(args.output, args.source_dir)
