import re
from datetime import datetime
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictInt,
    field_validator,
    model_validator,
)

from .constants import MAX_RESERVATION_PARTY_SIZE, SLOT_GRANULARITY_MINUTES
from .filter_taxonomy import resolve_amenity


class TimeSlotInfo(BaseModel):
    time: str
    discount_percent: int = 0
    remaining_tables: int = 4


class DishOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    venue_id: str
    category_name: str
    name: str
    description: str
    price_vnd: int
    image_url: str
    dietary_tags: list[str] = Field(default_factory=list)
    is_signature: bool = False
    is_available: bool = True


class MenuCategoryOut(BaseModel):
    category_name: str
    dishes: list[DishOut]


class PartnerDishOut(DishOut):
    revision: int = 1
    deleted_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    updated_by: str = "seed"


class PartnerMenuCategoryOut(BaseModel):
    category_name: str
    dishes: list[PartnerDishOut]


class PartnerMenuOut(BaseModel):
    venue_id: str
    venue_name: str
    venue_status: str
    available_categories: list[str]
    dishes: list[PartnerDishOut]
    menu_categories: list[PartnerMenuCategoryOut]


class DishCreateIn(BaseModel):
    category_name: str = Field(min_length=1, max_length=120)
    name: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    price_vnd: StrictInt = Field(ge=0)
    image_url: str = Field(default="", max_length=500)
    dietary_tags: list[str] = Field(default_factory=list, max_length=10)
    is_signature: bool = False
    is_available: bool = True

    @field_validator("name")
    @classmethod
    def _clean_name(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if not cleaned:
            raise ValueError("Tên món không được để trống.")
        return cleaned

    @field_validator("category_name")
    @classmethod
    def _clean_category(cls, value: str) -> str:
        from .menu_service import normalize_menu_category

        return normalize_menu_category(value)

    @field_validator("description")
    @classmethod
    def _clean_description(cls, value: str) -> str:
        return value.strip()

    @field_validator("image_url")
    @classmethod
    def _clean_image_url(cls, value: str) -> str:
        cleaned = value.strip()
        if cleaned and not cleaned.startswith(("https://", "http://", "/")):
            raise ValueError("Ảnh món ăn phải là đường dẫn http(s) hoặc đường dẫn tương đối hợp lệ.")
        return cleaned

    @field_validator("dietary_tags")
    @classmethod
    def _clean_tags(cls, tags: list[str]) -> list[str]:
        result: list[str] = []
        seen: set[str] = set()
        for raw in tags:
            cleaned = " ".join(raw.strip().split())
            if not cleaned:
                continue
            if len(cleaned) > 60:
                raise ValueError("Tag ăn kiêng tối đa 60 ký tự.")
            key = cleaned.casefold()
            if key not in seen:
                seen.add(key)
                result.append(cleaned)
        return result


class DishUpdateIn(DishCreateIn):
    expected_revision: StrictInt | None = Field(default=None, ge=1)


class PublicPromotionOut(BaseModel):
    id: str
    venue_id: str
    venue_name: str
    venue_slug: str
    venue_district: str
    venue_cuisine: str
    venue_cover_image: str
    revision_id: str
    revision_number: int
    kind: Literal["promotion", "editorial_content"]
    title: str
    description: str
    discount_type: Literal["percent", "amount_vnd", "none"]
    discount_value: int
    discount_label: str
    conditions: str
    image_url: str
    starts_at: datetime
    ends_at: datetime
    starts_at_vn: str
    ends_at_vn: str
    is_sample: bool
    sample_label: str


class VenueSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    slug: str
    tagline: str
    description: str
    address: str
    district: str
    city: str
    cuisine: str
    price_range: str
    min_budget_vnd: int
    max_budget_vnd: int
    max_capacity: int
    rating: float
    review_count: int
    cover_image: str
    amenities: list[str] = Field(default_factory=list)
    opening_hours: str
    status: str
    is_sample: bool
    sample_label: str
    signature_dishes_preview: list[str] = Field(default_factory=list)
    active_promotions: list[PublicPromotionOut] = Field(default_factory=list)
    has_deal: bool = False
    deal_label: str = ""
    max_discount_percent: int = 0


class VenueDetailOut(VenueSummaryOut):
    gallery_images: list[str] = Field(default_factory=list)
    contact_phone: str
    cancellation_policy: str
    available_slots: list[TimeSlotInfo] = Field(default_factory=list)
    dishes: list[DishOut] = Field(default_factory=list)
    menu_categories: list[MenuCategoryOut] = Field(default_factory=list)


class AppliedFiltersOut(BaseModel):
    q: str | None = None
    district: str | None = None
    cuisine: str | None = None
    min_budget: int | None = None
    max_budget: int | None = None
    party_size: int | None = None
    amenity: str | None = None
    offer: str | None = None
    private_room: bool = False
    sort: str = "rating"


class FilterOptionItemOut(BaseModel):
    value: str
    label_vi: str
    label_en: str
    aliases: list[str] = Field(default_factory=list)


class FilterOptionsOut(BaseModel):
    districts: list[str]
    cuisines: list[str]
    amenities: list[str]
    district_options: list[FilterOptionItemOut] = Field(default_factory=list)
    cuisine_options: list[FilterOptionItemOut] = Field(default_factory=list)
    amenity_options: list[FilterOptionItemOut] = Field(default_factory=list)
    min_budget_vnd: int
    max_budget_vnd: int
    max_capacity: int
    total_approved_venues: int


class VenueListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[VenueSummaryOut]
    filters_applied: AppliedFiltersOut
    available_filters: FilterOptionsOut


class OperatingHourItem(BaseModel):
    day_of_week: int = Field(ge=0, le=6)
    open_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    close_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    is_active: bool = True


class AvailabilitySettingsUpdateIn(BaseModel):
    default_slot_capacity: int = Field(ge=1)
    operating_hours: list[OperatingHourItem] = Field(default_factory=list)
    expected_revision: int | None = None


class BlockedSlotCreateIn(BaseModel):
    blocked_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    reason: str = Field(min_length=1, max_length=500)

    @field_validator("reason")
    @classmethod
    def _strip_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Reason is required and cannot be blank.")
        return cleaned


class BlockedSlotOut(BaseModel):
    id: str
    venue_id: str
    blocked_date: str
    start_time: str
    end_time: str
    reason: str
    status: str
    created_by: str
    created_at: datetime | None = None
    cancelled_by: str | None = None
    cancelled_at: datetime | None = None
    affected_pending_reservation_ids: list[str] = Field(default_factory=list)


class AvailabilitySettingsOut(BaseModel):
    venue_id: str
    venue_name: str
    max_capacity: int
    default_slot_capacity: int
    slot_granularity_minutes: int
    revision: int
    updated_by: str
    updated_at: datetime | None = None
    operating_hours: list[OperatingHourItem]
    blocked_slots: list[BlockedSlotOut]
class SlotAvailabilityItemOut(BaseModel):
    time: str
    status: str
    remaining_capacity: int
    total_capacity: int
    is_blocked: bool = False
    discount_percent: int = 0


class VenueAvailabilityOut(BaseModel):
    venue_id: str
    date: str
    party_size: int
    slot_granularity_minutes: int = SLOT_GRANULARITY_MINUTES
    closed_reason: str | None = None
    slots: list[SlotAvailabilityItemOut]


class ReservationCreateIn(BaseModel):
    venue_id: str = Field(min_length=1, max_length=64)
    reserved_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    reserved_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    party_size: int = Field(ge=1, le=MAX_RESERVATION_PARTY_SIZE)
    customer_name: str = Field(min_length=1, max_length=120)
    customer_phone: str = Field(min_length=6, max_length=32)
    customer_email: str | None = Field(default=None, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    special_requests: str = Field(default="", max_length=500)
    idempotency_key: str | None = Field(default=None, max_length=128)

    @field_validator("customer_name", "customer_phone")
    @classmethod
    def _strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field must not be blank.")
        return cleaned


class ReservationReasonIn(BaseModel):
    reason: str = Field(min_length=1, max_length=500)

    @field_validator("reason")
    @classmethod
    def _strip_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Reason is required and cannot be blank.")
        return cleaned


class CustomerCancelIn(ReservationReasonIn):
    expected_status: Literal["Pending confirmation", "Confirmed"] = "Confirmed"


class PartnerCancelIn(ReservationReasonIn):
    partner_name: str = Field(default="", max_length=120)


class ReservationNoShowIn(BaseModel):
    reason: str = Field(default="", max_length=500)


class ReservationStatusHistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    from_state: str | None = None
    to_state: str
    actor_id: str
    actor_role: str
    reason: str = ""
    created_at: datetime


class ReservationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    reservation_code: str
    venue_id: str
    venue_name: str = ""
    venue_hotline: str = ""
    customer_id: str
    customer_name: str
    customer_phone: str
    reserved_date: str
    reserved_time: str
    party_size: int
    special_requests: str
    status: str
    response_deadline: datetime
    cancellation_deadline: datetime
    created_at: datetime
    updated_at: datetime
    status_history: list[ReservationStatusHistoryOut] = Field(
        default_factory=list
    )


class ReservationListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[ReservationOut]


class DashboardReservationOut(BaseModel):
    id: str
    reservation_code: str
    customer_name: str
    customer_phone: str
    reserved_date: str
    reserved_time: str
    party_size: int
    status: str
    special_requests: str
    response_deadline: datetime | None = None
    created_at: datetime | None = None


class DashboardEventOut(BaseModel):
    id: str
    inquiry_code: str
    customer_name: str
    occasion: str
    preferred_date: str
    party_size: int
    budget_min_vnd: int
    budget_max_vnd: int
    status: str
    special_needs: str
    last_message_preview: str
    updated_at: datetime | None = None


class DashboardReservationQueue(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[DashboardReservationOut]


class DashboardEventQueue(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[DashboardEventOut]


class DashboardSummaryOut(BaseModel):
    pending_reservations: int
    confirmed_today: int
    open_event_inquiries: int
    seats_reserved_today: int
    active_blocked_slots_next_7_days: int
    nearest_response_deadline: datetime | None = None


class PartnerDashboardOut(BaseModel):
    venue_id: str
    venue_name: str
    generated_at: datetime
    summary: DashboardSummaryOut
    reservation_queue: DashboardReservationQueue
    event_queue: DashboardEventQueue


class RegisterCustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=254)
    phone: str = Field(min_length=8, max_length=32)
    password: str = Field(min_length=8, max_length=128)


class RegisterPartnerIn(BaseModel):
    venue_name: str = Field(min_length=2, max_length=200)
    contact_name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=8, max_length=32)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    identifier: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=128)
    portal: Literal["web", "partner", "admin"] | None = None
    remember: bool = False


class ForgotPasswordIn(BaseModel):
    email: str = Field(min_length=3, max_length=254)


class VerifyEmailIn(BaseModel):
    token: str = Field(min_length=1, max_length=256)


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=1, max_length=256)
    password: str = Field(min_length=8, max_length=128)


