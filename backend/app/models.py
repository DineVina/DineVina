from datetime import UTC, date, datetime, time

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Time,
    UniqueConstraint,
    false,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .constants import (
    DEFAULT_VENUE_CAPACITY,
    SLOT_GRANULARITY_MINUTES,
)
from .database import Base


class VenueModel(Base):
    __tablename__ = "venues"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    slug: Mapped[str] = mapped_column(String(220), unique=True, nullable=False, index=True)
    tagline: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    address: Mapped[str] = mapped_column(String(300), nullable=False)
    district: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    city: Mapped[str] = mapped_column(String(100), nullable=False, default="TP. Hồ Chí Minh")
    cuisine: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    price_range: Mapped[str] = mapped_column(String(120), nullable=False)
    min_budget_vnd: Mapped[int] = mapped_column(Integer, nullable=False, index=True, default=0)
    max_budget_vnd: Mapped[int] = mapped_column(Integer, nullable=False, index=True, default=0)
    max_capacity: Mapped[int] = mapped_column(Integer, nullable=False, index=True, default=DEFAULT_VENUE_CAPACITY)
    rating: Mapped[float] = mapped_column(Float, nullable=False, default=4.5)
    review_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    cover_image: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    gallery_images: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    amenities: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    opening_hours: Mapped[str] = mapped_column(String(120), nullable=False, default="10:00 - 22:00")
    contact_phone: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    cancellation_policy: Mapped[str] = mapped_column(
        String(300),
        nullable=False,
        default="Hủy miễn phí trước giờ hẹn ít nhất 2 tiếng.",
    )
    available_slots: Mapped[list[dict]] = mapped_column(JSON, nullable=False, default=list)
    status: Mapped[str] = mapped_column(String(40), nullable=False, index=True, default="pending")
    owner_user_id: Mapped[str] = mapped_column(
        String(64), nullable=False, default="seed", index=True
    )
    published_revision_id: Mapped[str | None] = mapped_column(
        String(64), nullable=True, index=True
    )
    latest_revision_id: Mapped[str | None] = mapped_column(
        String(64), nullable=True, index=True
    )
    created_by: Mapped[str] = mapped_column(String(64), nullable=False, default="seed")
    updated_by: Mapped[str] = mapped_column(String(64), nullable=False, default="seed")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sample_label: Mapped[str] = mapped_column(
        String(160),
        nullable=False,
        default="Sample Data — PA3 Validated Fixture",
    )

    dishes: Mapped[list["DishModel"]] = relationship(
        "DishModel",
        back_populates="venue",
        cascade="all, delete-orphan",
        order_by="DishModel.id",
    )
    revisions: Mapped[list["VenueRevisionModel"]] = relationship(
        "VenueRevisionModel",
        back_populates="venue",
        cascade="all, delete-orphan",
        order_by="VenueRevisionModel.revision_number",
    )
    onboarding_audits: Mapped[list["VenueModerationAuditModel"]] = relationship(
        "VenueModerationAuditModel",
        back_populates="venue",
        cascade="all, delete-orphan",
        order_by="VenueModerationAuditModel.created_at",
    )


class VenueRevisionModel(Base):
    __tablename__ = "venue_revisions"
    __table_args__ = (
        UniqueConstraint("venue_id", "revision_number", name="uq_venue_revision_number"),
        Index("ix_venue_rev_lookup", "venue_id", "status"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    venue_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venues.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    tagline: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    address: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    district: Mapped[str] = mapped_column(String(100), nullable=False, default="")
    city: Mapped[str] = mapped_column(String(100), nullable=False, default="TP. Hồ Chí Minh")
    cuisine: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    price_range: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    min_budget_vnd: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_budget_vnd: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_capacity: Mapped[int] = mapped_column(Integer, nullable=False, default=DEFAULT_VENUE_CAPACITY)
    cover_image: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    gallery_images: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    amenities: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    opening_hours: Mapped[str] = mapped_column(String(120), nullable=False, default="10:00 - 22:00")
    contact_phone: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    cancellation_policy: Mapped[str] = mapped_column(
        String(300),
        nullable=False,
        default="Hủy miễn phí trước giờ hẹn ít nhất 2 tiếng.",
    )
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="draft", index=True)
    submitted_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    reviewed_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    decision_reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_by: Mapped[str] = mapped_column(String(64), nullable=False, default="system")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )

    venue: Mapped["VenueModel"] = relationship("VenueModel", back_populates="revisions")


