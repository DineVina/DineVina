"""Apply immutable SQL migrations to an existing PostgreSQL database."""

import hashlib
import json
import re
from pathlib import Path

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import Connection

from .database import get_database_url

ROOT = Path(__file__).resolve().parent
BASELINE = ROOT / "migration_baseline.json"
VERSIONS = ROOT.parent / "migrations" / "versions"
NAME = re.compile(r"^[0-9]{4}_[a-z0-9_]+\.sql$")
LOCK_ID = 4920536592744320521


def schema_snapshot(connection: Connection) -> dict:
    inspector = inspect(connection)
    result = {}
    for table in sorted(inspector.get_table_names(schema="public")):
        columns = [
            {"name": col["name"], "type": str(col["type"]),
             "nullable": col["nullable"], "default": col.get("default")}
            for col in inspector.get_columns(table, schema="public")
        ]
        foreign_keys = [
            {key: item.get(key) for key in (
                "constrained_columns", "referred_schema", "referred_table",
                "referred_columns", "options")}
            for item in inspector.get_foreign_keys(table, schema="public")
        ]
        indexes = [
            {key: item.get(key) for key in (
                "name", "column_names", "unique", "duplicates_constraint", "dialect_options")}
            for item in inspector.get_indexes(table, schema="public")
        ]
        unique = [
            {key: item.get(key) for key in ("name", "column_names")}
            for item in inspector.get_unique_constraints(table, schema="public")
        ]
        checks = [
            {key: item.get(key) for key in ("name", "sqltext")}
            for item in inspector.get_check_constraints(table, schema="public")
        ]
        result[table] = {
            "columns": columns,
            "primary_key": inspector.get_pk_constraint(table, schema="public").get("constrained_columns"),
            "foreign_keys": sorted(foreign_keys, key=str),
            "indexes": sorted(indexes, key=str),
            "unique_constraints": sorted(unique, key=str),
            "checks": sorted(checks, key=str),
        }
    return json.loads(json.dumps(result, default=str))


def create_baseline_schema(connection: Connection, baseline_path: Path = BASELINE) -> None:
    """Provision an empty PostgreSQL public schema matching the frozen baseline snapshot."""
    if connection.dialect.name != "postgresql":
        raise RuntimeError("Baseline schema bootstrap requires PostgreSQL")
    baseline = json.loads(baseline_path.read_text())
    pending = dict(baseline)
    ordered_tables: list[str] = []
    while pending:
        ready = sorted(
            table
            for table, spec in pending.items()
            if all(
                fk["referred_table"] in ordered_tables or fk["referred_table"] == table
                for fk in spec.get("foreign_keys", [])
            )
        )
        if not ready:
            raise RuntimeError("Cyclic foreign keys in migration baseline")
        for table in ready:
            ordered_tables.append(table)
            pending.pop(table)

    for table in ordered_tables:
        spec = baseline[table]
        clauses: list[str] = []
        for col in spec["columns"]:
            null_sql = " NOT NULL" if not col["nullable"] else ""
            default_sql = f" DEFAULT {col['default']}" if col.get("default") is not None else ""
            clauses.append(f'"{col["name"]}" {col["type"]}{null_sql}{default_sql}')
        if spec.get("primary_key"):
            pk_cols = ", ".join(f'"{c}"' for c in spec["primary_key"])
            clauses.append(f"PRIMARY KEY ({pk_cols})")
        for uq in spec.get("unique_constraints", []):
            uq_cols = ", ".join(f'"{c}"' for c in uq["column_names"])
            clauses.append(f'CONSTRAINT "{uq["name"]}" UNIQUE ({uq_cols})')
        for fk in spec.get("foreign_keys", []):
            src_cols = ", ".join(f'"{c}"' for c in fk["constrained_columns"])
            ref_cols = ", ".join(f'"{c}"' for c in fk["referred_columns"])
            ondelete = (fk.get("options") or {}).get("ondelete")
            ondelete_sql = f" ON DELETE {ondelete}" if ondelete else ""
            clauses.append(
                f'FOREIGN KEY ({src_cols}) REFERENCES "{fk["referred_table"]}" ({ref_cols}){ondelete_sql}'
            )
        connection.exec_driver_sql(f'CREATE TABLE "{table}" ({", ".join(clauses)})')
        for idx in spec.get("indexes", []):
            if idx.get("duplicates_constraint"):
                continue
            unique_sql = "UNIQUE " if idx.get("unique") else ""
            idx_cols = ", ".join(f'"{c}"' for c in idx["column_names"])
            connection.exec_driver_sql(
                f'CREATE {unique_sql}INDEX "{idx["name"]}" ON "{table}" ({idx_cols})'
            )