class ResetPasswordOut(BaseModel):
    status: str
    email: str


class AuthSessionOut(BaseModel):
    user_id: str
    role: str
    owned_venue_ids: list[str]
    email: str | None = None
    full_name: str | None = None
    phone: str | None = None
    preferences: dict = Field(default_factory=dict)
    access_token: str | None = None
    expires_at: datetime | None = None


class RegisterPartnerOut(BaseModel):
    status: str
    user_id: str
    email: str
    venue_id: str


class UserProfileOut(BaseModel):
    id: str
    email: str
    full_name: str
    phone: str | None = None
    role: str
    owned_venue_ids: list[str]
    preferences: dict = Field(default_factory=dict)
    created_at: datetime
    updated_at: datetime


class UserProfileUpdateIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    phone: str | None = Field(default=None, max_length=32)
    preferences: dict | None = None


class RecommendationIntentContextIn(BaseModel):
    party_size: StrictInt | None = Field(default=None, ge=1, le=MAX_RESERVATION_PARTY_SIZE)
    reserved_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    reserved_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    district: str | None = Field(default=None, max_length=100)
    cuisine: str | None = Field(default=None, max_length=120)
    min_budget_vnd: StrictInt | None = Field(default=None, ge=0)
    max_budget_vnd: StrictInt | None = Field(default=None, ge=0)
    occasion: str | None = Field(default=None, max_length=120)
    amenities: list[str] = Field(default_factory=list, max_length=12)
    mandatory_amenities: list[str] = Field(default_factory=list, max_length=8)
    dish_keywords: list[str] = Field(default_factory=list, max_length=12)

    @field_validator("district", "cuisine", "occasion", mode="before")
    @classmethod
    def _clean_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = " ".join(str(value).strip().split())
        return cleaned or None

    @field_validator(
        "amenities",
        "mandatory_amenities",
        "dish_keywords",
        mode="before",
    )
    @classmethod
    def _clean_string_list(cls, values: list[str] | None) -> list[str]:
        if not values:
            return []
        result: list[str] = []
        seen: set[str] = set()
        for raw in values:
            cleaned = " ".join(str(raw).strip().split())
            if not cleaned:
                continue
            key = cleaned.casefold()
            if key not in seen:
                seen.add(key)
                result.append(cleaned)
        return result


