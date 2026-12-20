"""Isolated Playwright application; fake verification mailbox, never deployed."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import app.email_verification as verification
from app.main import app
from fastapi import HTTPException

_mailbox: dict[str, str] = {}


def _capture(user, token):
    _mailbox[user.email] = token


verification._send_verification_email = _capture


@app.get("/__test__/verification-token")
def get_test_verification_token(email: str):
    if email not in _mailbox:
        raise HTTPException(status_code=404)
    return {"token": _mailbox[email]}
