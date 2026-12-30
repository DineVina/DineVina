# F2 Amenity & Opening Hours Validation

**Feature:** PA4 F2 - Venue Onboarding Validation  
**Date:** 2025-01-26  
**Status:** Implemented

## Overview

Thêm validation cho partner venue onboarding form để đảm bảo data quality:

1. **Amenity validation**: Chỉ cho phép tiện ích đã có trong approved venues
2. **Opening hours format validation**: Enforce `HH:MM - HH:MM` với close > open (same-day only)

## Amenity Validation

### Business Logic

Partner chỉ được chọn amenities từ whitelist động:
- Whitelist = tập hợp tất cả amenities từ **approved venues** hiện có
- Khi tạo/cập nhật venue draft, amenities phải thuộc whitelist
- Amenities cũ của chính venue đang cập nhật vẫn được giữ lại (backward compatibility)

### Implementation

```python
# backend/app/onboarding_service.py
def _validate_amenities(db: Session, amenities: list[str], existing: list[str] | None = None) -> None:
    """Validate amenities against approved venue amenities."""
    if not amenities:
        return
    approved = db.scalars(select(VenueModel.amenities).where(VenueModel.status == "approved"))
    available = [item for group in approved for item in (group or [])] + (existing or [])
    allowed = {resolved[0] for item in available if (resolved := resolve_amenity(item))}
    if any((resolved := resolve_amenity(item)) is None or resolved[0] not in allowed for item in amenities):
        _api_error(422, "INVALID_AMENITY", "Vui lòng chọn tiện ích trong danh sách có sẵn.")
```

**Usage:**
- `create_partner_venue_draft()`: validate amenities khi tạo mới
- `update_partner_venue_draft()`: validate amenities khi cập nhật, cho phép giữ amenities cũ

### Error Response

```json
{
  "code": "INVALID_AMENITY",
  "message": "Vui lòng chọn tiện ích trong danh sách có sẵn."
}
```

HTTP status: **422 Unprocessable Entity**

## Opening Hours Validation

### Business Logic

Format `opening_hours` phải tuân theo:
- Pattern: `HH:MM - HH:MM` (24-hour format)
- Hours: `00-23`, Minutes: `00-59`
- **Close time phải sau open time** (same-day only)
- Empty string allowed (default: `10:00 - 22:00`)

**Không hỗ trợ overnight hours** (e.g., `22:00 - 02:00`) vì:
- Legacy field chỉ dùng display, không dùng cho availability calculation
- F7 structured model (`VenueOperatingHoursModel`) đã handle cross-day với `day_of_week` riêng
- Hiện tại không có venue nào dùng overnight hours

### Implementation

```python
# backend/app/schemas.py
@field_validator("opening_hours")
@classmethod
def _validate_opening_hours(cls, value: str) -> str:
    value = value.strip()
    if not value:
        return value
    match = re.fullmatch(r"([01]\d|2[0-3]):([0-5]\d)\s*-\s*([01]\d|2[0-3]):([0-5]\d)", value)
    if not match or match.group(1, 2) >= match.group(3, 4):
        raise ValueError("Giờ đóng cửa phải sau giờ mở cửa trong cùng ngày.")
    return value
```

Applied to: `VenueWriteIn`, `VenueUpdateIn`, `VenueRevisionHistoryItem`

### Valid Examples

```
10:00 - 22:00  ✅
08:30 - 23:30  ✅
00:00 - 23:59  ✅
11:00-14:00    ✅ (spaces optional)
                ✅ (empty allowed)
```

### Invalid Examples

```
22:00 - 02:00  ❌ (overnight not supported)
10:00 - 10:00  ❌ (close must be after open)
25:00 - 26:00  ❌ (invalid hour)
10-22          ❌ (missing minutes)
10:00-10:00AM  ❌ (12-hour format not supported)
```

### Error Response

```json
{
  "detail": [
    {
      "type": "value_error",
      "loc": ["body", "opening_hours"],
      "msg": "Value error, Giờ đóng cửa phải sau giờ mở cửa trong cùng ngày.",
      "input": "22:00 - 02:00"
    }
  ]
}
```

HTTP status: **422 Unprocessable Entity** (Pydantic validation error)

## Testing

### Unit Tests

Recommended additions:

```python
def test_amenity_validation_allows_approved_venue_amenities():
    # Create venue with amenity "WiFi miễn phí"
    # Try create another venue with same amenity → should succeed
    
def test_amenity_validation_rejects_unknown_amenity():
    # Try create venue with "Super fast 10Gbps fiber" → should fail 422
    
def test_amenity_validation_allows_existing_amenity_on_update():
    # Create venue with amenity "Parking"
    # Admin approves venue
    # Admin deprecates "Parking" from other venues
    # Partner updates venue → should still allow "Parking"

def test_opening_hours_validation_accepts_valid_formats():
    # "10:00 - 22:00", "08:30-23:30", "" → all succeed
    
def test_opening_hours_validation_rejects_overnight():
    # "22:00 - 02:00" → should fail 422
```

### Manual Testing

1. **Amenity validation:**
   ```bash
   curl -X POST http://localhost:8000/api/partner/venues \
     -H "X-User-Id: partner-test" \
     -H "X-User-Role: partner_staff" \
     -d '{"amenities": ["Unknown Amenity"], ...}'
   # Expected: 422 INVALID_AMENITY
   ```

2. **Opening hours validation:**
   ```bash
   curl -X POST http://localhost:8000/api/partner/venues \
     -H "X-User-Id: partner-test" \
     -H "X-User-Role: partner_staff" \
     -d '{"opening_hours": "22:00 - 02:00", ...}'
   # Expected: 422 validation error
   ```

## Migration

No database migration required. Validation only.

## Future Improvements

- **Overnight hours support**: Nếu cần, refactor để dùng F7 `VenueOperatingHoursModel` thay vì legacy string field
- **Amenity taxonomy management**: Admin UI để quản lý canonical amenity list thay vì derive từ approved venues
- **Opening hours picker**: Frontend time picker component thay vì free-text input

## References

- `backend/app/onboarding_service.py`: Business logic
- `backend/app/schemas.py`: Pydantic validation
- `backend/app/filter_taxonomy.py`: `resolve_amenity()` helper
- Related: F7 `VenueOperatingHoursModel` cho structured hours
