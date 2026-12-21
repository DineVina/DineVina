#!/usr/bin/env python3
"""Build a LanceDB snapshot from an approved, redistribution-cleared venue export."""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import re
from pathlib import Path

import lancedb

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location(
    "rag_builder", ROOT / "scripts/build-rag-index.py"
)
assert spec and spec.loader
rag_builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rag_builder)


def venue_text(venue: dict) -> str:
    parts = [
        f"Nhà hàng: {venue['name']}",
        f"Khu vực: {venue['district']}, {venue['city']}",
        f"Ẩm thực: {venue['cuisine']}",
    ]
    if venue.get("tagline"):
        parts.append(f"Giới thiệu: {venue['tagline']}")
    if venue.get("description"):
        parts.append(f"Mô tả: {venue['description']}")
    if venue.get("amenities"):
        parts.append("Tiện ích: " + ", ".join(venue["amenities"]))
    if venue.get("dishes"):
        parts.append("Món ăn: " + ", ".join(d["name"] for d in venue["dishes"]))
    return "\n".join(parts)


def build(snapshot: Path, output: Path) -> None:
    venues = [
        json.loads(line)
        for line in snapshot.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    if not venues or any(v.get("status") != "approved" for v in venues):
        raise ValueError("Snapshot must contain only approved venues")
    if output.exists() and any(output.iterdir()):
        raise ValueError("Output directory must be empty")
    output.mkdir(parents=True, exist_ok=True)
    raw = output / "raw"
    raw.mkdir()
    rows = []
    for venue in venues:
        venue_id = venue["id"]
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", venue_id):
            raise ValueError("Invalid venue ID")
        content = venue_text(venue)
        count = rag_builder.call_gemini(
            "countTokens", {"contents": [{"parts": [{"text": content}]}]}
        )["totalTokens"]
        if count > rag_builder.MAX_TOKENS:
            raise ValueError(
                f"Venue {venue_id} exceeds 350 tokens; split source before indexing"
            )
        response = rag_builder.call_gemini(
            "embedContent",
            {
                "model": f"models/{rag_builder.MODEL}",
                "content": {"parts": [{"text": content}]},
                "taskType": "RETRIEVAL_DOCUMENT",
                "outputDimensionality": rag_builder.DIMENSIONS,
            },
        )
        vector = response["embedding"]["values"]
        if len(vector) != rag_builder.DIMENSIONS:
            raise ValueError("Unexpected vector dimensions")
        (raw / f"{venue_id}.json").write_text(
            json.dumps(venue, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        rows.append(
            {
                "id": venue_id,
                "venue_id": venue_id,
                "title": venue["name"],
                "text": content,
                "source_path": f"venues/raw/{venue_id}.json",
                "is_sample": venue["is_sample"],
                "sample_label": venue["sample_label"],
                "sha256": hashlib.sha256(content.encode()).hexdigest(),
                "token_count": count,
                "vector": vector,
            }
        )
    embedded = output / "embedded"
    embedded.mkdir()
    lancedb.connect(str(embedded / "lancedb")).create_table("venue_catalog", data=rows)
    (embedded / "embeddings.jsonl").write_text(
        "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows),
        encoding="utf-8",
    )
    (embedded / "manifest.json").write_text(
        json.dumps(
            {
                "model": rag_builder.MODEL,
                "dimensions": rag_builder.DIMENSIONS,
                "chunk_max_tokens": rag_builder.MAX_TOKENS,
                "chunk_overlap_tokens": rag_builder.OVERLAP,
                "chunking": "one short venue per chunk",
                "count": len(rows),
                "source_scope": "approved venue snapshot; verify live state before use",
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(
        f"Built {len(rows)} venue embeddings; max tokens: {max(r['token_count'] for r in rows)}"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    build(args.snapshot, args.output)