class RecommendationRequestIn(BaseModel):
    consent_granted: bool = False
    party_size: StrictInt | None = Field(default=None, ge=1, le=MAX_RESERVATION_PARTY_SIZE)
    reserved_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    reserved_time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    district: str | None = Field(default=None, max_length=100)
    cuisine: str | None = Field(default=None, max_length=120)
    min_budget_vnd: StrictInt | None = Field(default=None, ge=0)
    max_budget_vnd: StrictInt | None = Field(default=None, ge=0)
    occasion: str | None = Field(default=None, max_length=120)
    amenities: list[str] = Field(default_factory=list, max_length=12)
    mandatory_amenities: list[str] = Field(default_factory=list, max_length=8)
    natural_query: str | None = Field(default=None, max_length=400)
    context: RecommendationIntentContextIn | None = None
    limit: StrictInt = Field(default=6, ge=1, le=20)

    @field_validator(
        "district",
        "cuisine",
        "occasion",
        "natural_query",
        mode="before",
    )
    @classmethod
    def _clean_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = " ".join(str(value).strip().split())
        return cleaned or None

    @field_validator("amenities", "mandatory_amenities", mode="before")
    @classmethod
    def _clean_amenity_list(cls, values: list[str] | None) -> list[str]:
        if not values:
            return []
        result: list[str] = []
        seen: set[str] = set()
        for raw in values:
            cleaned = " ".join(str(raw).strip().split())
            if not cleaned:
                continue
            key = cleaned.casefold()
            if key not in seen:
                seen.add(key)
                result.append(cleaned)
        return result


