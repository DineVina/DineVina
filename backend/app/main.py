import asyncio
import json
import os
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager, suppress
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import Text, cast, func, or_, select
from sqlalchemy.orm import Session, joinedload

from .auth import (
    SESSION_COOKIE_NAME,
    ActorContext,
    get_current_actor,
    issue_session_token,
    require_roles,
)
from .auth_service import (
    DEFAULT_SESSION_TTL_SECONDS,
    REMEMBER_SESSION_TTL_SECONDS,
    authenticate_user,
    get_user_venue_ids,
    register_customer,
    register_partner,
    request_password_reset,
    reset_password_with_token,
    update_user_profile,
)
from .availability_service import (
    calculate_public_availability,
    cancel_blocked_slot,
    create_blocked_slot,
    ensure_partner_access,
    get_or_create_settings,
    get_partner_dashboard,
    get_venue_or_404,
    list_blocked_slots,
    save_availability_settings,
    serialize_settings,
)
from .cache import get_filter_options_cache, set_filter_options_cache
from .constants import (
    DEFAULT_PAGE_SIZE,
    MAX_PAGE_SIZE,
    MAX_RESERVATION_PARTY_SIZE,
)
from .database import Base, SessionLocal, engine, get_db
from .email_verification import issue_verification, resend_verification, verify_email
from .event_service import router as event_router
from .filter_taxonomy import (
    amenity_matches,
    build_amenity_options,
    build_cuisine_options,
    build_district_options,
    cuisine_matches,
    district_matches,
    district_query_aliases,
)
from .menu_service import (
    create_partner_dish,
    delete_partner_dish,
    list_partner_menu,
    update_partner_dish,
)
from .models import DishModel, UserModel, VenueModel
from .onboarding_service import (
    admin_approve_venue,
    admin_get_venue,
    admin_list_venues,
    admin_return_venue,
    admin_suspend_venue,
    create_partner_venue_draft,
    get_partner_venue_detail,
    list_partner_venues,
    submit_partner_venue,
    update_partner_venue_draft,
)
from .promotions_service import (
    admin_approve_promotion,
    admin_get_promotion,
    admin_list_promotions,
    admin_reject_promotion,
    admin_suspend_promotion,
    create_partner_promotion_draft,
    get_active_public_promotions_by_venue,
    list_partner_promotions,
    list_public_promotions,
    submit_partner_promotion,
    update_partner_promotion,
    withdraw_partner_promotion,
)
from .rag_service import router as rag_router
from .recommendation_service import get_recommendation_options, recommend_venues
from .reservation_expiry_sweeper import run_expiry_sweeper
from .reservations_service import (
    admin_get_reservation,
    admin_search_reservations,
    cancel_by_customer,
    create_reservation,
    get_customer_reservation,
    list_customer_reservations,
    list_partner_reservations,
    partner_cancel,
    partner_check_in,
    partner_confirm,
    partner_decline,
    partner_no_show,
)
from .schemas import (
    AdminPromotionListResponse,
    AdminVenueListResponse,
    AppliedFiltersOut,
    AuthSessionOut,
    AvailabilitySettingsOut,
    AvailabilitySettingsUpdateIn,
    BlockedSlotCreateIn,
    BlockedSlotOut,
    CustomerCancelIn,
    DishCreateIn,
    DishOut,
    DishUpdateIn,
    FilterOptionItemOut,
    FilterOptionsOut,
    ForgotPasswordIn,
    LoginIn,
    MenuCategoryOut,
    PartnerCancelIn,
    PartnerDashboardOut,
    PartnerDishOut,
    PartnerMenuOut,
    PartnerPromotionListResponse,
    PartnerVenueListResponse,
    PromotionApproveIn,
    PromotionRejectIn,
    PromotionSubmitIn,
    PromotionSuspendIn,
    PromotionUpdateIn,
    PromotionWithdrawIn,
    PromotionWriteIn,
    PublicPromotionListResponse,
    PublicPromotionOut,
    RecommendationOptionsOut,
    RecommendationRequestIn,
    RecommendationResponseOut,
    RegisterCustomerIn,
    RegisterPartnerIn,
    RegisterPartnerOut,
    ReservationCreateIn,
    ReservationListResponse,
    ReservationNoShowIn,
    ReservationOut,
    ReservationReasonIn,
    ResetPasswordIn,
    ResetPasswordOut,
    StaffPromotionOut,
    StaffVenueOut,
    TimeSlotInfo,
    UserProfileOut,
    UserProfileUpdateIn,
    VenueApproveIn,
    VenueAvailabilityOut,
    VenueDetailOut,
    VenueListResponse,
    VenueReturnIn,
    VenueSubmitIn,
    VenueSummaryOut,
    VenueSuspendIn,
    VenueUpdateIn,
    VenueWriteIn,
    VerifyEmailIn,
)
from .security import (
    classify_portal_origin,
    get_cors_allow_origin_regex,
    get_cors_allow_origins,
    portal_boundary_enabled,
    portal_origin_middleware,
)
from .seed import (
    seed_f1_accounts,
    seed_f2_onboarding,
    seed_f3_database,
    seed_f5_database,
    seed_f7_availability_dashboard,
    seed_f8_promotions,
)
from .venue_image_storage import router as venue_image_router

_DB_INITIALIZED = False
_DB_DEPENDENCY = Depends(get_db)
_ANY_ACTOR = Depends(get_current_actor)
_CUSTOMER_ACTOR = Depends(require_roles("customer"))
_PARTNER_ACTOR = Depends(require_roles("partner_staff"))
_ADMIN_ACTOR = Depends(require_roles("administrator"))
_PARTNER_DEPENDENCY = Depends(require_roles("partner_staff"))
_PARTNER_WRITE_DEPENDENCY = Depends(require_roles("partner_staff"))


