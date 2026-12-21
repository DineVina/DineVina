import os
from urllib.parse import urlparse

from fastapi import Request
from fastapi.responses import JSONResponse

DEFAULT_CORS_ORIGINS = (
    "https://dinevina.duckdns.org",
    "https://dinevina-demo.duckdns.org",
    "https://dinevina-partner.duckdns.org",
    "https://dinevina-admin.duckdns.org",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost:5175",
    "http://127.0.0.1:5175",
)

DEFAULT_WEB_ORIGINS = (
    "https://dinevina.duckdns.org",
    "https://dinevina-demo.duckdns.org",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
)

DEFAULT_PARTNER_ORIGINS = (
    "https://dinevina-partner.duckdns.org",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
)

DEFAULT_ADMIN_ORIGINS = (
    "https://dinevina-admin.duckdns.org",
    "http://localhost:5175",
    "http://127.0.0.1:5175",
)

PORTAL_ALLOWED_ROLES: dict[str, frozenset[str]] = {
    "web": frozenset({"customer"}),
    "partner": frozenset({"partner_staff"}),
    "admin": frozenset({"administrator"}),
}


def _parse_csv_origins(env_var: str, defaults: tuple[str, ...]) -> list[str]:
    raw = os.getenv(env_var, "").strip()
    if not raw:
        return list(defaults)
    return [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]


def get_cors_allow_origins() -> list[str]:
    return _parse_csv_origins("CORS_ALLOW_ORIGINS", DEFAULT_CORS_ORIGINS)


def get_cors_allow_origin_regex() -> str | None:
    raw = os.getenv("CORS_ALLOW_ORIGIN_REGEX", "").strip()
    return raw or None


def normalize_origin(raw_origin: str | None) -> str | None:
    if not raw_origin:
        return None
    parsed = urlparse(raw_origin.strip())
    if not parsed.scheme or not parsed.netloc:
        return None
    return f"{parsed.scheme.lower()}://{parsed.netloc.lower()}"


def classify_portal_origin(raw_origin: str | None) -> str | None:
    origin = normalize_origin(raw_origin)
    if not origin:
        return None
    if origin in set(_parse_csv_origins("WEB_PORTAL_ORIGINS", DEFAULT_WEB_ORIGINS)):
        return "web"
    if origin in set(_parse_csv_origins("PARTNER_PORTAL_ORIGINS", DEFAULT_PARTNER_ORIGINS)):
        return "partner"
    if origin in set(_parse_csv_origins("ADMIN_PORTAL_ORIGINS", DEFAULT_ADMIN_ORIGINS)):
        return "admin"
    return None


def portal_boundary_enabled() -> bool:
    return os.getenv("ENFORCE_PORTAL_ORIGIN_BOUNDARY", "true").strip().lower() == "true"


def is_path_allowed_for_portal(portal: str, path: str) -> bool:
    if portal == "web":
        return not path.startswith(("/api/partner", "/api/admin"))
    if portal == "partner":
        return not path.startswith(("/api/admin", "/api/reservations"))
    if portal == "admin":
        return not path.startswith(("/api/partner", "/api/reservations"))
    return True


def is_role_allowed_for_portal(portal: str, role: str) -> bool:
    allowed = PORTAL_ALLOWED_ROLES.get(portal)
    return allowed is None or role in allowed


async def portal_origin_middleware(request: Request, call_next):
    if request.method != "OPTIONS" and portal_boundary_enabled():
        portal = classify_portal_origin(request.headers.get("origin"))
        if portal and not is_path_allowed_for_portal(portal, request.url.path):
            return JSONResponse(
                status_code=403,
                content={
                    "detail": {
                        "code": "FORBIDDEN_PORTAL_ORIGIN",
                        "message": f"Origin for portal '{portal}' cannot access '{request.url.path}'.",
                    }
                },
            )
    return await call_next(request)
