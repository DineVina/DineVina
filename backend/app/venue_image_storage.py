"""Validated venue cover uploads backed by a private S3-compatible bucket."""

import io
import os
import re
import uuid
import warnings
from functools import lru_cache

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from .auth import require_roles

router = APIRouter()
MAX_BYTES = 5 * 1024 * 1024
MAX_PIXELS = 20_000_000
KEY_PATTERN = re.compile(r"^[0-9a-f]{32}\.webp$")


def storage_error() -> HTTPException:
    return HTTPException(503, detail="Không thể kết nối kho ảnh. Vui lòng thử lại.")


@lru_cache(maxsize=1)
def storage_client():
    endpoint = os.getenv("VENUE_IMAGE_S3_ENDPOINT", "").strip()
    access_key = os.getenv("VENUE_IMAGE_S3_ACCESS_KEY", "").strip()
    secret_key = os.getenv("VENUE_IMAGE_S3_SECRET_KEY", "").strip()
    bucket = os.getenv("VENUE_IMAGE_S3_BUCKET", "").strip()
    if not all((endpoint, access_key, secret_key, bucket)):
        raise storage_error()
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name="us-east-1",
        config=Config(
            s3={"addressing_style": "path"},
            connect_timeout=3,
            read_timeout=10,
            retries={"max_attempts": 1},
        ),
    ), bucket


def normalize_image(data: bytes) -> bytes:
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as image:
                if (
                    image.format not in {"JPEG", "PNG", "WEBP"}
                    or image.width * image.height > MAX_PIXELS
                ):
                    raise ValueError("unsupported image")
                image.seek(0)
                image = ImageOps.exif_transpose(image)
                image.thumbnail((2400, 2400))
                output = io.BytesIO()
                image.convert("RGB").save(output, format="WEBP", quality=85, method=4)
                return output.getvalue()
    except (
        UnidentifiedImageError,
        OSError,
        ValueError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
    ) as exc:
        raise HTTPException(
            415, detail="Chọn ảnh JPG, PNG hoặc WebP hợp lệ, tối đa 20 megapixel."
        ) from exc


def save_image(data: bytes) -> str:
    normalized = normalize_image(data)
    client, bucket = storage_client()
    key = f"venue-covers/{uuid.uuid4().hex}.webp"
    try:
        client.put_object(
            Bucket=bucket, Key=key, Body=normalized, ContentType="image/webp"
        )
    except (BotoCoreError, ClientError) as exc:
        raise storage_error() from exc
    return key.rsplit("/", 1)[-1]


@router.post(
    "/api/partner/venue-cover-images",
    status_code=201,
    dependencies=[Depends(require_roles("partner_staff"))],
)
async def upload_venue_cover(request: Request):
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > MAX_BYTES:
            raise HTTPException(413, detail="Ảnh không được lớn hơn 5 MB.")
    if not data:
        raise HTTPException(400, detail="Vui lòng chọn ảnh.")
    filename = await run_in_threadpool(save_image, bytes(data))
    base = os.getenv("VENUE_IMAGE_PUBLIC_BASE_URL", "").strip().rstrip("/")
    return {"url": f"{base}/api/venue-cover-images/{filename}"}


def read_image(filename: str) -> bytes:
    client, bucket = storage_client()
    try:
        return client.get_object(Bucket=bucket, Key=f"venue-covers/{filename}")[
            "Body"
        ].read()
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") in {
            "NoSuchKey",
            "404",
            "NotFound",
        }:
            raise HTTPException(404, detail="Không tìm thấy ảnh.") from exc
        raise storage_error() from exc
    except BotoCoreError as exc:
        raise storage_error() from exc


@router.get("/api/venue-cover-images/{filename}")
async def get_venue_cover(filename: str):
    if not KEY_PATTERN.fullmatch(filename):
        raise HTTPException(404, detail="Không tìm thấy ảnh.")
    data = await run_in_threadpool(read_image, filename)
    return Response(
        data,
        media_type="image/webp",
        headers={
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )
