import hashlib
from pathlib import Path
from typing import Any

import psycopg

from bloom.db import connect_kwargs
from bloom.errors import MigrationError
from bloom.settings import Settings

MIGRATIONS = Path(__file__).parent / "migrations"
LOCK_ID = 726_100_001


def migrate(database_url: str, **connect: Any) -> list[str]:
    applied: list[str] = []
    with psycopg.connect(database_url, autocommit=True, connect_timeout=10, **connect) as conn:
        # One runner at a time, even when several replicas or jobs start together.
        conn.execute("select pg_advisory_lock(%s)", (LOCK_ID,))
        try:
            conn.execute(
                "create table if not exists schema_migration ("
                " version text primary key,"
                " checksum text not null,"
                " applied_at timestamptz not null default now())"
            )
            rows = conn.execute("select version, checksum from schema_migration").fetchall()
            done: dict[str, str] = {version: checksum for version, checksum in rows}
            for path in sorted(MIGRATIONS.glob("*.sql")):
                sql = path.read_text()
                checksum = hashlib.sha256(sql.encode()).hexdigest()
                if path.stem in done:
                    if done[path.stem] != checksum:
                        raise MigrationError(f"{path.name} was edited after it was applied")
                    continue
                with conn.transaction():
                    conn.execute(sql)
                    conn.execute(
                        "insert into schema_migration (version, checksum) values (%s, %s)",
                        (path.stem, checksum),
                    )
                applied.append(path.stem)
        finally:
            conn.execute("select pg_advisory_unlock(%s)", (LOCK_ID,))
    return applied


if __name__ == "__main__":
    settings = Settings()
    for version in migrate(settings.database_url, **connect_kwargs(settings)):
        print(f"applied {version}")
