"""Flyway-style migrations on top of Alembic.

run_migrations(): validate checksums of applied files, apply pending versions
(alembic upgrade head), record new checksums in ``schema_history`` and set up the
LangGraph checkpoint tables.
verify_migrations(): same validation but never applies; fails if anything is pending.
Both hold a Postgres advisory lock so concurrent instances never migrate at once.

Deploy step: ``python -m src.config.migration_config``
"""
import asyncio
import hashlib
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg import AsyncConnection
from psycopg.errors import UndefinedTable
from sqlalchemy import (
    Column,
    DateTime,
    MetaData,
    String,
    Table,
    func,
    insert,
    select,
    text,
)
from sqlalchemy.engine import Connection

from src.config.db_config import engine
from src.exception.migration_exceptions import (
    MigrationChecksumError,
    MigrationFileMissingError,
    MigrationPendingError,
)
from src.properties.app_properties import get_config

logger = logging.getLogger(__name__)

_PROJECT_ROOT = Path(__file__).resolve().parents[2]
_ALEMBIC_INI = _PROJECT_ROOT / "alembic.ini"
_LOCK_KEY = 7_340_001  # arbitrary app-wide advisory lock id for migrations

_history_metadata = MetaData()
schema_history = Table(
    "schema_history",
    _history_metadata,
    Column("revision", String(64), primary_key=True),
    Column("file_name", String(255), nullable=False),
    Column("checksum", String(64), nullable=False),
    Column("installed_on", DateTime(timezone=True), nullable=False, server_default=func.now()),
)


def _alembic_config() -> Config:
    return Config(str(_ALEMBIC_INI))


def _checksum(path: Path) -> str:
    # Normalize line endings so checkouts on different OSes produce the same checksum.
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def _local_scripts(cfg: Config) -> dict[str, Path]:
    scripts = ScriptDirectory.from_config(cfg)
    return {rev.revision: Path(rev.path) for rev in scripts.walk_revisions()}


def _validate(conn: Connection, local: dict[str, Path]) -> None:
    _history_metadata.create_all(conn)
    for row in conn.execute(select(schema_history)).mappings():
        path = local.get(row["revision"])
        if path is None or not path.exists():
            raise MigrationFileMissingError(row["revision"], row["file_name"])
        actual = _checksum(path)
        if actual != row["checksum"]:
            raise MigrationChecksumError(row["revision"], row["file_name"], row["checksum"], actual)


def _record_applied(conn: Connection, cfg: Config, local: dict[str, Path]) -> None:
    heads = MigrationContext.configure(conn).get_current_heads()
    recorded = set(conn.execute(select(schema_history.c.revision)).scalars())
    scripts = ScriptDirectory.from_config(cfg)
    # All revisions from base up to the current DB head(s) are applied.
    for rev in scripts.iterate_revisions(heads, "base"):
        if rev.revision in recorded:
            continue
        path = local[rev.revision]
        conn.execute(insert(schema_history).values(
            revision=rev.revision, file_name=path.name, checksum=_checksum(path),
        ))
        logger.info("Recorded migration %s (%s)", rev.revision, path.name)


def _pending(conn: Connection, cfg: Config, local: dict[str, Path]) -> list[str]:
    heads = MigrationContext.configure(conn).get_current_heads()
    scripts = ScriptDirectory.from_config(cfg)
    applied = {rev.revision for rev in scripts.iterate_revisions(heads, "base")}
    return sorted(set(local) - applied)


async def _setup_checkpointer() -> None:
    """Create/upgrade LangGraph checkpoint tables (tracked in ``checkpoint_migrations``)."""
    async with AsyncPostgresSaver.from_conn_string(get_config().CHECKPOINT_DB_URL) as saver:
        await saver.setup()


async def _checkpointer_pending() -> list[str]:
    latest = len(AsyncPostgresSaver.MIGRATIONS) - 1
    async with await AsyncConnection.connect(get_config().CHECKPOINT_DB_URL) as conn:
        try:
            cur = await conn.execute("SELECT max(v) FROM checkpoint_migrations")
            row = await cur.fetchone()
        except UndefinedTable:
            return ["langgraph-checkpoint (not installed)"]
    current = -1 if row is None or row[0] is None else int(row[0])
    return [f"langgraph-checkpoint v{v}" for v in range(current + 1, latest + 1)]


@asynccontextmanager
async def _migration_lock() -> AsyncIterator[None]:
    """Postgres session-level advisory lock: only one process migrates at a time."""
    async with engine.connect() as conn:
        conn = await conn.execution_options(isolation_level="AUTOCOMMIT")
        logger.info("Waiting for migration lock")
        await conn.execute(text("SELECT pg_advisory_lock(:key)"), {"key": _LOCK_KEY})
        try:
            yield
        finally:
            await conn.execute(text("SELECT pg_advisory_unlock(:key)"), {"key": _LOCK_KEY})


async def run_migrations() -> None:
    """Validate checksums, apply pending versions and record them (deploy step / dev startup)."""
    cfg = _alembic_config()
    local = _local_scripts(cfg)

    async with _migration_lock():
        async with engine.begin() as conn:
            await conn.run_sync(_validate, local)

        # env.py calls asyncio.run(), so Alembic must run outside this event loop.
        await asyncio.to_thread(command.upgrade, cfg, "head")

        async with engine.begin() as conn:
            await conn.run_sync(_record_applied, cfg, local)

        await _setup_checkpointer()
    logger.info("Database schema is up to date")


async def verify_migrations() -> None:
    """Startup check without applying anything: fail on modified, missing or pending migrations."""
    cfg = _alembic_config()
    local = _local_scripts(cfg)

    async with _migration_lock():
        async with engine.begin() as conn:
            await conn.run_sync(_validate, local)
            await conn.run_sync(_record_applied, cfg, local)
            pending = await conn.run_sync(_pending, cfg, local)
        pending += await _checkpointer_pending()
    if pending:
        raise MigrationPendingError(pending)
    logger.info("Database schema verified")


async def _main() -> None:
    try:
        await run_migrations()
    finally:
        await engine.dispose()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    logger.setLevel(logging.INFO)  # alembic.ini's fileConfig lowers the root level to WARN
    asyncio.run(_main())
