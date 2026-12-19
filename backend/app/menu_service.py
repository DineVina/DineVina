from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import ActorContext
from .availability_service import get_venue_or_404
from .models import DishModel, VenueModel
from .schemas import (
    DishCreateIn,
    DishUpdateIn,
    PartnerDishOut,
    PartnerMenuCategoryOut,
    PartnerMenuOut,
)

CANONICAL_MENU_CATEGORIES: tuple[str, ...] = (
    "Khai vị",
    "Món chính",
    "Món lẩu",
    "Món nướng",
    "Hải sản",
    "Món chay",
    "Món ăn kèm",
    "Tráng miệng",
    "Đồ uống",
    "Set menu / Combo",
)

LEGACY_SEED_CATEGORIES: tuple[str, ...] = (
    "Appetizer",
    "BBQ",
    "Beverage",
    "Dessert",
    "Dimsum hấp lồng tre",
    "Hotpot",
    "Hải sản cao cấp",
    "Khai vị thực dưỡng",
    "Lẩu chay",
    "Lẩu đặc sắc",
    "Main Course",
    "Món nóng Izakaya",
    "Món quay truyền thống",
    "Mỳ Ý & Hải sản",
    "Sashimi & Sushi",
    "Steak thượng hạng",
    "Thịt nướng than hoa",
    "Đặc sản Xứ Quảng",
)

_CATEGORY_LOOKUP: dict[str, str] = {
    item.casefold(): item
    for item in (*CANONICAL_MENU_CATEGORIES, *LEGACY_SEED_CATEGORIES)
}


def normalize_menu_category(raw_category: str) -> str:
    cleaned = " ".join(raw_category.strip().split())
    if not cleaned:
        raise ValueError("Danh mục món không được để trống.")
    canonical = _CATEGORY_LOOKUP.get(cleaned.casefold())
    if canonical is None:
        allowed = ", ".join(CANONICAL_MENU_CATEGORIES)
        raise ValueError(f"Danh mục không hợp lệ. Chọn một trong: {allowed}.")
    return canonical


def _api_error(status_code: int, code: str, message: str, **extra) -> None:
    detail = {"code": code, "message": message}
    detail.update(extra)
    raise HTTPException(status_code=status_code, detail=detail)


def ensure_strict_partner_venue_access(actor: ActorContext, venue_id: str) -> None:
    if actor.role != "partner_staff":
        _api_error(
            403,
            "FORBIDDEN_ROLE",
            "Chỉ tài khoản đối tác mới có quyền quản lý thực đơn.",
        )
    if venue_id not in actor.owned_venue_ids:
        _api_error(
            403,
            "VENUE_ACCESS_DENIED",
            "Bạn không có quyền chỉnh sửa thực đơn của nhà hàng này.",
            venue_id=venue_id,
        )


def _active_venue_dishes(db: Session, venue_id: str) -> list[DishModel]:
    stmt = (
        select(DishModel)
        .where(
            DishModel.venue_id == venue_id,
            DishModel.deleted_at.is_(None),
        )
        .order_by(
            DishModel.category_name.asc(),
            DishModel.is_signature.desc(),
            DishModel.name.asc(),
            DishModel.id.asc(),
        )
    )
    return list(db.scalars(stmt).all())


def _get_active_dish_or_404(
    db: Session, venue_id: str, dish_id: str, *, lock: bool = False
) -> DishModel:
    stmt = select(DishModel).where(
        DishModel.id == dish_id,
        DishModel.venue_id == venue_id,
        DishModel.deleted_at.is_(None),
    )
    if lock and db.bind is not None and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    dish = db.scalars(stmt).first()
    if dish is None:
        _api_error(
            404,
            "DISH_NOT_FOUND",
            "Không tìm thấy món ăn hoặc món đã bị xóa.",
            dish_id=dish_id,
            venue_id=venue_id,
        )
    assert dish is not None
    return dish


