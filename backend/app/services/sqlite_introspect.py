from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.models import (
    ColumnSchema,
    DatabaseSchema,
    ForeignKeySchema,
    RelationshipSchema,
    TableSchema,
)

SQLITE_TYPE_MAP = {
    "integer": "integer",
    "text": "text",
    "real": "float",
    "blob": "blob",
    "numeric": "numeric",
}


def normalize_sqlite_type(declared_type: str) -> str:
    upper = (declared_type or "text").upper()
    if "INT" in upper:
        return "integer"
    if "CHAR" in upper or "CLOB" in upper or "TEXT" in upper:
        return "text"
    if "BLOB" in upper:
        return "blob"
    if "REAL" in upper or "FLOA" in upper or "DOUB" in upper:
        return "float"
    if "NUM" in upper or "DEC" in upper or "BOOL" in upper:
        return "numeric"
    return SQLITE_TYPE_MAP.get(declared_type.lower(), "text")


def to_aiosqlite_url(connection_string: str) -> str:
    if connection_string.startswith("sqlite+aiosqlite://"):
        return connection_string
    if connection_string.startswith("sqlite:///"):
        return connection_string.replace("sqlite:///", "sqlite+aiosqlite:///", 1)
    path = Path(connection_string).resolve()
    return f"sqlite+aiosqlite:///{path}"


async def introspect_sqlite(connection_string: str) -> DatabaseSchema:
    engine = create_async_engine(to_aiosqlite_url(connection_string), echo=False)
    try:
        async with engine.connect() as conn:
            tables_result = await conn.execute(
                text(
                    """
                    SELECT name FROM sqlite_master
                    WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
                    ORDER BY name
                    """
                )
            )
            table_names = [row[0] for row in tables_result.fetchall()]

            columns_by_table: dict[str, list[ColumnSchema]] = {}
            fks_by_table: dict[str, list[ForeignKeySchema]] = {}
            relationships: list[RelationshipSchema] = []

            for table_name in table_names:
                info_result = await conn.execute(text(f"PRAGMA table_info('{table_name}')"))
                columns: list[ColumnSchema] = []
                for row in info_result.fetchall():
                    cid, name, col_type, notnull, default_val, pk = row
                    columns.append(
                        ColumnSchema(
                            name=name,
                            type=normalize_sqlite_type(col_type or "text"),
                            pk=bool(pk),
                            nullable=not bool(notnull),
                        )
                    )
                columns_by_table[table_name] = columns

                fk_result = await conn.execute(text(f"PRAGMA foreign_key_list('{table_name}')"))
                for row in fk_result.fetchall():
                    _id, _seq, ref_table, from_col, to_col, *_ = row
                    fks_by_table.setdefault(table_name, []).append(
                        ForeignKeySchema(
                            column=from_col,
                            refTable=ref_table,
                            refColumn=to_col,
                        )
                    )
                    relationships.append(
                        RelationshipSchema(
                            **{
                                "from": f"{table_name}.{from_col}",
                                "to": f"{ref_table}.{to_col}",
                                "type": "many-to-one",
                            }
                        )
                    )

            tables = [
                TableSchema(
                    name=name,
                    columns=columns_by_table.get(name, []),
                    foreignKeys=fks_by_table.get(name, []),
                )
                for name in table_names
            ]
            return DatabaseSchema(tables=tables, relationships=relationships)
    finally:
        await engine.dispose()