def ensure_db_seeded() -> None:
    global _DB_INITIALIZED
    if _DB_INITIALIZED:
        return
    if os.getenv("AUTO_CREATE_SCHEMA", "true").lower() == "true":
        Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        seed_f3_database(session, force_refresh=False)
        seed_f1_accounts(session)
        seed_f2_onboarding(session, force_refresh=False)
        seed_f5_database(session, force_refresh=False)
        seed_f7_availability_dashboard(session, force_refresh=False)
        seed_f8_promotions(session, force_refresh=False)
    _DB_INITIALIZED = True


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    ensure_db_seeded()
    sweeper = asyncio.create_task(run_expiry_sweeper())
    try:
        yield
    finally:
        sweeper.cancel()
        with suppress(asyncio.CancelledError):
            await sweeper


app = FastAPI(
    title="DineVina API",
    version="0.2.0",
    description=(
        "DineVina Backend API — PA3 Functional Group F3 "
        "(Restaurant Discovery and Venue Details)"
    ),
    lifespan=lifespan,
)

app.middleware("http")(portal_origin_middleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_allow_origins(),
    allow_origin_regex=get_cors_allow_origin_regex(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "Idempotency-Key",
    ],
)

app.include_router(event_router)
app.include_router(rag_router)
app.include_router(venue_image_router)


def _build_venue_summary(
    venue: VenueModel,
    active_promotions: list[PublicPromotionOut] | None = None,
) -> VenueSummaryOut:
    venue_any: Any = venue
    dishes_list: list[Any] = [
        d for d in (venue_any.dishes or []) if getattr(d, "deleted_at", None) is None
    ]
    signature_names = [
        str(d.name) for d in dishes_list if d.is_signature and d.is_available
    ]
    if not signature_names:
        signature_names = [str(d.name) for d in dishes_list if d.is_available][:3]

    promos = list(active_promotions or [])
    deal_promos = [p for p in promos if p.kind == "promotion"]
    has_deal = len(deal_promos) > 0
    max_discount_percent = max(
        (p.discount_value for p in deal_promos if p.discount_type == "percent"),
        default=0,
    )
    best_percent_promo = max(
        (
            p
            for p in deal_promos
            if p.discount_type == "percent" and p.discount_label
        ),
        key=lambda p: p.discount_value,
        default=None,
    )
    deal_label = (
        best_percent_promo.discount_label
        if best_percent_promo is not None
        else next((p.discount_label for p in deal_promos if p.discount_label), "")
    )

    base_summary = VenueSummaryOut.model_validate(venue)
    return base_summary.model_copy(
        update={
            "amenities": list(base_summary.amenities or []),
            "signature_dishes_preview": signature_names[:4],
            "active_promotions": promos,
            "has_deal": has_deal,
            "deal_label": deal_label,
            "max_discount_percent": max_discount_percent,
        }
    )


def _compute_filter_options(
    db: Session, *, exclude_demo: bool = False
) -> FilterOptionsOut:
    """
    Computes aggregated filter options from all approved venues.
    Results are cached in-memory for 180 seconds (3 minutes) to reduce database load.
    """
    # Cache key includes exclude_demo flag
    engine_key = id(db.get_bind())
    cache_key = (engine_key, exclude_demo)
    
    cached = get_filter_options_cache(cache_key)
    if cached is not None:
        return cached.model_copy(deep=True)

    # Group by a text representation so both PostgreSQL JSON and SQLite work.
    amenities_text = cast(VenueModel.amenities, Text)
    query = db.query(
        VenueModel.district,
        VenueModel.cuisine,
        amenities_text.label("amenities_json"),
        func.min(VenueModel.min_budget_vnd).label("min_budget_vnd"),
        func.max(VenueModel.max_budget_vnd).label("max_budget_vnd"),
        func.max(VenueModel.max_capacity).label("max_capacity"),
        func.count().label("venue_count"),
    ).filter(VenueModel.status == "approved").group_by(
        VenueModel.district, VenueModel.cuisine, amenities_text,
    )
    if exclude_demo:
        query = query.filter(VenueModel.sample_label != "F5 branch selection demo")
    approved_venues = query.all()
    if not approved_venues:
        return FilterOptionsOut(
            districts=[],
            cuisines=[],
            amenities=[],
            district_options=[],
            cuisine_options=[],
            amenity_options=[],
            min_budget_vnd=0,
            max_budget_vnd=0,
            max_capacity=0,
            total_approved_venues=0,
        )

    districts = list(dict.fromkeys(row.district for row in approved_venues if row.district))
    cuisines = list(dict.fromkeys(row.cuisine for row in approved_venues if row.cuisine))
    amenities_values = dict.fromkeys(row.amenities_json for row in approved_venues)
    raw_amenities = list(dict.fromkeys(
        item for value in amenities_values for item in (json.loads(value or "null") or []) if item
    ))
    district_options = [
        FilterOptionItemOut.model_validate(item)
        for item in build_district_options(districts)
    ]
    cuisine_options = [
        FilterOptionItemOut.model_validate(item)
        for item in build_cuisine_options(cuisines)
    ]
    amenity_options = [
        FilterOptionItemOut.model_validate(item)
        for item in build_amenity_options(raw_amenities)
    ]

    min_budget_val = min(row.min_budget_vnd for row in approved_venues)
    max_budget_val = max(row.max_budget_vnd for row in approved_venues)
    max_cap_val = max(row.max_capacity for row in approved_venues)

    result = FilterOptionsOut(
        districts=[opt.label_vi for opt in district_options],
        cuisines=[opt.label_vi for opt in cuisine_options],
        amenities=[opt.label_vi for opt in amenity_options],
        district_options=district_options,
        cuisine_options=cuisine_options,
        amenity_options=amenity_options,
        min_budget_vnd=min_budget_val,
        max_budget_vnd=max_budget_val,
        max_capacity=max_cap_val,
        total_approved_venues=sum(row.venue_count for row in approved_venues),
    )
    set_filter_options_cache(cache_key, result)
    return result


@app.get("/api/health")
def health() -> dict[str, str]:
    ensure_db_seeded()
    return {"status": "ok"}


def _set_session_cookie(
    request: Request, response: Response, token: str, max_age: int
) -> None:
    is_https = (
        request.headers.get("x-forwarded-proto", "").lower() == "https"
        or request.url.scheme == "https"
    )
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=is_https,
        samesite="lax",
        max_age=max_age,
        path="/",
    )


