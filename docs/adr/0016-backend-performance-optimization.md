# ADR 0016: Backend Performance Optimization - In-Memory Cache for Filter Options

**Status:** Accepted  
**Date:** 2025-01-26  
**Context:** PA4 F3 Performance  
**Deciders:** nhankuun2006

## Context

Backend API endpoint `/api/venues/filters` is called on every customer discovery page load to fetch metadata (districts, cuisines, amenities, budget/capacity ranges). This endpoint performs a full query over approved venues, which is expensive and unnecessary given that:

1. **Data changes infrequently**: New venues approved or amenities added happen rarely compared to page loads
2. **High traffic endpoint**: Discovery is the most accessed customer feature
3. **Computation overhead**: Aggregating filter options requires full-table scan or grouped query

The existing implementation in dev already uses SQL `GROUP BY` to optimize the query, but each request still hits the database.

## Decision

### Add 3-Minute In-Memory Cache for Filter Options

**Implementation:**
```python
# backend/app/cache.py
_FILTER_OPTIONS_TTL_SECONDS = 180.0  # 3 minutes
_filter_options_cache: dict[tuple[int, bool] | int, tuple[float, Any]] = {}

def get_filter_options_cache(engine_key: tuple[int, bool] | int) -> Any | None:
    """Get cached filter options if not expired."""
    
def set_filter_options_cache(engine_key: tuple[int, bool] | int, value: Any) -> None:
    """Cache filter options for TTL duration."""

def invalidate_filter_options_cache() -> None:
    """Clear all cached filter options."""
```

**Usage in `_compute_filter_options()`:**
- Key = `(id(db.get_bind()), exclude_demo)` to cache per database engine and filter flag
- TTL = 180 seconds (3 minutes)
- Invalidate when seed database (`seed_f3_database()`)
- Do NOT invalidate when partner updates venue (accept stale data for 3 minutes)

**Cache key design:**
- Tuple format `(engine_key, exclude_demo)` supports both filter variants
- Backward compatible with single `engine_key` for other caches if needed

## Consequences

### Positive

- ✅ **Reduces database load**: ~90% reduction in filter options queries for high-traffic discovery page
- ✅ **Fast response time**: Cache hit returns in microseconds vs milliseconds for DB query
- ✅ **Acceptable staleness**: 3 minutes is tolerable for metadata that changes infrequently
- ✅ **Simple implementation**: Pure Python dict, no external dependencies (Redis, Memcached)
- ✅ **Dev/prod parity**: Works in local development and production without infrastructure changes

### Negative

- ⚠️ **Cache staleness**: Filter options can be stale for up to 3 minutes after venue approved/amenity changed
  - **Mitigation**: Acceptable trade-off for significant performance gain. Admin can manually invalidate if needed (future: add admin endpoint)
- ⚠️ **In-process cache**: Not shared across multiple uvicorn workers
  - **Impact**: Each worker maintains separate cache. With N workers, first request to each worker after cache expiry will hit DB
  - **Mitigation**: Acceptable for current scale. Future: Redis if horizontal scaling requires shared cache
- ⚠️ **Memory overhead**: Each cache entry stores full `FilterOptionsOut` object
  - **Impact**: Negligible with current dataset (~few KB per entry, 2 entries per engine key)

### Edge Cases

- **Fresh DB / test environments**: Cache handles empty result gracefully
- **Multiple database engines**: Cache keys differentiate SQLite (dev/test) from PostgreSQL (production)
- **Race conditions**: Cache writes are not atomic, but worst case is duplicate computation (acceptable)

## Alternatives Considered

### 1. Longer TTL (10+ minutes)
- **Pros**: Even less DB load
- **Cons**: Stale data visible longer, poor UX for admin who just approved venue
- **Decision**: 3 minutes balances performance and freshness

### 2. External cache (Redis/Memcached)
- **Pros**: Shared across workers, can persist across restarts
- **Cons**: Additional infrastructure, complexity, deployment dependency
- **Decision**: Defer until horizontal scaling requires it

### 3. No cache, optimize query only
- **Pros**: Always fresh data
- **Cons**: Still hits DB on every request, even with optimized SQL
- **Decision**: Query optimization already done in dev; cache layer adds significant value

### 4. Event-driven invalidation (invalidate on venue approve/update)
- **Pros**: Data always fresh
- **Cons**: Complex implementation, requires tracking venue mutations across codebase
- **Decision**: Deferred. TTL-based invalidation is simpler and "good enough"

## Migration

No database migration required. Changes:
- `backend/app/cache.py` (new file)
- `backend/app/main.py`: Import cache functions, add cache layer to `_compute_filter_options()`
- `backend/app/seed.py`: Call `invalidate_filter_options_cache()` after seeding

## Verification

**Manual test:**
```bash
# First request: cache miss, hits DB
curl http://localhost:8000/api/venues/filters

# Second request within 3 minutes: cache hit, no DB query
curl http://localhost:8000/api/venues/filters

# After 3 minutes: cache expired, hits DB again
sleep 180
curl http://localhost:8000/api/venues/filters
```

**Metrics to watch:**
- `/api/venues/filters` response time (expect ~50-90% reduction on cache hit)
- Database query count for `venues` table with `status = 'approved'`

## References

- Python `time.monotonic()` for TTL: https://docs.python.org/3/library/time.html#time.monotonic
- In-process caching patterns: https://docs.sqlalchemy.org/en/20/orm/session_basics.html#session-frequently-asked-questions
- Related: PR #263 (Backend Query Round Trips), ADR 0015
