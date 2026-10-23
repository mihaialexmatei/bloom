import psycopg
import pytest

from bloom.errors import MigrationError
from bloom.migrate import migrate


def test_rerun_applies_nothing(database_url: str) -> None:
    assert migrate(database_url) == []


def test_edited_migration_is_refused(database_url: str) -> None:
    with psycopg.connect(database_url, autocommit=True) as conn:
        original = conn.execute(
            "select checksum from schema_migration where version = '001_traces'"
        ).fetchone()
        assert original is not None
        conn.execute("update schema_migration set checksum = 'edited' where version = '001_traces'")
        try:
            with pytest.raises(MigrationError, match="001_traces.sql was edited"):
                migrate(database_url)
        finally:
            conn.execute(
                "update schema_migration set checksum = %s where version = '001_traces'",
                (original[0],),
            )
