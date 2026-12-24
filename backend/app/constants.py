"""Shared backend business defaults and protocol constants."""

from datetime import time, timedelta

# F5, F6, F7 and F9 share a fixed service slot duration.
SLOT_GRANULARITY_MINUTES = 30
SLOT_STEP = timedelta(minutes=SLOT_GRANULARITY_MINUTES)
SLOT_TIME_PATTERN = rf"^([01]\d|2[0-3]):(00|{SLOT_GRANULARITY_MINUTES:02d})$"
SLOT_END_TIME_PATTERN = rf"^(([01]\d|2[0-3]):(00|{SLOT_GRANULARITY_MINUTES:02d})|24:00)$"

# These reservation policies can change independently of the slot duration.
RESERVATION_RESPONSE_MINUTES = 30
RESERVATION_EXPIRY_SWEEP_SECONDS = 60
RESERVATION_ARRIVAL_GRACE_MINUTES = 30
RESERVATION_CHECKIN_WINDOW_MINUTES = 30
RESERVATION_CANCELLATION_HOURS = 2

DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 50

DEFAULT_VENUE_CAPACITY = 20
DEFAULT_SLOT_CAPACITY_LIMIT = 40
MAX_RESERVATION_PARTY_SIZE = 50
DEFAULT_OPERATING_HOURS = (time(10, 0), time(22, 0))

SMTP_HOST = "smtp.gmail.com"
SMTP_PORT = 587
SMTP_TIMEOUT_SECONDS = 20
EMAIL_MAX_ATTEMPTS = 5
# Older expiry notices no longer help anyone, e.g. after the mail worker was off.
EXPIRY_EMAIL_MAX_AGE_HOURS = 24
