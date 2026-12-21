import importlib.util
import json
from pathlib import Path

import lancedb
import pytest

spec = importlib.util.spec_from_file_location(
    "venue_catalog_builder",
    Path(__file__).resolve().parents[2] / "scripts/build-venue-catalog.py",
)
assert spec and spec.loader
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


def _venue(venue_id="example", status="approved"):
    return {
        "id": venue_id,
        "name": "Quán mẫu",
        "district": "Quận 1",
        "city": "TP.HCM",
        "cuisine": "Việt",
        "status": status,
        "is_sample": True,
        "sample_label": "Demo",
        "dishes": [{"name": "Món mẫu"}],
    }


def test_catalog_build_is_resumable_and_records_provenance(tmp_path, monkeypatch):
    source = tmp_path / "source.jsonl"
    source.write_text(json.dumps(_venue(), ensure_ascii=False) + "\n")

    def fake(method, payload):
        if method == "countTokens":
            return {"totalTokens": 15}
        return {"embeddings": [{"values": [0.1] * 768} for _ in payload["requests"]]}

    monkeypatch.setattr(builder, "gemini", fake)
    output = tmp_path / "output"
    builder.build(source, output)
    builder.build(source, output)
    table = lancedb.connect(str(output / "embedded/lancedb")).open_table(
        "venue_catalog"
    )
    row = table.to_arrow().to_pylist()[0]
    assert table.count_rows() == 1
    assert row["id"] == "example" and row["is_sample"] and row["token_count"] == 15
    assert (output / "raw/venues.jsonl.gz").is_file()
    assert json.loads((output / "embedded/manifest.json").read_text())["count"] == 1


def test_catalog_rejects_unapproved_or_oversized(tmp_path, monkeypatch):
    source = tmp_path / "source.jsonl"
    source.write_text(json.dumps(_venue(status="pending")) + "\n")
    with pytest.raises(ValueError, match="approved"):
        builder.build(source, tmp_path / "output")
    monkeypatch.setattr(builder, "gemini", lambda *_: {"totalTokens": 351})
    with pytest.raises(ValueError, match="350"):
        builder.count_text("x")


def test_catalog_rejects_more_than_fifty_venues(tmp_path):
    source = tmp_path / "source.jsonl"
    source.write_text("".join(json.dumps(_venue(str(i))) + "\n" for i in range(51)))
    with pytest.raises(ValueError, match="at most 50"):
        builder.build(source, tmp_path / "output")
