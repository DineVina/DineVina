"""Seed exactly 1,000 approved venues in a fresh, loopback-only benchmark database."""

from app.database import Base, SessionLocal, engine
from app.models import DishModel, VenueModel
from app.seed import load_fixture_data
from sqlalchemy import insert, select

LABEL = "Synthetic sample — F3 PERF-01"
VENUE_COUNT = 1_000
DISTRICTS = ("Quận 1", "District 1", "Quận 3", "District 3", "Quận 7", "District 7")
CUISINES = ("Ẩm thực Việt", "Vietnamese", "Ẩm thực Nhật", "Japanese", "Lẩu", "Hotpot")


def main() -> None:
    if (
        engine.dialect.name != "postgresql"
        or engine.url.host != "127.0.0.1"
        or engine.url.database != "dinevina_perf01"
        or engine.url.username != "dinevina_perf01"
    ):
        raise SystemExit("Expected the disposable dinevina_perf01 PostgreSQL database on loopback.")

    Base.metadata.create_all(engine)
    # Reserve the built-in IDs so the normal app startup can seed related rows
    # without introducing additional venues into the benchmark population.
    builtin_ids = [item["id"] for item in load_fixture_data()["venues"]]
    venues = []
    dishes = []
    for index in range(VENUE_COUNT):
        slug = f"perf01-{index + 1:04}"
        venue_id = builtin_ids[index] if index < len(builtin_ids) else slug
        venues.append({
            "id": venue_id,
            "slug": slug,
            "name": f"Mẫu PERF-01 Bếp Sài Gòn {index + 1:04}",
            "address": f"{index + 1} Đường dữ liệu mẫu",
            "district": DISTRICTS[index % len(DISTRICTS)],
            "cuisine": CUISINES[(index // len(DISTRICTS)) % len(CUISINES)],
            "price_range": "150.000–450.000đ",
            "min_budget_vnd": 150_000 + 25_000 * (index % 5),
            "max_budget_vnd": 450_000,
            "max_capacity": 12 + index % 49,
            "rating": 3.5 + (index % 16) / 10,
            "review_count": index % 257,
            "amenities": [
                ("Phòng riêng" if index % 2 == 0 else "Private Room"),
                "Free WiFi",
            ] if index % 4 != 0 else ["Free WiFi"],
            "status": "approved",
            "is_sample": True,
            "sample_label": LABEL,
        })
        for dish_index, name in enumerate(("Cơm mẫu", "Gỏi mẫu", "Canh mẫu")):
            dishes.append({
                "id": f"{slug}-dish-{dish_index + 1}",
                "venue_id": venue_id,
                "name": name,
                "price_vnd": 60_000 + 25_000 * dish_index,
            })

    with SessionLocal.begin() as db:
        if db.scalar(select(VenueModel.id).limit(1)) is not None:
            raise SystemExit("The benchmark requires a fresh database with no venues.")
        db.execute(insert(VenueModel), venues)
        db.execute(insert(DishModel), dishes)
    print(f"Seeded {len(venues)} labeled venues and {len(dishes)} synthetic dishes.")


if __name__ == "__main__":
    main()
