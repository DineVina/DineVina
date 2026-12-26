import io
from unittest.mock import patch

import pytest
from app import venue_image_storage as images
from app.main import app, ensure_db_seeded
from auth_helpers import bearer_headers
from botocore.exceptions import EndpointConnectionError
from fastapi.testclient import TestClient
from PIL import Image

client = TestClient(app)


class MemoryStorage:
    def __init__(self):
        self.objects = {}

    def put_object(self, *, Bucket, Key, Body, ContentType):
        assert Bucket == "test-covers"
        assert ContentType == "image/webp"
        self.objects[Key] = Body

    def get_object(self, *, Bucket, Key):
        return {"Body": io.BytesIO(self.objects[Key])}


@pytest.fixture(autouse=True)
def seed():
    ensure_db_seeded()


@pytest.fixture
def storage():
    fake = MemoryStorage()
    with patch.object(images, "storage_client", return_value=(fake, "test-covers")):
        yield fake


def image_bytes(fmt="PNG"):
    out = io.BytesIO()
    Image.new("RGB", (32, 16), "red").save(out, format=fmt)
    return out.getvalue()


def headers(role="partner_staff"):
    return bearer_headers("image-test-user", role, [])


def test_partner_upload_and_public_read(storage):
    res = client.post(
        "/api/partner/venue-cover-images", content=image_bytes(), headers=headers()
    )
    assert res.status_code == 201
    url = res.json()["url"]
    assert url.startswith("/api/venue-cover-images/")
    assert len(storage.objects) == 1
    result = client.get(url)
    assert result.status_code == 200
    assert result.headers["content-type"] == "image/webp"
    assert result.headers["x-content-type-options"] == "nosniff"
    with Image.open(io.BytesIO(result.content)) as saved:
        assert saved.format == "WEBP"
        assert saved.size == (32, 16)


def test_upload_requires_partner_and_valid_image(storage):
    url = "/api/partner/venue-cover-images"
    assert client.post(url, content=image_bytes()).status_code == 401
    assert (
        client.post(url, content=image_bytes(), headers=headers("customer")).status_code
        == 403
    )
    assert client.post(url, content=b"", headers=headers()).status_code == 400
    assert (
        client.post(url, content=b"not an image", headers=headers()).status_code == 415
    )
    assert (
        client.post(
            url, content=b"x" * (images.MAX_BYTES + 1), headers=headers()
        ).status_code
        == 413
    )
    assert not storage.objects


def test_storage_failure_is_reported_without_leaking_details(storage):
    with patch.object(
        storage,
        "put_object",
        side_effect=EndpointConnectionError(endpoint_url="http://private"),
    ):
        res = client.post(
            "/api/partner/venue-cover-images", content=image_bytes(), headers=headers()
        )
    assert res.status_code == 503
    assert "private" not in res.text
    assert client.get("/api/venue-cover-images/not-valid.webp").status_code == 404


def test_real_rustfs_round_trip_when_configured(monkeypatch):
    import os
    import uuid

    endpoint = os.getenv("TEST_RUSTFS_ENDPOINT")
    if not endpoint:
        pytest.skip("Set TEST_RUSTFS_ENDPOINT to a disposable local RustFS instance")
    assert endpoint.startswith("http://127.0.0.1:")
    bucket = "test-covers-" + uuid.uuid4().hex[:12]
    monkeypatch.setenv("VENUE_IMAGE_S3_ENDPOINT", endpoint)
    monkeypatch.setenv("VENUE_IMAGE_S3_ACCESS_KEY", "localtestaccess")
    monkeypatch.setenv("VENUE_IMAGE_S3_SECRET_KEY", "localtestsecret123456789")
    monkeypatch.setenv("VENUE_IMAGE_S3_BUCKET", bucket)
    images.storage_client.cache_clear()
    s3, _ = images.storage_client()
    s3.create_bucket(Bucket=bucket)
    try:
        name = images.save_image(image_bytes())
        with Image.open(io.BytesIO(images.read_image(name))) as image:
            assert image.format == "WEBP"
        s3.delete_object(Bucket=bucket, Key=f"venue-covers/{name}")
    finally:
        s3.delete_bucket(Bucket=bucket)
        images.storage_client.cache_clear()


def test_upload_returns_configured_public_origin(storage, monkeypatch):
    monkeypatch.setenv("VENUE_IMAGE_PUBLIC_BASE_URL", "https://dinevina.example/")
    response = client.post(
        "/api/partner/venue-cover-images", content=image_bytes(), headers=headers()
    )
    assert response.status_code == 201
    assert response.json()["url"].startswith(
        "https://dinevina.example/api/venue-cover-images/"
    )


def test_rejects_images_over_pixel_limit(storage, monkeypatch):
    monkeypatch.setattr(images, "MAX_PIXELS", 100)
    response = client.post(
        "/api/partner/venue-cover-images", content=image_bytes(), headers=headers()
    )
    assert response.status_code == 415
    assert not storage.objects