class VenueModerationAuditModel(Base):
    __tablename__ = "venue_moderation_audits"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    venue_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venues.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    revision_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venue_revisions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    from_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    to_status: Mapped[str] = mapped_column(String(40), nullable=False)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
        default=lambda: datetime.now(UTC),
    )

    venue: Mapped["VenueModel"] = relationship(
        "VenueModel", back_populates="onboarding_audits"
    )


class DishModel(Base):
    __tablename__ = "dishes"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    venue_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venues.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    category_name: Mapped[str] = mapped_column(String(120), nullable=False, default="Món chính")
    name: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    price_vnd: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    image_url: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    dietary_tags: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    is_signature: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    updated_by: Mapped[str] = mapped_column(
        String(64), nullable=False, default="seed"
    )

    venue: Mapped["VenueModel"] = relationship("VenueModel", back_populates="dishes")

class VenueAvailabilitySettingsModel(Base):
    __tablename__ = "venue_availability_settings"

    venue_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venues.id", ondelete="CASCADE"),
        primary_key=True,
    )
    default_slot_capacity: Mapped[int] = mapped_column(Integer, nullable=False)
    slot_granularity_minutes: Mapped[int] = mapped_column(
        Integer, nullable=False, default=SLOT_GRANULARITY_MINUTES
    )
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    updated_by: Mapped[str] = mapped_column(String(64), nullable=False, default="system")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )

    venue: Mapped["VenueModel"] = relationship("VenueModel")
    operating_hours: Mapped[list["VenueOperatingHoursModel"]] = relationship(
        "VenueOperatingHoursModel",
        back_populates="settings",
        cascade="all, delete-orphan",
        order_by="VenueOperatingHoursModel.day_of_week",
    )
    blocked_slots: Mapped[list["VenueBlockedSlotModel"]] = relationship(
        "VenueBlockedSlotModel",
        back_populates="settings",
        cascade="all, delete-orphan",
        order_by="VenueBlockedSlotModel.blocked_date",
    )