def apply_migrations(connection: Connection, versions: Path = VERSIONS) -> int:
    if connection.dialect.name != "postgresql":
        raise RuntimeError("Database migrations require PostgreSQL")
    if not versions.is_dir():
        raise RuntimeError("Migration directory is missing")
    files = sorted(versions.glob("*.sql"))
    if any(not NAME.fullmatch(path.name) for path in files):
        raise RuntimeError("Invalid migration filename; expected 0001_description.sql")
    numbers = [path.name[:4] for path in files]
    if len(numbers) != len(set(numbers)):
        raise RuntimeError("Duplicate migration number")
    migrations = [(p.name, hashlib.sha256(p.read_bytes()).hexdigest(), p.read_text()) for p in files]
    baseline = BASELINE.read_bytes()
    baseline_hash = hashlib.sha256(baseline).hexdigest()
    with connection.begin():
        connection.execute(text("SET LOCAL lock_timeout = '5s'"))
        connection.execute(text("SET LOCAL statement_timeout = '5min'"))
        if not connection.execute(text("SELECT pg_try_advisory_xact_lock(:id)"), {"id": LOCK_ID}).scalar_one():
            raise RuntimeError("Another database migration is already running")
        exists = inspect(connection).has_table("dinevina_schema_migrations", schema="public")
        if not exists:
            actual = schema_snapshot(connection)
            expected = json.loads(baseline)
            if actual != expected:
                changed = sorted(set(actual) ^ set(expected) | {
                    table for table in set(actual) & set(expected) if actual[table] != expected[table]
                })
                raise RuntimeError(f"Database does not match baseline; inspect tables: {', '.join(changed)}")
            connection.exec_driver_sql("""CREATE TABLE public.dinevina_schema_migrations (
                version TEXT PRIMARY KEY, checksum TEXT NOT NULL,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT now())""")
            connection.execute(text("INSERT INTO public.dinevina_schema_migrations (version, checksum) VALUES (:v, :c)"),
                               {"v": "baseline", "c": baseline_hash})
        rows = connection.execute(text("SELECT version, checksum FROM public.dinevina_schema_migrations ORDER BY version")).all()
        expected_history = [("baseline", baseline_hash)] + [(name, checksum) for name, checksum, _ in migrations]
        applied = dict(rows)
        if applied.get("baseline") != baseline_hash:
            raise RuntimeError("Missing or modified migration baseline")
        history = sorted((name, checksum) for name, checksum in rows if name != "baseline")
        if history != expected_history[1:1 + len(history)]:
            raise RuntimeError("Applied migration history is missing, reordered, or modified")
        count = 0
        for name, checksum, sql in migrations[len(history):]:
            connection.exec_driver_sql(sql)
            connection.execute(text("INSERT INTO public.dinevina_schema_migrations (version, checksum) VALUES (:v, :c)"),
                               {"v": name, "c": checksum})
            count += 1
    print(f"Database migrations committed: {count} applied", flush=True)
    return count


def main() -> None:
    engine = create_engine(get_database_url())
    try:
        with engine.connect() as connection:
            apply_migrations(connection)
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