def _serialize_partner_menu(
    venue: VenueModel, dishes: list[DishModel]
) -> PartnerMenuOut:
    dishes_out = [PartnerDishOut.model_validate(d) for d in dishes]
    category_map: dict[str, list[PartnerDishOut]] = {}
    for dish in dishes_out:
        category_map.setdefault(dish.category_name, []).append(dish)
    categories_out = [
        PartnerMenuCategoryOut(category_name=cat_name, dishes=cat_dishes)
        for cat_name, cat_dishes in category_map.items()
    ]
    return PartnerMenuOut(
        venue_id=venue.id,
        venue_name=venue.name,
        venue_status=venue.status,
        available_categories=list(CANONICAL_MENU_CATEGORIES),
        dishes=dishes_out,
        menu_categories=categories_out,
    )


def list_partner_menu(
    db: Session, actor: ActorContext, venue_id: str
) -> PartnerMenuOut:
    ensure_strict_partner_venue_access(actor, venue_id)
    venue = get_venue_or_404(db, venue_id)
    dishes = _active_venue_dishes(db, venue_id)
    return _serialize_partner_menu(venue, dishes)


def create_partner_dish(
    db: Session, actor: ActorContext, venue_id: str, payload: DishCreateIn
) -> PartnerDishOut:
    ensure_strict_partner_venue_access(actor, venue_id)
    get_venue_or_404(db, venue_id)
    now = datetime.now(UTC)
    dish_id = f"d-{venue_id[-8:]}-{uuid4().hex[:8]}"
    dish = DishModel(
        id=dish_id,
        venue_id=venue_id,
        category_name=payload.category_name,
        name=payload.name,
        description=payload.description,
        price_vnd=payload.price_vnd,
        image_url=payload.image_url,
        dietary_tags=payload.dietary_tags,
        is_signature=payload.is_signature,
        is_available=payload.is_available,
        revision=1,
        deleted_at=None,
        created_at=now,
        updated_at=now,
        updated_by=actor.user_id,
    )
    db.add(dish)
    db.commit()
    db.refresh(dish)
    return PartnerDishOut.model_validate(dish)


def update_partner_dish(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    dish_id: str,
    payload: DishUpdateIn,
) -> PartnerDishOut:
    ensure_strict_partner_venue_access(actor, venue_id)
    get_venue_or_404(db, venue_id)
    dish = _get_active_dish_or_404(db, venue_id, dish_id, lock=True)
    if (
        payload.expected_revision is not None
        and dish.revision != payload.expected_revision
    ):
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Món ăn vừa được cập nhật ở nơi khác. Vui lòng tải lại trước khi lưu.",
            dish_id=dish_id,
            current_revision=dish.revision,
            expected_revision=payload.expected_revision,
        )

    dish.category_name = payload.category_name
    dish.name = payload.name
    dish.description = payload.description
    dish.price_vnd = payload.price_vnd
    dish.image_url = payload.image_url
    dish.dietary_tags = payload.dietary_tags
    dish.is_signature = payload.is_signature
    dish.is_available = payload.is_available
    dish.revision += 1
    dish.updated_at = datetime.now(UTC)
    dish.updated_by = actor.user_id

    db.commit()
    db.refresh(dish)
    return PartnerDishOut.model_validate(dish)


def delete_partner_dish(
    db: Session,
    actor: ActorContext,
    venue_id: str,
    dish_id: str,
    expected_revision: int | None = None,
) -> PartnerDishOut:
    ensure_strict_partner_venue_access(actor, venue_id)
    get_venue_or_404(db, venue_id)
    dish = _get_active_dish_or_404(db, venue_id, dish_id, lock=True)
    if expected_revision is not None and dish.revision != expected_revision:
        _api_error(
            409,
            "REVISION_CONFLICT",
            "Món ăn vừa được cập nhật ở nơi khác. Vui lòng tải lại trước khi xóa.",
            dish_id=dish_id,
            current_revision=dish.revision,
            expected_revision=expected_revision,
        )

    now = datetime.now(UTC)
    dish.deleted_at = now
    dish.revision += 1
    dish.updated_at = now
    dish.updated_by = actor.user_id

    db.commit()
    db.refresh(dish)
    return PartnerDishOut.model_validate(dish)