class VenueOperatingHoursModel(Base):
    __tablename__ = "venue_operating_hours"
    __table_args__ = (
        UniqueConstraint("venue_id", "day_of_week", name="uq_operating_hours_day"),
        Index("ix_operating_hours_venue_day", "venue_id", "day_of_week"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    venue_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venue_availability_settings.venue_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    day_of_week: Mapped[int] = mapped_column(Integer, nullable=False)
    open_time: Mapped[time] = mapped_column(Time, nullable=False)
    close_time: Mapped[time] = mapped_column(Time, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )

    settings: Mapped["VenueAvailabilitySettingsModel"] = relationship(
        "VenueAvailabilitySettingsModel", back_populates="operating_hours"
    )


class VenueBlockedSlotModel(Base):
    __tablename__ = "venue_blocked_slots"
    __table_args__ = (
        Index("ix_blocked_slots_lookup", "venue_id", "blocked_date", "status"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    venue_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venue_availability_settings.venue_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    blocked_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="Active")
    created_by: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    cancelled_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    settings: Mapped["VenueAvailabilitySettingsModel"] = relationship(
        "VenueAvailabilitySettingsModel", back_populates="blocked_slots"
    )


class ReservationModel(Base):
    __tablename__ = "reservations"
    __table_args__ = (
        Index(
            "ix_res_slot_lookup",
            "venue_id",
            "reserved_date",
            "reserved_time",
            "status",
        ),
        UniqueConstraint(
            "customer_id",
            "idempotency_key",
            name="uq_customer_idempotency",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    reservation_code: Mapped[str] = mapped_column(
        String(24), unique=True, nullable=False, index=True
    )
    venue_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venues.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    customer_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    customer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(32), nullable=False)
    customer_email: Mapped[str | None] = mapped_column(String(254), nullable=True)
    reserved_date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    reserved_time: Mapped[str] = mapped_column(String(5), nullable=False, index=True)
    party_size: Mapped[int] = mapped_column(Integer, nullable=False)
    special_requests: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    response_deadline: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    cancellation_deadline: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    venue: Mapped["VenueModel"] = relationship("VenueModel")
    status_history: Mapped[list["ReservationStatusHistoryModel"]] = relationship(
        "ReservationStatusHistoryModel",
        back_populates="reservation",
        cascade="all, delete-orphan",
        order_by="ReservationStatusHistoryModel.created_at",
    )


class ReservationStatusHistoryModel(Base):
    __tablename__ = "reservation_status_history"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    reservation_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("reservations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    from_state: Mapped[str | None] = mapped_column(String(32), nullable=True)
    to_state: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )

    reservation: Mapped["ReservationModel"] = relationship(
        "ReservationModel", back_populates="status_history"
    )


class EventInquiryModel(Base):
    __tablename__ = "event_inquiries"
    __table_args__ = (
        Index("ix_event_inquiries_dashboard", "venue_id", "status", "preferred_date"),
        UniqueConstraint(
            "customer_id",
            "idempotency_key",
            name="uq_event_inquiry_customer_idempotency",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    inquiry_code: Mapped[str] = mapped_column(
        String(24), unique=True, nullable=False, index=True
    )
    venue_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venues.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    customer_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    customer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(32), nullable=False)
    occasion: Mapped[str] = mapped_column(String(160), nullable=False)
    preferred_date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    preferred_time: Mapped[str] = mapped_column(String(5), nullable=False, default="19:00")
    party_size: Mapped[int] = mapped_column(Integer, nullable=False)
    budget_min_vnd: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    budget_max_vnd: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    special_needs: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    accepted_proposal_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    confirmed_proposal_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    closed_reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    cancellation_requested_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    cancellation_requested_role: Mapped[str | None] = mapped_column(String(32), nullable=True)
    cancellation_reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    cancellation_requested_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    cancellation_decision_reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    cancellation_decided_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    cancellation_decided_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_message_preview: Mapped[str] = mapped_column(
        String(300), nullable=False, default=""
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )

    venue: Mapped["VenueModel"] = relationship("VenueModel")


class EventProposalModel(Base):
    __tablename__ = "event_proposals"
    __table_args__ = (
        UniqueConstraint("inquiry_id", "version", name="uq_event_proposal_version"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    inquiry_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("event_inquiries.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    menu_summary: Mapped[str] = mapped_column(Text, nullable=False)
    area: Mapped[str] = mapped_column(String(200), nullable=False)
    price_vnd: Mapped[int] = mapped_column(Integer, nullable=False)
    terms: Mapped[str] = mapped_column(Text, nullable=False)
    event_date: Mapped[str] = mapped_column(String(10), nullable=False)
    start_time: Mapped[str] = mapped_column(String(5), nullable=False)
    end_time: Mapped[str] = mapped_column(String(5), nullable=False)
    seats_to_reserve: Mapped[int] = mapped_column(Integer, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_by: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class EventAllocationModel(Base):
    __tablename__ = "event_allocations"
    __table_args__ = (
        UniqueConstraint(
            "inquiry_id",
            "slot_date",
            "slot_time",
            name="uq_event_allocation_slot",
        ),
        Index(
            "ix_event_allocations_slot_lookup",
            "venue_id",
            "slot_date",
            "slot_time",
            "status",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    inquiry_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("event_inquiries.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    proposal_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("event_proposals.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    venue_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venues.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    slot_date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    slot_time: Mapped[str] = mapped_column(String(5), nullable=False)
    seats_reserved: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="Active")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    released_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    released_by: Mapped[str | None] = mapped_column(String(64), nullable=True)


class EventActivityModel(Base):
    __tablename__ = "event_activities"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    inquiry_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("event_inquiries.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    action: Mapped[str] = mapped_column(String(48), nullable=False)
    from_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    to_status: Mapped[str | None] = mapped_column(String(40), nullable=True)
    proposal_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    message: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )



class CancellationEmailModel(Base):
    __tablename__ = "cancellation_emails"

    reservation_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("reservations.id", ondelete="CASCADE"), primary_key=True
    )
    recipient: Mapped[str] = mapped_column(String(254), nullable=False)
    recipient_verified: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=false()
    )
    partner_name: Mapped[str] = mapped_column(String(120), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ReservationExpiryEmailModel(Base):
    """One queued expiry notice per recipient; the key prevents duplicates."""

    __tablename__ = "reservation_expiry_emails"
    __table_args__ = (
        Index("ix_reservation_expiry_emails_due", "status", "next_attempt_at"),
    )

    reservation_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("reservations.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    audience: Mapped[str] = mapped_column(String(16), nullable=False)
    recipient: Mapped[str] = mapped_column(String(254), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class PromotionModel(Base):
    __tablename__ = "promotions"
    __table_args__ = (
        Index("ix_promotions_venue_status", "venue_id", "lifecycle_status"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    venue_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venues.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    kind: Mapped[str] = mapped_column(
        String(32), nullable=False, default="promotion", index=True
    )
    lifecycle_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="draft", index=True
    )
    published_revision_id: Mapped[str | None] = mapped_column(
        String(64), nullable=True, index=True
    )
    latest_revision_id: Mapped[str | None] = mapped_column(
        String(64), nullable=True, index=True
    )
    created_by: Mapped[str] = mapped_column(String(64), nullable=False, default="system")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    updated_by: Mapped[str] = mapped_column(String(64), nullable=False, default="system")
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sample_label: Mapped[str] = mapped_column(String(160), nullable=False, default="")

    venue: Mapped["VenueModel"] = relationship("VenueModel")
    revisions: Mapped[list["PromotionRevisionModel"]] = relationship(
        "PromotionRevisionModel",
        back_populates="promotion",
        cascade="all, delete-orphan",
        order_by="PromotionRevisionModel.revision_number",
    )
    audits: Mapped[list["PromotionModerationAuditModel"]] = relationship(
        "PromotionModerationAuditModel",
        back_populates="promotion",
        cascade="all, delete-orphan",
        order_by="PromotionModerationAuditModel.created_at",
    )


class PromotionRevisionModel(Base):
    __tablename__ = "promotion_revisions"
    __table_args__ = (
        UniqueConstraint(
            "promotion_id", "revision_number", name="uq_promotion_revision_number"
        ),
        Index("ix_promo_rev_lookup", "promotion_id", "status"),
        Index("ix_promo_rev_window", "status", "starts_at", "ends_at"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    promotion_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("promotions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False, default="promotion")
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    discount_type: Mapped[str] = mapped_column(
        String(24), nullable=False, default="none"
    )
    discount_value: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    conditions: Mapped[str] = mapped_column(Text, nullable=False, default="")
    image_url: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    starts_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    ends_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="draft", index=True
    )
    submitted_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    submitted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    reviewed_by: Mapped[str | None] = mapped_column(String(64), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    decision_reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_by: Mapped[str] = mapped_column(String(64), nullable=False, default="system")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )

    promotion: Mapped["PromotionModel"] = relationship(
        "PromotionModel", back_populates="revisions"
    )


class PromotionModerationAuditModel(Base):
    __tablename__ = "promotion_moderation_audits"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    promotion_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("promotions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    revision_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("promotion_revisions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    from_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    to_status: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        index=True,
        default=lambda: datetime.now(UTC),
    )

    promotion: Mapped["PromotionModel"] = relationship(
        "PromotionModel", back_populates="audits"
    )


class UserModel(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    email: Mapped[str] = mapped_column(
        String(254), unique=True, nullable=False, index=True
    )
    phone: Mapped[str | None] = mapped_column(
        String(32), unique=True, nullable=True, index=True
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(
        String(32), nullable=False, default="customer", index=True
    )
    status: Mapped[str] = mapped_column(
        String(24), nullable=False, default="active", index=True
    )
    preferences: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    failed_login_attempts: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0
    )
    locked_until: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    token_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )

    venue_memberships: Mapped[list["UserVenueMembershipModel"]] = relationship(
        "UserVenueMembershipModel",
        back_populates="user",
        cascade="all, delete-orphan",
    )
    password_reset_tokens: Mapped[list["PasswordResetTokenModel"]] = relationship(
        "PasswordResetTokenModel",
        back_populates="user",
        cascade="all, delete-orphan",
    )


class UserVenueMembershipModel(Base):
    __tablename__ = "user_venue_memberships"
    __table_args__ = (
        UniqueConstraint("user_id", "venue_id", name="uq_user_venue_membership"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    user_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    venue_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("venues.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role: Mapped[str] = mapped_column(String(32), nullable=False, default="owner")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )

    user: Mapped["UserModel"] = relationship(
        "UserModel", back_populates="venue_memberships"
    )
    venue: Mapped["VenueModel"] = relationship("VenueModel")


class PasswordResetTokenModel(Base):
    __tablename__ = "password_reset_tokens"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, index=True)
    user_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    token_hash: Mapped[str] = mapped_column(
        String(64), unique=True, nullable=False, index=True
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    used_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )

    user: Mapped["UserModel"] = relationship(
        "UserModel", back_populates="password_reset_tokens"
    )


class EmailVerificationTokenModel(Base):
    __tablename__ = "email_verification_tokens"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