def _issue_user_session(
    request: Request,
    response: Response,
    user: UserModel,
    venue_ids: list[str],
    remember: bool = False,
) -> AuthSessionOut:
    ttl = REMEMBER_SESSION_TTL_SECONDS if remember else DEFAULT_SESSION_TTL_SECONDS
    token, expires_at = issue_session_token(
        user.id,
        user.role,
        venue_ids,
        ttl_seconds=ttl,
        token_version=user.token_version or 1,
    )
    _set_session_cookie(request, response, token, ttl)
    return AuthSessionOut(
        user_id=user.id,
        role=user.role,
        owned_venue_ids=venue_ids,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        preferences=dict(user.preferences or {}),
        access_token=token,
        expires_at=expires_at,
    )


def _serialize_user_profile(user: UserModel, venue_ids: list[str]) -> UserProfileOut:
    return UserProfileOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        role=user.role,
        owned_venue_ids=venue_ids,
        preferences=dict(user.preferences or {}),
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


@app.post("/api/auth/register", status_code=201)
def register_customer_endpoint(
    payload: RegisterCustomerIn,
    db: Session = _DB_DEPENDENCY,
) -> dict[str, str]:
    ensure_db_seeded()
    user = register_customer(
        db,
        name=payload.name,
        email=payload.email,
        phone=payload.phone,
        password=payload.password,
    )
    issue_verification(db, user)
    db.commit()
    return {"status": "verification_required", "email": user.email}


@app.post(
    "/api/auth/partner/register",
    response_model=RegisterPartnerOut,
    status_code=201,
)
def register_partner_endpoint(
    payload: RegisterPartnerIn,
    db: Session = _DB_DEPENDENCY,
) -> RegisterPartnerOut:
    ensure_db_seeded()
    user, venue = register_partner(
        db,
        venue_name=payload.venue_name,
        contact_name=payload.contact_name,
        phone=payload.phone,
        email=payload.email,
        password=payload.password,
    )
    issue_verification(db, user)
    db.commit()
    return RegisterPartnerOut(
        status="verification_required",
        user_id=user.id,
        email=user.email,
        venue_id=venue.id,
    )


@app.post("/api/auth/resend-verification")
def resend_verification_endpoint(payload: ForgotPasswordIn, db: Session = _DB_DEPENDENCY) -> dict[str, str]:
    resend_verification(db, payload.email)
    return {"status": "ok"}


@app.post("/api/auth/verify-email")
def verify_email_endpoint(payload: VerifyEmailIn, db: Session = _DB_DEPENDENCY) -> dict[str, str]:
    verify_email(db, payload.token)
    return {"status": "verified"}


@app.post("/api/auth/login", response_model=AuthSessionOut)
def login_endpoint(
    payload: LoginIn,
    request: Request,
    response: Response,
    db: Session = _DB_DEPENDENCY,
) -> AuthSessionOut:
    ensure_db_seeded()
    portal = payload.portal
    if portal_boundary_enabled():
        origin_portal = classify_portal_origin(request.headers.get("origin"))
        if origin_portal:
            portal = origin_portal
    user, venue_ids = authenticate_user(
        db,
        identifier=payload.identifier,
        password=payload.password,
        portal=portal,
    )
    return _issue_user_session(
        request, response, user, venue_ids, remember=payload.remember
    )