class RecommendationParsedIntentOut(BaseModel):
    party_size: int
    reserved_date: str
    reserved_time: str | None = None
    district: str | None = None
    cuisine: str | None = None
    min_budget_vnd: int | None = None
    max_budget_vnd: int | None = None
    occasion: str | None = None
    amenities: list[str] = Field(default_factory=list)
    mandatory_amenities: list[str] = Field(default_factory=list)
    dish_keywords: list[str] = Field(default_factory=list)


class RecommendationScoreBreakdownOut(BaseModel):
    district_score: float
    cuisine_score: float
    budget_score: float
    occasion_amenity_dish_score: float
    quality_slot_score: float
    total_score: float


class RecommendationAvailabilitySnapshotOut(BaseModel):
    date: str
    time: str | None = None
    party_size: int
    remaining_capacity: int
    total_capacity: int
    available_times: list[str] = Field(default_factory=list)
    discount_percent: int = 0
    snapshot_note: str


class RecommendationItemOut(BaseModel):
    rank: int
    venue: VenueSummaryOut
    score: float
    score_breakdown: RecommendationScoreBreakdownOut
    matched_attributes: list[str]
    matched_dishes: list[str] = Field(default_factory=list)
    explanation: str
    factual_badges: list[str]
    recommended_slot: str
    availability_snapshot: RecommendationAvailabilitySnapshotOut


