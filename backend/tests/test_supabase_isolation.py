from contextlib import nullcontext
from unittest.mock import Mock

from app import main, supabase_sync


def test_startup_and_status_do_not_contact_supabase(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", "https://example.invalid")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "test-only")
    monkeypatch.setattr(main, "_DB_INITIALIZED", False)
    monkeypatch.setattr(main.Base.metadata, "create_all", Mock())
    monkeypatch.setattr(main, "SessionLocal", lambda: nullcontext(Mock()))
    for name in (
        "seed_f3_database",
        "seed_f2_onboarding",
        "seed_f5_database",
        "seed_f7_availability_dashboard",
        "seed_f8_promotions",
    ):
        monkeypatch.setattr(main, name, Mock())
    client = Mock(side_effect=AssertionError("Supabase must remain isolated"))
    monkeypatch.setattr(supabase_sync, "_create_supabase_client", client)

    main.ensure_db_seeded()
    assert main.supabase_status() == {"enabled": False, "reason": "isolated"}
    client.assert_not_called()
