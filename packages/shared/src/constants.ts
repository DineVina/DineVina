// Values shared by the three portals. Keep API policy mirrors in sync with backend/app/constants.py.
export const SLOT_GRANULARITY_MINUTES = 30
export const RESERVATION_RESPONSE_MINUTES = 60
export const RESERVATION_ARRIVAL_GRACE_MINUTES = 30
export const RESERVATION_CHECKIN_WINDOW_MINUTES = 30
export const RESERVATION_CANCELLATION_HOURS = 2
export const DEFAULT_VENUE_CAPACITY = 20
export const MAX_RESERVATION_PARTY_SIZE = 50
export const EVENT_VENUE_CAPACITY_FALLBACK = 200
export const RESET_TOKEN_TTL_MINUTES = 30

export const DEFAULT_PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 50
export const STAFF_RESERVATION_PAGE_SIZE = 15
export const PARTNER_DASHBOARD_PAGE_SIZE = 8
export const HOME_PROMOTIONS_PAGE_SIZE = 6

const MINUTES_PER_HOUR = 60
const HOURS_PER_DAY = 24
export const SERVICE_TIME_SLOTS = Array.from(
  { length: (HOURS_PER_DAY * MINUTES_PER_HOUR) / SLOT_GRANULARITY_MINUTES },
  (_, index) => {
    const minutesSinceMidnight = index * SLOT_GRANULARITY_MINUTES
    const hour = String(Math.floor(minutesSinceMidnight / MINUTES_PER_HOUR)).padStart(2, '0')
    const minute = String(minutesSinceMidnight % MINUTES_PER_HOUR).padStart(2, '0')
    return `${hour}:${minute}`
  },
)