@app.get("/api/auth/session", response_model=AuthSessionOut)
def read_auth_session(
    actor: ActorContext = _ANY_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> AuthSessionOut:
    user = db.get(UserModel, actor.user_id)
    return AuthSessionOut(
        user_id=actor.user_id,
        role=actor.role,
        owned_venue_ids=sorted(actor.owned_venue_ids),
        email=user.email if user else None,
        full_name=user.full_name if user else None,
        phone=user.phone if user else None,
        preferences=dict(user.preferences or {}) if user else {},
    )


@app.delete("/api/auth/session")
def delete_auth_session(response: Response) -> dict[str, str]:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {"status": "signed_out"}


@app.post("/api/auth/forgot-password")
def forgot_password_endpoint(
    payload: ForgotPasswordIn,
    db: Session = _DB_DEPENDENCY,
) -> dict[str, str]:
    ensure_db_seeded()
    request_password_reset(db, payload.email)
    return {
        "status": "ok",
        "message": "Nếu email tồn tại, chúng tôi đã gửi liên kết đặt lại mật khẩu.",
    }


@app.post("/api/auth/reset-password", response_model=ResetPasswordOut)
def reset_password_endpoint(
    payload: ResetPasswordIn,
    db: Session = _DB_DEPENDENCY,
) -> ResetPasswordOut:
    ensure_db_seeded()
    user = reset_password_with_token(
        db,
        raw_token=payload.token,
        new_password=payload.password,
    )
    return ResetPasswordOut(status="ok", email=user.email)


@app.get("/api/me", response_model=UserProfileOut)
def get_my_profile(
    actor: ActorContext = _ANY_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> UserProfileOut:
    user = db.get(UserModel, actor.user_id)
    if user is None or user.status != "active":
        raise HTTPException(
            status_code=401,
            detail={
                "code": "AUTH_REQUIRED",
                "message": "Tài khoản không tồn tại hoặc đã bị khóa.",
            },
        )
    return _serialize_user_profile(user, get_user_venue_ids(db, user.id))


@app.put("/api/me", response_model=UserProfileOut)
def update_my_profile(
    payload: UserProfileUpdateIn,
    actor: ActorContext = _ANY_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> UserProfileOut:
    user = update_user_profile(
        db,
        user_id=actor.user_id,
        full_name=payload.full_name,
        phone=payload.phone,
        preferences=payload.preferences,
    )
    return _serialize_user_profile(user, get_user_venue_ids(db, user.id))


@app.get("/api/supabase-status")
def supabase_status() -> dict[str, Any]:
    ensure_db_seeded()
    return {"enabled": False, "reason": "isolated"}


@app.get("/api/venues/filters", response_model=FilterOptionsOut)
def get_venue_filter_options(
    exclude_demo: bool = Query(default=False),
) -> FilterOptionsOut:
    """
    Returns distinct districts, cuisines, amenities, budget bounds, and maximum capacity
    aggregated strictly from administrator-approved venues (`status == 'approved'`).
    """
    ensure_db_seeded()
    with SessionLocal() as db:
        return _compute_filter_options(db, exclude_demo=exclude_demo)


@app.get("/api/recommendations/options", response_model=RecommendationOptionsOut)
def get_f9_recommendation_options(
    db: Session = _DB_DEPENDENCY,
) -> RecommendationOptionsOut:
    """F9: Return approved-only preference facets for the AI Recommender."""
    ensure_db_seeded()
    return get_recommendation_options(db)


@app.post("/api/recommendations", response_model=RecommendationResponseOut)
def create_f9_recommendations(
    payload: RecommendationRequestIn,
    db: Session = _DB_DEPENDENCY,
) -> RecommendationResponseOut:
    """UC-AI01: Explainable deterministic restaurant recommendations with fallback."""
    ensure_db_seeded()
    return recommend_venues(db, payload)


@app.get("/api/venues", response_model=VenueListResponse)
@app.get("/api/v1/restaurants/search", response_model=VenueListResponse)
def list_approved_venues(
    q: str | None = Query(
        default=None,
        description="Từ khóa tìm kiếm theo tên nhà hàng, món ăn, ẩm thực, khu vực",
    ),
    district: str | None = Query(
        default=None,
        description="Quận / khu vực tại TP. Hồ Chí Minh",
    ),
    cuisine: str | None = Query(
        default=None,
        description="Phong cách ẩm thực",
    ),
    min_budget: int | None = Query(
        default=None,
        ge=0,
        description="Ngân sách tối thiểu mỗi khách (VNĐ)",
    ),
    max_budget: int | None = Query(
        default=None,
        ge=0,
        description="Ngân sách tối đa mỗi khách (VNĐ)",
    ),
    party_size: int | None = Query(
        default=None,
        ge=1,
        le=1000,
        description="Số lượng khách dự kiến",
    ),
    offer: str | None = Query(default=None, pattern="^(any|none|percent_15)$"),
    private_room: bool = Query(default=False),
    exclude_demo: bool = Query(default=False),
    exclude_venue_id: str | None = Query(default=None, max_length=64),
    amenity: str | None = Query(
        default=None,
        description="Tiện ích yêu cầu (ví dụ: Phòng riêng VIP, Bãi đỗ xe ô tô)",
    ),
    sort: str = Query(
        default="rating",
        pattern="^(rating|price_asc|price_desc|capacity|name)$",
        description="Tiêu chí sắp xếp: rating | price_asc | price_desc | capacity | name",
    ),
    page: int = Query(default=1, ge=1, description="Trang hiện tại"),
    page_size: int = Query(
        default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE, description="Số lượng kết quả mỗi trang"
    ),
) -> VenueListResponse:
    """
    F3 Restaurant Discovery Endpoint.
    Strictly filters `VenueModel.status == 'approved'` and supports combined search,
    district, cuisine, budget range, party size capacity, and amenity filtering.
    """
    ensure_db_seeded()

    if (
        min_budget is not None
        and max_budget is not None
        and min_budget > max_budget
    ):
        raise HTTPException(
            status_code=422,
            detail="Ngân sách tối thiểu (min_budget) không được lớn hơn ngân sách tối đa (max_budget).",
        )

    # Release the connection in this sync worker before FastAPI serializes the response.
    with SessionLocal() as db:
        query = db.query(
            VenueModel.id,
            VenueModel.name,
            VenueModel.district,
            VenueModel.cuisine,
            VenueModel.amenities,
            VenueModel.min_budget_vnd,
            VenueModel.max_budget_vnd,
            VenueModel.max_capacity,
            VenueModel.rating,
            VenueModel.review_count,
        ).filter(VenueModel.status == "approved")

        if exclude_demo:
            query = query.filter(VenueModel.sample_label != "F5 branch selection demo")
        if exclude_venue_id:
            query = query.filter(VenueModel.id != exclude_venue_id)

        clean_district = (
            district.strip()
            if district
            and district.strip().lower() not in ("", "all", "tat-ca", "tất cả khu vực", "tất cả")
            else None
        )
        clean_cuisine = (
            cuisine.strip()
            if cuisine and cuisine.strip().lower() not in ("", "all", "tat-ca", "tất cả")
            else None
        )
        clean_q = q.strip() if q and q.strip() else None
        clean_amenity = (
            amenity.strip()
            if amenity
            and amenity.strip().lower() not in ("", "all", "tat-ca", "tất cả tiện ích", "tất cả")
            else None
        )

        if min_budget is not None:
            query = query.filter(VenueModel.max_budget_vnd >= min_budget)

        if max_budget is not None:
            query = query.filter(VenueModel.min_budget_vnd <= max_budget)

        if party_size is not None:
            query = query.filter(VenueModel.max_capacity >= party_size)

        if clean_q:
            like_pattern = f"%{clean_q}%"
            matching_dish_venue_ids = (
                select(DishModel.venue_id)
                .where(
                    DishModel.deleted_at.is_(None),
                    or_(
                        DishModel.name.ilike(like_pattern),
                        DishModel.description.ilike(like_pattern),
                        DishModel.category_name.ilike(like_pattern),
                    ),
                )
                .distinct()
            )
            q_clauses = [
                VenueModel.name.ilike(like_pattern),
                VenueModel.tagline.ilike(like_pattern),
                VenueModel.description.ilike(like_pattern),
                VenueModel.cuisine.ilike(like_pattern),
                VenueModel.district.ilike(like_pattern),
                VenueModel.address.ilike(like_pattern),
                VenueModel.id.in_(matching_dish_venue_ids),
            ]
            q_district_aliases = district_query_aliases(clean_q)
            if q_district_aliases:
                q_clauses.extend(
                    VenueModel.district.ilike(alias) for alias in q_district_aliases
                )
            query = query.filter(or_(*q_clauses))

        candidates = query.all()

        if clean_district:
            candidates = [
                v for v in candidates if district_matches(v.district, clean_district)
            ]

        if clean_cuisine:
            candidates = [
                v for v in candidates if cuisine_matches(v.cuisine, clean_cuisine)
            ]

        if clean_amenity:
            candidates = [
                v
                for v in candidates
                if amenity_matches(list(v.amenities or []), clean_amenity)
            ]

        if private_room:
            candidates = [
                v
                for v in candidates
                if amenity_matches(list(v.amenities or []), "private_room")
            ]

        promotions_by_venue: dict[str, list[PublicPromotionOut]] | None = None
        if offer:
            promotions_by_venue = get_active_public_promotions_by_venue(
                db, [venue.id for venue in candidates]
            )
            candidates = [
                venue
                for venue in candidates
                if (offer == "none") != any(
                    promo.kind == "promotion"
                    and (
                        offer in ("any", "none")
                        or (promo.discount_type == "percent" and promo.discount_value >= 15)
                    )
                    for promo in promotions_by_venue.get(venue.id, [])
                )
            ]

        if sort == "price_asc":
            candidates.sort(key=lambda v: (v.min_budget_vnd, -v.rating, v.name))
        elif sort == "price_desc":
            candidates.sort(key=lambda v: (-v.max_budget_vnd, -v.rating, v.name))
        elif sort == "capacity":
            candidates.sort(key=lambda v: (-v.max_capacity, -v.rating, v.name))
        elif sort == "name":
            candidates.sort(key=lambda v: v.name.lower())
        else:
            candidates.sort(key=lambda v: (-v.rating, -v.review_count, v.name))

        total = len(candidates)
        start_idx = (page - 1) * page_size
        end_idx = start_idx + page_size
        page_ids = [venue.id for venue in candidates[start_idx:end_idx]]
        page_stmt = (
            select(VenueModel)
            .options(joinedload(VenueModel.dishes))
            .where(
                VenueModel.id.in_(page_ids),
                VenueModel.status == "approved",
            )
        )
        if exclude_demo:
            page_stmt = page_stmt.where(
                VenueModel.sample_label != "F5 branch selection demo"
            )
        page_venues = (
            {
                venue.id: venue
                for venue in db.execute(page_stmt).unique().scalars().all()
            }
            if page_ids
            else {}
        )
        promos_by_venue = (
            promotions_by_venue
            if promotions_by_venue is not None
            else get_active_public_promotions_by_venue(db, list(page_venues))
        )
        items = [
            _build_venue_summary(page_venues[venue_id], promos_by_venue.get(venue_id, []))
            for venue_id in page_ids
            if venue_id in page_venues
        ]

        return VenueListResponse(
            total=total,
            page=page,
            page_size=page_size,
            items=items,
            filters_applied=AppliedFiltersOut(
                q=clean_q,
                district=clean_district,
                cuisine=clean_cuisine,
                min_budget=min_budget,
                max_budget=max_budget,
                party_size=party_size,
                amenity=clean_amenity,
                offer=offer,
                private_room=private_room,
                sort=sort,
            ),
            available_filters=_compute_filter_options(db, exclude_demo=exclude_demo),
        )


@app.get("/api/venues/{venue_id}", response_model=VenueDetailOut)
@app.get("/api/v1/restaurants/{venue_id}", response_model=VenueDetailOut)
def get_approved_venue_detail(
    venue_id: str,
) -> VenueDetailOut:
    """
    Returns full venue metadata and categorized menu dishes for an approved venue
    by either `id` (e.g., `vn-001`) or `slug` (e.g., `an-viet-garden-dong-khoi`).
    Returns 404 if the venue does not exist or has not been approved by an administrator.
    """
    ensure_db_seeded()

    with SessionLocal() as db:
        venue = (
            db.execute(
                select(VenueModel)
                .options(joinedload(VenueModel.dishes))
                .where(
                    or_(VenueModel.id == venue_id, VenueModel.slug == venue_id),
                    VenueModel.status == "approved",
                )
            )
            .unique()
            .scalars()
            .first()
        )

        if venue is None:
            raise HTTPException(
                status_code=404,
                detail="Không tìm thấy nhà hàng đã được duyệt hoặc nhà hàng chưa được công bố.",
            )

        promos_by_venue = get_active_public_promotions_by_venue(db, [venue.id])
        summary = _build_venue_summary(venue, promos_by_venue.get(venue.id, []))
        dishes_out = [
            DishOut.model_validate(d) for d in venue.dishes if d.deleted_at is None
        ]

    category_map: dict[str, list[DishOut]] = {}
    for dish in dishes_out:
        category_map.setdefault(dish.category_name, []).append(dish)

    menu_categories = [
        MenuCategoryOut(category_name=cat_name, dishes=cat_dishes)
        for cat_name, cat_dishes in category_map.items()
    ]

    venue_any: Any = venue
    slots_out = [
        TimeSlotInfo.model_validate(slot)
        for slot in (venue_any.available_slots or [])
    ]

    return VenueDetailOut(
        **summary.model_dump(),
        gallery_images=list(venue_any.gallery_images or []),
        contact_phone=str(venue_any.contact_phone or ""),
        cancellation_policy=str(venue_any.cancellation_policy or ""),
        available_slots=slots_out,
        dishes=dishes_out,
        menu_categories=menu_categories,
    )


@app.post("/api/reservations", response_model=ReservationOut)
def submit_reservation_request(
    payload: ReservationCreateIn,
    response: Response,
    actor: ActorContext = _CUSTOMER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationOut:
    """UC-C09: Create a Pending confirmation booking with atomic slot hold."""
    ensure_db_seeded()
    result, created = create_reservation(db, actor, payload)
    response.status_code = 201 if created else 200
    return result


@app.get("/api/reservations", response_model=ReservationListResponse)
def list_my_reservations(
    status: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
    actor: ActorContext = _CUSTOMER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationListResponse:
    """UC-C10: List reservations owned by the signed-in Customer."""
    ensure_db_seeded()
    return list_customer_reservations(db, actor, status, page, page_size)


@app.get(
    "/api/reservations/{reservation_id}",
    response_model=ReservationOut,
)
def get_my_reservation_detail(
    reservation_id: str,
    actor: ActorContext = _CUSTOMER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationOut:
    """UC-C10: Retrieve a reservation and full chronological status history."""
    ensure_db_seeded()
    return get_customer_reservation(db, actor, reservation_id)


@app.post(
    "/api/reservations/{reservation_id}/cancel",
    response_model=ReservationOut,
)
def cancel_my_reservation(
    reservation_id: str,
    payload: CustomerCancelIn,
    actor: ActorContext = _CUSTOMER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationOut:
    """Withdraw a pending request or cancel a confirmed booking."""
    ensure_db_seeded()
    return cancel_by_customer(db, actor, reservation_id, payload.reason, expected_status=payload.expected_status)


@app.get("/api/partner/reservations", response_model=ReservationListResponse)
def list_venue_reservation_queue(
    venue_id: str | None = Query(default=None),
    status: str | None = Query(default=None),
    reserved_date: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationListResponse:
    """UC-P05 / F5: List persisted reservation queue for partner venues."""
    ensure_db_seeded()
    return list_partner_reservations(
        db, actor, venue_id, status, reserved_date, page, page_size
    )


@app.post(
    "/api/partner/reservations/{reservation_id}/confirm",
    response_model=ReservationOut,
)
def partner_confirm_reservation(
    reservation_id: str,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationOut:
    """UC-P06: Partner confirms a Pending confirmation reservation atomically."""
    ensure_db_seeded()
    return partner_confirm(db, actor, reservation_id)


@app.post(
    "/api/partner/reservations/{reservation_id}/decline",
    response_model=ReservationOut,
)
def partner_decline_reservation(
    reservation_id: str,
    payload: ReservationReasonIn,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationOut:
    """UC-P06 A1: Partner declines a Pending confirmation booking with reason."""
    ensure_db_seeded()
    return partner_decline(db, actor, reservation_id, payload.reason)


@app.post(
    "/api/partner/reservations/{reservation_id}/cancel",
    response_model=ReservationOut,
)
def partner_cancel_reservation(
    reservation_id: str,
    payload: PartnerCancelIn,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationOut:
    """UC-P11: Partner operationally cancels a Confirmed booking with reason."""
    ensure_db_seeded()
    return partner_cancel(db, actor, reservation_id, payload.reason, partner_name=payload.partner_name)


@app.post(
    "/api/partner/reservations/{reservation_id}/check-in",
    response_model=ReservationOut,
)
def partner_check_in_reservation(
    reservation_id: str,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationOut:
    """UC-P12: Partner validates guest arrival and transitions to Completed."""
    ensure_db_seeded()
    return partner_check_in(db, actor, reservation_id)


@app.post(
    "/api/partner/reservations/{reservation_id}/no-show",
    response_model=ReservationOut,
)
def partner_mark_no_show(
    reservation_id: str,
    payload: ReservationNoShowIn | None = None,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationOut:
    """UC-P12 A1: Partner marks No-show after the 30-minute grace period."""
    ensure_db_seeded()
    reason = payload.reason if payload is not None else ""
    return partner_no_show(db, actor, reservation_id, reason)


@app.get(
    "/api/admin/reservations/support",
    response_model=ReservationListResponse,
)
def admin_support_lookup(
    q: str | None = Query(default=None),
    venue_id: str | None = Query(default=None),
    status: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
    _actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationListResponse:
    """UC-A04: Administrator searches reservations across venues for support."""
    ensure_db_seeded()
    return admin_search_reservations(db, q, venue_id, status, page, page_size)


@app.get(
    "/api/admin/reservations/{reservation_id}",
    response_model=ReservationOut,
)
def admin_support_detail(
    reservation_id: str,
    _actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> ReservationOut:
    """UC-A04: Administrator inspects immutable chronological audit history."""
    ensure_db_seeded()
    return admin_get_reservation(db, reservation_id)


@app.get(
    "/api/partner/venues/{venue_id}/availability-settings",
    response_model=AvailabilitySettingsOut,
)
def partner_get_availability_settings(
    venue_id: str,
    actor: ActorContext = _PARTNER_DEPENDENCY,
    db: Session = _DB_DEPENDENCY,
) -> AvailabilitySettingsOut:
    ensure_db_seeded()
    venue = get_venue_or_404(db, venue_id)
    ensure_partner_access(actor, venue_id)
    return serialize_settings(venue, get_or_create_settings(db, venue))


@app.put(
    "/api/partner/venues/{venue_id}/availability-settings",
    response_model=AvailabilitySettingsOut,
)
def partner_put_availability_settings(
    venue_id: str,
    payload: AvailabilitySettingsUpdateIn,
    actor: ActorContext = _PARTNER_WRITE_DEPENDENCY,
    db: Session = _DB_DEPENDENCY,
) -> AvailabilitySettingsOut:
    ensure_db_seeded()
    return save_availability_settings(db, venue_id, payload, actor)


@app.get(
    "/api/partner/venues/{venue_id}/blocked-slots",
    response_model=list[BlockedSlotOut],
)
def partner_list_blocked_slots(
    venue_id: str,
    status: str = Query(default="Active"),
    actor: ActorContext = _PARTNER_DEPENDENCY,
    db: Session = _DB_DEPENDENCY,
) -> list[BlockedSlotOut]:
    ensure_db_seeded()
    return list_blocked_slots(db, venue_id, actor, status)


@app.post(
    "/api/partner/venues/{venue_id}/blocked-slots",
    response_model=BlockedSlotOut,
    status_code=201,
)
def partner_create_blocked_slot(
    venue_id: str,
    payload: BlockedSlotCreateIn,
    actor: ActorContext = _PARTNER_WRITE_DEPENDENCY,
    db: Session = _DB_DEPENDENCY,
) -> BlockedSlotOut:
    ensure_db_seeded()
    return create_blocked_slot(db, venue_id, payload, actor)


@app.delete(
    "/api/partner/venues/{venue_id}/blocked-slots/{blocked_slot_id}",
    response_model=BlockedSlotOut,
)
def partner_cancel_blocked_slot(
    venue_id: str,
    blocked_slot_id: str,
    actor: ActorContext = _PARTNER_WRITE_DEPENDENCY,
    db: Session = _DB_DEPENDENCY,
) -> BlockedSlotOut:
    ensure_db_seeded()
    return cancel_blocked_slot(db, venue_id, blocked_slot_id, actor)


@app.get("/api/venues/{venue_id}/availability", response_model=VenueAvailabilityOut)
def public_venue_availability(
    venue_id: str,
    date: str = Query(...),
    party_size: int = Query(default=2, ge=1, le=MAX_RESERVATION_PARTY_SIZE),
    db: Session = _DB_DEPENDENCY,
) -> VenueAvailabilityOut:
    ensure_db_seeded()
    return calculate_public_availability(db, venue_id, date, party_size)


@app.get(
    "/api/partner/venues/{venue_id}/dashboard",
    response_model=PartnerDashboardOut,
)
def partner_dashboard(
    venue_id: str,
    status: str | None = Query(default=None),
    date: str | None = Query(default=None),
    query: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
    event_page: int = Query(default=1, ge=1),
    event_page_size: int | None = Query(default=None, ge=1, le=MAX_PAGE_SIZE),
    actor: ActorContext = _PARTNER_DEPENDENCY,
    db: Session = _DB_DEPENDENCY,
) -> PartnerDashboardOut:
    ensure_db_seeded()
    return get_partner_dashboard(
        db,
        venue_id,
        actor,
        status_filter=status,
        date_filter=date,
        query=query,
        page=page,
        page_size=page_size,
        event_page=event_page,
        event_page_size=event_page_size,
    )


@app.get(
    "/api/partner/venues/{venue_id}/dishes",
    response_model=PartnerMenuOut,
)
def partner_list_dishes(
    venue_id: str,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> PartnerMenuOut:
    ensure_db_seeded()
    return list_partner_menu(db, actor, venue_id)


@app.post(
    "/api/partner/venues/{venue_id}/dishes",
    response_model=PartnerDishOut,
    status_code=201,
)
def partner_create_dish(
    venue_id: str,
    payload: DishCreateIn,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> PartnerDishOut:
    ensure_db_seeded()
    return create_partner_dish(db, actor, venue_id, payload)


@app.put(
    "/api/partner/venues/{venue_id}/dishes/{dish_id}",
    response_model=PartnerDishOut,
)
def partner_update_dish(
    venue_id: str,
    dish_id: str,
    payload: DishUpdateIn,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> PartnerDishOut:
    ensure_db_seeded()
    return update_partner_dish(db, actor, venue_id, dish_id, payload)


@app.delete(
    "/api/partner/venues/{venue_id}/dishes/{dish_id}",
    response_model=PartnerDishOut,
)
def partner_delete_dish(
    venue_id: str,
    dish_id: str,
    expected_revision: int | None = Query(default=None, ge=1),
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> PartnerDishOut:
    ensure_db_seeded()
    return delete_partner_dish(db, actor, venue_id, dish_id, expected_revision)


@app.get("/api/promotions", response_model=PublicPromotionListResponse)
def public_list_promotions(
    venue_id: str | None = Query(default=None),
    kind: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
    db: Session = _DB_DEPENDENCY,
) -> PublicPromotionListResponse:
    """UC-C07: Public list of approved, non-suspended, currently valid offers."""
    ensure_db_seeded()
    return list_public_promotions(
        db, venue_id=venue_id, kind=kind, page=page, page_size=page_size
    )


@app.get(
    "/api/partner/venues/{venue_id}/promotions",
    response_model=PartnerPromotionListResponse,
)
def partner_get_promotions(
    venue_id: str,
    status: str | None = Query(default=None),
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> PartnerPromotionListResponse:
    """UC-P10: List promotions and revision status for an owned partner venue."""
    ensure_db_seeded()
    return list_partner_promotions(db, actor, venue_id, status_filter=status)


@app.post(
    "/api/partner/venues/{venue_id}/promotions",
    response_model=StaffPromotionOut,
    status_code=201,
)
def partner_create_promotion(
    venue_id: str,
    payload: PromotionWriteIn,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffPromotionOut:
    """UC-P10: Partner creates a promotion draft before submitting for moderation."""
    ensure_db_seeded()
    return create_partner_promotion_draft(db, actor, venue_id, payload)


@app.put(
    "/api/partner/venues/{venue_id}/promotions/{promotion_id}",
    response_model=StaffPromotionOut,
)
def partner_edit_promotion(
    venue_id: str,
    promotion_id: str,
    payload: PromotionUpdateIn,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffPromotionOut:
    """UC-P10: Partner edits draft or creates new draft revision preserving published version."""
    ensure_db_seeded()
    return update_partner_promotion(db, actor, venue_id, promotion_id, payload)


@app.post(
    "/api/partner/venues/{venue_id}/promotions/{promotion_id}/submit",
    response_model=StaffPromotionOut,
)
def partner_submit_promotion_endpoint(
    venue_id: str,
    promotion_id: str,
    payload: PromotionSubmitIn | None = None,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffPromotionOut:
    """UC-P10: Partner submits a draft revision for administrator approval."""
    ensure_db_seeded()
    return submit_partner_promotion(db, actor, venue_id, promotion_id, payload)


@app.post(
    "/api/partner/venues/{venue_id}/promotions/{promotion_id}/withdraw",
    response_model=StaffPromotionOut,
)
def partner_withdraw_promotion_endpoint(
    venue_id: str,
    promotion_id: str,
    payload: PromotionWithdrawIn | None = None,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffPromotionOut:
    """UC-P10: Partner withdraws a promotion and removes it from public view."""
    ensure_db_seeded()
    return withdraw_partner_promotion(db, actor, venue_id, promotion_id, payload)


@app.get("/api/admin/promotions", response_model=AdminPromotionListResponse)
def admin_promotions_queue(
    status: str | None = Query(default=None),
    venue_id: str | None = Query(default=None),
    kind: str | None = Query(default=None),
    q: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
    _actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> AdminPromotionListResponse:
    """UC-A03: Administrator lists promotion moderation queue and history."""
    ensure_db_seeded()
    return admin_list_promotions(
        db,
        status_filter=status,
        venue_id=venue_id,
        kind=kind,
        q=q,
        page=page,
        page_size=page_size,
    )


@app.get("/api/admin/promotions/{promotion_id}", response_model=StaffPromotionOut)
def admin_promotion_detail(
    promotion_id: str,
    _actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffPromotionOut:
    """UC-A03: Administrator inspects promotion revisions and audit log."""
    ensure_db_seeded()
    return admin_get_promotion(db, promotion_id)


@app.post(
    "/api/admin/promotions/{promotion_id}/approve",
    response_model=StaffPromotionOut,
)
def admin_approve_promotion_endpoint(
    promotion_id: str,
    payload: PromotionApproveIn | None = None,
    actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffPromotionOut:
    """UC-A03: Administrator atomically approves an exact pending revision."""
    ensure_db_seeded()
    return admin_approve_promotion(db, actor, promotion_id, payload)


@app.post(
    "/api/admin/promotions/{promotion_id}/reject",
    response_model=StaffPromotionOut,
)
def admin_reject_promotion_endpoint(
    promotion_id: str,
    payload: PromotionRejectIn,
    actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffPromotionOut:
    """UC-A03: Administrator rejects a pending revision with required reason."""
    ensure_db_seeded()
    return admin_reject_promotion(db, actor, promotion_id, payload)


@app.post(
    "/api/admin/promotions/{promotion_id}/suspend",
    response_model=StaffPromotionOut,
)
def admin_suspend_promotion_endpoint(
    promotion_id: str,
    payload: PromotionSuspendIn,
    actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffPromotionOut:
    """UC-A03: Administrator suspends a promotion immediately with reason."""
    ensure_db_seeded()
    return admin_suspend_promotion(db, actor, promotion_id, payload)


@app.get("/api/partner/venues", response_model=PartnerVenueListResponse)
def partner_list_venues_endpoint(
    status: str | None = Query(default=None),
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> PartnerVenueListResponse:
    """UC-P02: List partner-owned venue onboarding profiles."""
    ensure_db_seeded()
    return list_partner_venues(db, actor, status_filter=status)


@app.post("/api/partner/venues", response_model=StaffVenueOut, status_code=201)
def partner_create_venue_endpoint(
    payload: VenueWriteIn,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffVenueOut:
    """UC-P02: Partner creates a venue onboarding draft."""
    ensure_db_seeded()
    return create_partner_venue_draft(db, actor, payload)


@app.get("/api/partner/venues/{venue_id}", response_model=StaffVenueOut)
def partner_get_venue_endpoint(
    venue_id: str,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffVenueOut:
    """UC-P02: Partner inspects an owned venue profile, revisions, and audit history."""
    ensure_db_seeded()
    return get_partner_venue_detail(db, actor, venue_id)


@app.put("/api/partner/venues/{venue_id}", response_model=StaffVenueOut)
def partner_update_venue_endpoint(
    venue_id: str,
    payload: VenueUpdateIn,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffVenueOut:
    """UC-P02: Partner edits draft or creates new draft revision for an owned venue."""
    ensure_db_seeded()
    return update_partner_venue_draft(db, actor, venue_id, payload)


@app.post("/api/partner/venues/{venue_id}/submit", response_model=StaffVenueOut)
def partner_submit_venue_endpoint(
    venue_id: str,
    payload: VenueSubmitIn | None = None,
    actor: ActorContext = _PARTNER_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffVenueOut:
    """UC-P02: Partner submits a complete venue profile for administrator review."""
    ensure_db_seeded()
    return submit_partner_venue(db, actor, venue_id, payload)


@app.get("/api/admin/venues", response_model=AdminVenueListResponse)
def admin_list_venues_endpoint(
    status: str | None = Query(default=None),
    district: str | None = Query(default=None),
    q: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
    _actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> AdminVenueListResponse:
    """UC-A01: Administrator lists venue onboarding queue and moderation history."""
    ensure_db_seeded()
    return admin_list_venues(
        db,
        status_filter=status,
        district=district,
        q=q,
        page=page,
        page_size=page_size,
    )


@app.get("/api/admin/venues/{venue_id}", response_model=StaffVenueOut)
def admin_get_venue_endpoint(
    venue_id: str,
    _actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffVenueOut:
    """UC-A01: Administrator views full venue onboarding details and audit history."""
    ensure_db_seeded()
    return admin_get_venue(db, venue_id)


@app.post("/api/admin/venues/{venue_id}/approve", response_model=StaffVenueOut)
def admin_approve_venue_endpoint(
    venue_id: str,
    payload: VenueApproveIn | None = None,
    actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffVenueOut:
    """UC-A01: Administrator approves a pending venue revision and publishes it to F3."""
    ensure_db_seeded()
    return admin_approve_venue(db, actor, venue_id, payload)


@app.post("/api/admin/venues/{venue_id}/return", response_model=StaffVenueOut)
def admin_return_venue_endpoint(
    venue_id: str,
    payload: VenueReturnIn,
    actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffVenueOut:
    """UC-A02: Administrator returns a pending venue revision with mandatory correction reason."""
    ensure_db_seeded()
    return admin_return_venue(db, actor, venue_id, payload)


@app.post("/api/admin/venues/{venue_id}/suspend", response_model=StaffVenueOut)
def admin_suspend_venue_endpoint(
    venue_id: str,
    payload: VenueSuspendIn,
    actor: ActorContext = _ADMIN_ACTOR,
    db: Session = _DB_DEPENDENCY,
) -> StaffVenueOut:
    """UC-A02: Administrator suspends a venue immediately with mandatory reason."""
    ensure_db_seeded()
    return admin_suspend_venue(db, actor, venue_id, payload)
