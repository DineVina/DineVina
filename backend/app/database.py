import os
from collections.abc import Generator

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, declarative_base, sessionmaker

DEFAULT_SQLITE_URL = "sqlite:///./dinevina_f3.db"


def get_database_url() -> str:
    url = os.getenv("DATABASE_URL", DEFAULT_SQLITE_URL).strip()
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://", 1)
    return url


def build_engine(db_url: str | None = None) -> Engine:
    target_url = db_url or get_database_url()
    if target_url.startswith("sqlite"):
        return create_engine(
            target_url,
            connect_args={"check_same_thread": False},
            future=True,
        )
    # Avoid an extra SELECT 1 round trip on every request (pool_pre_ping) on
    # high-latency links. Recycle idle connections and rely on TCP keepalives
    # so connections do not outlive a restarted tunnel/database.
    return create_engine(
        target_url,
        pool_pre_ping=False,
        pool_recycle=300,
        pool_size=10,
        max_overflow=20,
        connect_args={
            "keepalives": 1,
            "keepalives_idle": 30,
            "keepalives_interval": 10,
            "keepalives_count": 3,
        },
        future=True,
    )


engine = build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
