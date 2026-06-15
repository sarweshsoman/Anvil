from pathlib import Path

from app.models import DatabaseSchema
from app.services.postgres_introspect import introspect_postgres
from app.services.sqlite_introspect import introspect_sqlite


def detect_engine(connection_string: str) -> str:
    lowered = connection_string.strip().lower()
    if lowered.startswith("sqlite:") or lowered.endswith((".db", ".sqlite", ".sqlite3")):
        return "sqlite"
    if lowered.startswith("postgres://") or lowered.startswith("postgresql://"):
        return "postgresql"
    if Path(connection_string).exists() and connection_string.endswith((".db", ".sqlite", ".sqlite3")):
        return "sqlite"
    return "postgresql"


async def introspect_database(connection_string: str) -> DatabaseSchema:
    engine = detect_engine(connection_string)
    if engine == "sqlite":
        return await introspect_sqlite(connection_string)
    return await introspect_postgres(connection_string)
