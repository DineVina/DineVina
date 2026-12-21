#!/usr/bin/env python3
"""Build a resumable, token-validated Gemini/LanceDB venue catalog."""

from __future__ import annotations

import argparse
import gzip
import hashlib
import importlib.util
import json
import math
import os
import random
import shutil
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import lancedb

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location(
    "venue_builder", ROOT / "scripts/build-venue-index.py"
)
assert spec and spec.loader
venue_builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(venue_builder)
MODEL = "gemini-embedding-001"
DIMENSIONS = 768
GROUP = 50
BATCH = 50
MAX_VENUES = 50


def gemini(method: str, payload: dict) -> dict:
    key = (
        os.getenv("GEMINI_API_KEY", "").strip()
        or os.getenv("F9_LLM_API_KEY", "").strip()
    )
    if not key:
        raise RuntimeError("Gemini API key not configured")
    request = Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:{method}",
        data=json.dumps(payload).encode(),
        method="POST",
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
    )
    for attempt in range(7):
        try:
            with urlopen(request, timeout=45) as response:
                return json.load(response)
        except HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504) or attempt == 6:
                raise RuntimeError(f"Gemini {method} HTTP {exc.code}") from None
        except (URLError, TimeoutError, OSError):
            if attempt == 6:
                raise RuntimeError(f"Gemini {method} unavailable") from None
        time.sleep(min(30, 2**attempt) + random.random())
    raise RuntimeError("Gemini retry limit reached")


def count_text(text: str) -> int:
    count = gemini("countTokens", {"contents": [{"parts": [{"text": text}]}]})[
        "totalTokens"
    ]
    if not isinstance(count, int) or count > 350:
        raise ValueError(
            "Venue text exceeds 350 tokens; split and recheck before indexing"
        )
    return count


def embed_batch(items: list[dict]) -> list[list[float]]:
    requests = [
        {
            "model": f"models/{MODEL}",
            "content": {"parts": [{"text": item["text"]}]},
            "taskType": "RETRIEVAL_DOCUMENT",
            "outputDimensionality": DIMENSIONS,
        }
        for item in items
    ]
    result = gemini("batchEmbedContents", {"requests": requests})["embeddings"]
    if len(result) != len(items):
        raise ValueError("Embedding batch returned an unexpected number of vectors")
    vectors = [item["values"] for item in result]
    if any(
        len(v) != DIMENSIONS
        or not all(isinstance(x, (int, float)) and math.isfinite(x) for x in v)
        for v in vectors
    ):
        raise ValueError("Invalid embedding vector")
    return vectors


def build(snapshot: Path, output: Path, interval: float = 60.0) -> None:
    source_hash = hashlib.sha256(snapshot.read_bytes()).hexdigest()
    venues = [
        json.loads(line)
        for line in snapshot.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    if not venues or any(v.get("status") != "approved" for v in venues):
        raise ValueError("Snapshot must contain only approved venues")
    if len(venues) > MAX_VENUES:
        raise ValueError("Select at most 50 venues before building the catalog")
    ids = [v["id"] for v in venues]
    if len(ids) != len(set(ids)):
        raise ValueError("Snapshot has duplicate venue IDs")
    output.mkdir(parents=True, exist_ok=True)
    state_path = output / "checkpoint.json"
    state = (
        json.loads(state_path.read_text())
        if state_path.exists()
        else {"source_sha256": source_hash, "next": 0}
    )
    if state["source_sha256"] != source_hash:
        raise ValueError("Snapshot differs from checkpoint")
    db = lancedb.connect(str(output / "embedded/lancedb"))
    table = db.open_table("venue_catalog") if db.table_exists(["venue_catalog"]) else None
    offset = state["next"]
    if (table.count_rows() if table else 0) != offset:
        raise ValueError("Checkpoint and index disagree; inspect before resuming")
    for start in range(offset, len(venues), GROUP):
        group = venues[start : start + GROUP]
        texts = [venue_builder.venue_text(v) for v in group]
        with ThreadPoolExecutor(max_workers=20) as pool:
            counts = list(pool.map(count_text, texts))
        records = [
            {
                "id": v["id"],
                "venue_id": v["id"],
                "title": v["name"],
                "text": text,
                "source_path": "venues/catalog/raw/venues.jsonl.gz",
                "is_sample": v["is_sample"],
                "sample_label": v["sample_label"],
                "sha256": hashlib.sha256(text.encode()).hexdigest(),
                "token_count": count,
            }
            for v, text, count in zip(group, texts, counts, strict=True)
        ]
        batches = [records[i : i + BATCH] for i in range(0, len(records), BATCH)]
        with ThreadPoolExecutor(max_workers=1) as pool:
            vector_batches = list(pool.map(embed_batch, batches))
        for items, vectors in zip(batches, vector_batches, strict=True):
            for item, vector in zip(items, vectors, strict=True):
                item["vector"] = vector
        if table is None:
            table = db.create_table("venue_catalog", data=records)
        else:
            table.add(records)
        state["next"] = start + len(group)
        temp_state = state_path.with_suffix(".tmp")
        temp_state.write_text(json.dumps(state), encoding="utf-8")
        temp_state.replace(state_path)
        print(f"Indexed {state['next']}/{len(venues)} venues", flush=True)
        if state["next"] < len(venues):
            time.sleep(interval)
    assert table is not None
    indexed_ids = [
        row["id"] for row in table.search().select(["id"]).limit(len(ids) + 1).to_list()
    ]
    if len(indexed_ids) != len(ids) or set(indexed_ids) != set(ids):
        raise ValueError("Completed index IDs do not match the snapshot")
    raw = output / "raw"
    raw.mkdir(exist_ok=True)
    with (
        snapshot.open("rb") as source,
        gzip.open(raw / "venues.jsonl.gz", "wb") as target,
    ):
        shutil.copyfileobj(source, target)
    (output / "embedded/manifest.json").write_text(
        json.dumps(
            {
                "model": MODEL,
                "dimensions": DIMENSIONS,
                "chunk_max_tokens": 350,
                "chunk_overlap_tokens": 50,
                "chunking": "one short venue per chunk",
                "count": len(venues),
                "source_sha256": source_hash,
                "source_scope": "approved snapshot; revalidate live data before display",
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"Completed {len(venues)} venues", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--interval", type=float, default=60.0)
    args = parser.parse_args()
    if args.interval < 0:
        parser.error("--interval must not be negative")
    build(args.snapshot, args.output, args.interval)