class RecommendationF3FallbackOut(BaseModel):
    q: str | None = None
    district: str | None = None
    cuisine: str | None = None
    min_budget: int | None = None
    max_budget: int | None = None
    party_size: int
    amenity: str | None = None


class RecommendationResponseOut(BaseModel):
    items: list[RecommendationItemOut]
    total_eligible: int
    parsed_intent: RecommendationParsedIntentOut
    relaxed_constraints: list[str] = Field(default_factory=list)
    suggested_times: list[str] = Field(default_factory=list)
    explanation_mode: Literal[
        "deterministic", "llm_grounded", "rule_based_fallback"
    ]
    fallback_used: bool = False
    fallback_reason: str | None = None
    notice: str | None = None
    f3_fallback_filters: RecommendationF3FallbackOut
    latency_ms: float
    generated_at: datetime


class RecommendationOptionsOut(BaseModel):
    districts: list[str]
    cuisines: list[str]
    amenities: list[str]
    occasions: list[str]
    district_options: list[FilterOptionItemOut] = Field(default_factory=list)
    cuisine_options: list[FilterOptionItemOut] = Field(default_factory=list)
    amenity_options: list[FilterOptionItemOut] = Field(default_factory=list)
    min_budget_vnd: int
    max_budget_vnd: int
    max_capacity: int
    total_approved_venues: int


