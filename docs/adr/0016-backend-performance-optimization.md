# ADR 0016: Backend Performance Optimization - Query Reduction & In-Memory Cache

**Status:** Accepted  
**Date:** 2025-01-26  
**Context:** PA4 F3 Performance  
**Deciders:** nhankuun2006

## Context

Backend API hiện có các vấn đề performance ảnh hưởng đến trải nghiệm người dùng:

1. **Discovery endpoint (`/api/venues/filter-options`) query overhead:**
   - Endpoint này được gọi mỗi khi customer mở trang discovery
   - Query **toàn bộ** approved venues + dishes để tính metadata (districts, cuisines, amenities, budget/capacity ranges)
   - Dữ liệu này **ít thay đổi** nhưng bị query lại mỗi request
   - Với nhiều concurrent users → nhiều full-table scan không cần thiết

2. **Venue listing N+1 query:**
   - `GET /api/venues` dùng `selectinload(VenueModel.dishes)` → tạo separate SELECT cho dishes
   - Với pagination 20 venues/page → 1 query venues + 20 queries dishes

3. **Venue detail N+1 query:**
   - `GET /api/venues/{id}` cũng dùng `selectinload` cho dishes

4. **Availability settings load overhead:**
   - `get_or_create_settings()` load settings riêng, sau đó lazy-load `operating_hours` và `blocked_slots`
   - Khi create settings mới: thêm settings → flush → loop add 7 operating_hours rows → commit → refresh

5. **GCP database connection latency:**
   - Database PostgreSQL self-hosted trên GCP (high-latency connection từ local dev/EC2)
   - `pool_pre_ping=True` thêm `SELECT 1` round trip mỗi request
   - Idle connections có thể stale khi SSH tunnel/database restart

## Decision

### 1. In-Memory Cache cho Filter Options

**Implementation:**
```python
# backend/app/cache.py
_FILTER_OPTIONS_TTL_SECONDS = 180.0  # 3 minutes
_filter_options_cache: dict[int, tuple[float, Any]] = {}

def get_filter_options_cache(engine_key: int) -> Any | None:
    """Get cached filter options if not expired."""
    
def set_filter_options_cache(engine_key: int, value: Any) -> None:
    """Cache filter options for TTL duration."""

def invalidate_filter_options_cache() -> None:
    """Clear all cached filter options."""
```

**Usage:**
- Key = `id(db.get_bind())` (per database engine)
- TTL = 180 giây (3 phút)
- Invalidate khi seed database
- Không invalidate khi partner update venue (accept stale data tối đa 3 phút)

**Trade-offs:**
- ✅ Giảm đáng kể database load cho endpoint được hit nhiều nhất
- ✅ Phù hợp với dữ liệu metadata hiếm thay đổi
- ⚠️ Stale data tối đa 3 phút khi venue mới approved/amenity thay đổi
- ⚠️ In-process cache: không share giữa workers (nếu dùng multi-worker uvicorn)

### 2. Optimize Venue Listing Query

**Before:**
```python
db.query(VenueModel)
  .options(selectinload(VenueModel.dishes))
  .filter(...)
```

**After:**
```python
# Batch load dishes cho page hiện tại
page_venue_ids = [venue.id for venue in paged_venues]
page_dishes = db.query(DishModel).filter(DishModel.venue_id.in_(page_venue_ids)).all()
dishes_by_venue = group_by(page_dishes, lambda d: d.venue_id)
```

Giảm từ `1 + N queries` xuống `2 queries` cho mỗi page.

### 3. Optimize Venue Detail Query

**Before:**
```python
db.query(VenueModel).options(selectinload(VenueModel.dishes)).first()
```

**After:**
```python
db.execute(
    select(VenueModel)
    .options(joinedload(VenueModel.dishes))
    .where(...)
).unique().scalars().first()
```

Giảm từ `2 queries` xuống `1 query` với LEFT JOIN.

### 4. Eager Load Availability Settings Relations

**Before:**
```python
settings = db.get(VenueAvailabilitySettingsModel, venue_id)
# Lazy load operating_hours, blocked_slots khi access
```

**After:**
```python
def _load_settings(db: Session, venue_id: str) -> VenueAvailabilitySettingsModel | None:
    return db.execute(
        select(VenueAvailabilitySettingsModel)
        .options(
            joinedload(VenueAvailabilitySettingsModel.operating_hours),
            joinedload(VenueAvailabilitySettingsModel.blocked_slots),
        )
        .where(VenueAvailabilitySettingsModel.venue_id == venue_id)
    ).unique().scalars().first()
```

**Create settings optimization:**
```python
# Before: add settings, flush, loop add hours, commit, refresh
# After: build hours list, assign to settings.operating_hours, add settings, commit
hours_rows = [VenueOperatingHoursModel(...) for day in range(7)]
settings = VenueAvailabilitySettingsModel(..., operating_hours=hours_rows, blocked_slots=[])
db.add(settings)
db.commit()  # SQLAlchemy tự cascade insert hours
```

Loại bỏ `db.flush()`, `db.refresh()`, và giảm overhead khi tạo settings mới.

### 5. Database Connection Pool Configuration

**Before:**
```python
create_engine(url, pool_pre_ping=True, future=True)
```

**After:**
```python
create_engine(
    url,
    pool_pre_ping=False,           # Tắt SELECT 1 overhead
    pool_recycle=300,              # Recycle idle connections sau 5 phút
    pool_size=10,                  # Base pool size
    max_overflow=20,               # Max concurrent connections
    connect_args={
        "keepalives": 1,           # Enable TCP keepalive
        "keepalives_idle": 30,     # Start keepalive after 30s idle
        "keepalives_interval": 10, # Keepalive probe interval
        "keepalives_count": 3,     # Max failed probes before disconnect
    },
    future=True,
)
```

**Rationale:**
- `pool_pre_ping=False`: Tránh overhead `SELECT 1` mỗi request (quan trọng với high-latency GCP connection)
- `pool_recycle=300`: Tự động recycle idle connections, tránh stale connection khi SSH tunnel/database restart
- TCP keepalives: Phát hiện broken connections sớm mà không cần application-level ping

## Consequences

### Positive

- ✅ **Filter options endpoint:** giảm ~90% database queries cho discovery page load
- ✅ **Venue listing:** giảm từ 21 queries xuống 2 queries mỗi page (20 venues)
- ✅ **Venue detail:** giảm từ 2 queries xuống 1 query
- ✅ **Availability settings:** eager load giảm lazy load overhead, create settings hiệu quả hơn
- ✅ **Database connection:** giảm round trip latency, tự động handle stale connections

### Negative

- ⚠️ **Cache staleness:** Filter options có thể stale tối đa 3 phút (acceptable trade-off)
- ⚠️ **In-process cache:** Không share giữa workers (future: Redis nếu scale horizontally)
- ⚠️ **Memory overhead:** Cache trong RAM (nhưng negligible với dataset hiện tại)

### Migration

Không có database migration. Chỉ code changes trong:
- `backend/app/cache.py` (new file)
- `backend/app/database.py`
- `backend/app/main.py`
- `backend/app/availability_service.py`
- `backend/app/seed.py`

## References

- SQLAlchemy relationship loading: https://docs.sqlalchemy.org/en/20/orm/queryguide/relationships.html
- PostgreSQL connection pooling: https://www.postgresql.org/docs/current/runtime-config-connection.html
- TCP keepalive: https://tldp.org/HOWTO/TCP-Keepalive-HOWTO/overview.html