class PromotionWriteIn(BaseModel):
    kind: Literal["promotion", "editorial_content"] = "promotion"
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    discount_type: Literal["percent", "amount_vnd", "none"] = "percent"
    discount_value: StrictInt = Field(default=0, ge=0)
    conditions: str = Field(default="", max_length=2000)
    image_url: str = Field(default="", max_length=500)
    starts_at: str = Field(min_length=1, max_length=64)
    ends_at: str = Field(min_length=1, max_length=64)

    @field_validator("title")
    @classmethod
    def _clean_title(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if not cleaned:
            raise ValueError("Tiêu đề khuyến mãi không được để trống.")
        return cleaned

    @field_validator("description", "conditions")
    @classmethod
    def _clean_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("image_url")
    @classmethod
    def _clean_image_url(cls, value: str) -> str:
        cleaned = value.strip()
        if cleaned and not cleaned.startswith(("https://", "http://", "/")):
            raise ValueError(
                "Ảnh khuyến mãi phải là đường dẫn http(s) hoặc đường dẫn tương đối hợp lệ."
            )
        return cleaned

    @model_validator(mode="after")
    def _validate_discount_and_conditions(self) -> "PromotionWriteIn":
        if self.kind == "promotion":
            if self.discount_type == "none":
                raise ValueError(
                    "Khuyến mãi phải chọn mức giảm theo phần trăm (%) hoặc số tiền (VNĐ)."
                )
            if not self.conditions:
                raise ValueError("Khuyến mãi bắt buộc có điều kiện áp dụng.")
        if self.discount_type == "percent" and not (1 <= self.discount_value <= 100):
            raise ValueError("Mức giảm phần trăm phải nằm trong khoảng 1 đến 100.")
        if self.discount_type == "amount_vnd" and self.discount_value <= 0:
            raise ValueError("Mức giảm theo số tiền phải là số nguyên dương (> 0 VNĐ).")
        if self.discount_type == "none" and self.discount_value != 0:
            raise ValueError("Nội dung không giảm giá phải có giá trị giảm bằng 0.")
        return self


class PromotionUpdateIn(PromotionWriteIn):
    expected_revision: StrictInt | None = Field(default=None, ge=1)


class PromotionSubmitIn(BaseModel):
    expected_revision: StrictInt | None = Field(default=None, ge=1)


class PromotionWithdrawIn(BaseModel):
    reason: str = Field(default="", max_length=500)


class PromotionApproveIn(BaseModel):
    revision_id: str | None = Field(default=None, max_length=64)
    expected_revision: StrictInt | None = Field(default=None, ge=1)
    note: str = Field(default="", max_length=500)


class PromotionRejectIn(BaseModel):
    revision_id: str | None = Field(default=None, max_length=64)
    expected_revision: StrictInt | None = Field(default=None, ge=1)
    reason: str = Field(min_length=1, max_length=1000)

    @field_validator("reason")
    @classmethod
    def _clean_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Lý do từ chối là bắt buộc và không được để trống.")
        return cleaned


class PromotionSuspendIn(BaseModel):
    reason: str = Field(min_length=1, max_length=1000)

    @field_validator("reason")
    @classmethod
    def _clean_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Lý do tạm ngưng là bắt buộc và không được để trống.")
        return cleaned


class PromotionRevisionOut(BaseModel):
    id: str
    promotion_id: str
    revision_number: int
    kind: str
    title: str
    description: str
    discount_type: str
    discount_value: int
    discount_label: str
    conditions: str
    image_url: str
    starts_at: datetime
    ends_at: datetime
    starts_at_vn: str
    ends_at_vn: str
    status: str
    validity_state: Literal["upcoming", "active", "expired"]
    submitted_by: str | None = None
    submitted_at: datetime | None = None
    reviewed_by: str | None = None
    reviewed_at: datetime | None = None
    decision_reason: str = ""
    created_by: str
    created_at: datetime
    updated_at: datetime


class PromotionAuditOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    revision_id: str
    revision_number: int
    action: str
    from_status: str | None = None
    to_status: str
    actor_id: str
    actor_role: str
    reason: str
    created_at: datetime


class StaffPromotionOut(BaseModel):
    id: str
    venue_id: str
    venue_name: str
    venue_status: str
    kind: str
    lifecycle_status: str
    has_published_version: bool
    is_public_active: bool
    published_revision: PromotionRevisionOut | None = None
    latest_revision: PromotionRevisionOut
    revisions: list[PromotionRevisionOut] = Field(default_factory=list)
    audits: list[PromotionAuditOut] = Field(default_factory=list)
    created_by: str
    created_at: datetime
    updated_at: datetime
    updated_by: str
    is_sample: bool
    sample_label: str


class PublicPromotionListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[PublicPromotionOut]


class PartnerPromotionListResponse(BaseModel):
    venue_id: str
    venue_name: str
    venue_status: str
    total: int
    items: list[StaffPromotionOut]


class AdminPromotionListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    pending_count: int
    items: list[StaffPromotionOut]


def _validate_safe_url(value: str, field_label: str) -> str:
    cleaned = value.strip()
    if cleaned and not cleaned.startswith(("https://", "http://", "/")):
        raise ValueError(
            f"{field_label} phải là đường dẫn http(s):// hoặc đường dẫn tương đối hợp lệ."
        )
    return cleaned


_PRICE_NUM_PATTERN = r"(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|tr|triệu|đ|d|vnd)?"
_PRICE_RANGE_RE = re.compile(
    rf"{_PRICE_NUM_PATTERN}\s*(?:-|–|—|đến|tới)\s*{_PRICE_NUM_PATTERN}",
    re.IGNORECASE,
)
_PRICE_SINGLE_RE = re.compile(_PRICE_NUM_PATTERN, re.IGNORECASE)


def _scale_price_token(num_raw: str, unit_raw: str | None) -> int:
    unit = (unit_raw or "").casefold()
    if unit in ("k", "nghìn", "ngàn"):
        return round(float(num_raw.replace(",", ".")) * 1_000)
    if unit in ("tr", "triệu"):
        return round(float(num_raw.replace(",", ".")) * 1_000_000)
    if re.fullmatch(r"\d{1,3}(?:[.,]\d{3})+", num_raw):
        return int(num_raw.replace(".", "").replace(",", ""))
    val = round(float(num_raw.replace(",", ".")))
    return val if val >= 1_000 else 0


def parse_price_range(price_range: str) -> tuple[int, int]:
    """Derive (min_budget_vnd, max_budget_vnd) from a display price range string."""
    text = price_range.strip()
    if not text:
        return 0, 0
    range_match = _PRICE_RANGE_RE.search(text)
    if range_match:
        u1 = range_match.group(2) or range_match.group(4)
        u2 = range_match.group(4) or range_match.group(2)
        lo = _scale_price_token(range_match.group(1), u1)
        hi = _scale_price_token(range_match.group(3), u2)
        if lo > 0 and hi > 0:
            return min(lo, hi), max(lo, hi)
    single_match = _PRICE_SINGLE_RE.search(text)
    if single_match:
        val = _scale_price_token(single_match.group(1), single_match.group(2))
        if val > 0:
            if "dưới" in text.casefold() or "under" in text.casefold():
                return 0, val
            return val, val
    return 0, 0


class VenueWriteIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    tagline: str = Field(default="", max_length=300)
    description: str = Field(default="", max_length=3000)
    address: str = Field(default="", max_length=300)
    district: str = Field(default="", max_length=100)
    city: str = Field(default="TP. Hồ Chí Minh", max_length=100)
    cuisine: str = Field(default="", max_length=120)
    price_range: str = Field(default="", max_length=120)
    min_budget_vnd: StrictInt = Field(default=0, ge=0)
    max_budget_vnd: StrictInt = Field(default=0, ge=0)
    max_capacity: StrictInt = Field(default=0, ge=0, le=2000)
    cover_image: str = Field(default="", max_length=500)
    gallery_images: list[str] = Field(default_factory=list, max_length=10)
    amenities: list[str] = Field(default_factory=list, max_length=20)
    opening_hours: str = Field(default="", max_length=120)
    contact_phone: str = Field(default="", max_length=40)
    cancellation_policy: str = Field(
        default="Hủy miễn phí trước giờ hẹn ít nhất 2 tiếng.", max_length=300
    )

    @field_validator("name")
    @classmethod
    def _clean_name(cls, value: str) -> str:
        cleaned = " ".join(value.strip().split())
        if not cleaned:
            raise ValueError("Tên nhà hàng không được để trống.")
        return cleaned

    @field_validator(
        "tagline",
        "description",
        "address",
        "district",
        "city",
        "cuisine",
        "price_range",
        "opening_hours",
        "contact_phone",
        "cancellation_policy",
    )
    @classmethod
    def _strip_text(cls, value: str) -> str:
        return value.strip()

    @field_validator("opening_hours")
    @classmethod
    def _validate_opening_hours(cls, value: str) -> str:
        """Validate opening hours format HH:MM - HH:MM, same-day only."""
        if not value:
            return value
        match = re.fullmatch(r"([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)", value)
        if not match or match.group(1, 2) >= match.group(3, 4):
            raise ValueError("Giờ đóng cửa phải sau giờ mở cửa trong cùng ngày.")
        return value

    @field_validator("cover_image")
    @classmethod
    def _clean_cover_image(cls, value: str) -> str:
        return _validate_safe_url(value, "Ảnh bìa")

    @field_validator("gallery_images")
    @classmethod
    def _clean_gallery(cls, urls: list[str]) -> list[str]:
        cleaned_list: list[str] = []
        for raw in urls:
            url = _validate_safe_url(raw, "Ảnh thư viện")
            if url:
                cleaned_list.append(url)
        return cleaned_list

    @field_validator("amenities")
    @classmethod
    def _clean_amenities(cls, items: list[str]) -> list[str]:
        result: list[str] = []
        seen: set[str] = set()
        for raw in items:
            cleaned = " ".join(raw.strip().split())
            if not cleaned:
                continue
            resolved = resolve_amenity(cleaned)
            if resolved and resolved[0] == "wifi":
                cleaned = "Wi-Fi"
            key = cleaned.casefold()
            if key not in seen:
                seen.add(key)
                result.append(cleaned[:80])
        return result

    @model_validator(mode="after")
    def _validate_bounds(self) -> "VenueWriteIn":
        if self.max_budget_vnd < self.min_budget_vnd:
            raise ValueError(
                "Giá tối đa (max_budget_vnd) phải lớn hơn hoặc bằng giá tối thiểu (min_budget_vnd)."
            )
        if self.min_budget_vnd == 0 and self.max_budget_vnd == 0 and self.price_range:
            parsed_min, parsed_max = parse_price_range(self.price_range)
            if parsed_min > 0 or parsed_max > 0:
                self.min_budget_vnd = parsed_min
                self.max_budget_vnd = parsed_max
        if not self.city:
            self.city = "TP. Hồ Chí Minh"
        if not self.cancellation_policy:
            self.cancellation_policy = "Hủy miễn phí trước giờ hẹn ít nhất 2 tiếng."
        return self


class VenueUpdateIn(VenueWriteIn):
    expected_revision: StrictInt | None = Field(default=None, ge=1)


class VenueSubmitIn(BaseModel):
    expected_revision: StrictInt | None = Field(default=None, ge=1)


class VenueApproveIn(BaseModel):
    revision_id: str | None = Field(default=None, max_length=64)
    expected_revision: StrictInt | None = Field(default=None, ge=1)
    note: str = Field(default="", max_length=500)


class VenueReturnIn(BaseModel):
    revision_id: str | None = Field(default=None, max_length=64)
    expected_revision: StrictInt | None = Field(default=None, ge=1)
    reason: str = Field(min_length=1, max_length=1000)

    @field_validator("reason")
    @classmethod
    def _clean_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Lý do trả sửa là bắt buộc và không được để trống.")
        return cleaned


class VenueSuspendIn(BaseModel):
    reason: str = Field(min_length=1, max_length=1000)

    @field_validator("reason")
    @classmethod
    def _clean_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Lý do tạm ngưng là bắt buộc và không được để trống.")
        return cleaned


class VenueRevisionOut(BaseModel):
    id: str
    venue_id: str
    revision_number: int
    name: str
    tagline: str
    description: str
    address: str
    district: str
    city: str
    cuisine: str
    price_range: str
    min_budget_vnd: int
    max_budget_vnd: int
    max_capacity: int
    cover_image: str
    gallery_images: list[str] = Field(default_factory=list)
    amenities: list[str] = Field(default_factory=list)
    opening_hours: str
    contact_phone: str
    cancellation_policy: str
    status: str
    submitted_by: str | None = None
    submitted_at: datetime | None = None
    submitted_at_vn: str | None = None
    reviewed_by: str | None = None
    reviewed_at: datetime | None = None
    reviewed_at_vn: str | None = None
    decision_reason: str = ""
    missing_required_fields: list[str] = Field(default_factory=list)
    created_by: str
    created_at: datetime
    updated_at: datetime


class VenueAuditOut(BaseModel):
    id: str
    revision_id: str
    revision_number: int
    action: str
    from_status: str | None = None
    to_status: str
    actor_id: str
    actor_role: str
    reason: str
    created_at: datetime
    created_at_vn: str


class StaffVenueOut(BaseModel):
    id: str
    slug: str
    owner_user_id: str
    published_status: str
    lifecycle_status: str
    is_public: bool
    has_published_version: bool
    published_revision: VenueRevisionOut | None = None
    latest_revision: VenueRevisionOut
    revisions: list[VenueRevisionOut] = Field(default_factory=list)
    audits: list[VenueAuditOut] = Field(default_factory=list)
    created_by: str
    created_at: datetime
    updated_at: datetime
    updated_by: str
    is_sample: bool
    sample_label: str


class PartnerVenueListResponse(BaseModel):
    total: int
    items: list[StaffVenueOut]


class AdminVenueListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    pending_count: int
    returned_count: int
    approved_count: int
    draft_count: int
    items: list[StaffVenueOut]

