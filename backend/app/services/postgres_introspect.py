from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.models import (
    ColumnSchema,
    DatabaseSchema,
    ForeignKeySchema,
    RelationshipSchema,
    TableSchema,
)

PG_TYPE_MAP = {
    "uuid": "uuid",
    "character varying": "varchar",
    "varchar": "varchar",
    "text": "text",
    "integer": "integer",
    "bigint": "bigint",
    "smallint": "smallint",
    "boolean": "boolean",
    "timestamp with time zone": "timestamptz",
    "timestamp without time zone": "timestamp",
    "date": "date",
    "numeric": "numeric",
    "double precision": "float",
    "real": "float",
    "json": "json",
    "jsonb": "jsonb",
}


def normalize_pg_type(data_type: str) -> str:
    return PG_TYPE_MAP.get(data_type.lower(), data_type.lower())


def to_asyncpg_url(connection_string: str) -> str:
    if connection_string.startswith("postgresql://"):
        return connection_string.replace("postgresql://", "postgresql+asyncpg://", 1)
    if connection_string.startswith("postgres://"):
        return connection_string.replace("postgres://", "postgresql+asyncpg://", 1)
    return connection_string


async def introspect_postgres(connection_string: str) -> DatabaseSchema:
    engine = create_async_engine(to_asyncpg_url(connection_string), echo=False)
    try:
        async with engine.connect() as conn:
            tables_result = await conn.execute(
                text(
                    """
                    SELECT table_name
                    FROM information_schema.tables
                    WHERE table_schema = 'public'
                      AND table_type = 'BASE TABLE'
                    ORDER BY table_name
                    """
                )
            )
            table_names = [row[0] for row in tables_result.fetchall()]

            columns_result = await conn.execute(
                text(
                    """
                    SELECT
                        c.table_name,
                        c.column_name,
                        c.data_type,
                        c.is_nullable,
                        CASE WHEN pk.column_name IS NOT NULL THEN true ELSE false END AS is_pk
                    FROM information_schema.columns c
                    LEFT JOIN (
                        SELECT kcu.table_name, kcu.column_name
                        FROM information_schema.table_constraints tc
                        JOIN information_schema.key_column_usage kcu
                          ON tc.constraint_name = kcu.constraint_name
                         AND tc.table_schema = kcu.table_schema
                        WHERE tc.constraint_type = 'PRIMARY KEY'
                          AND tc.table_schema = 'public'
                    ) pk ON c.table_name = pk.table_name AND c.column_name = pk.column_name
                    WHERE c.table_schema = 'public'
                    ORDER BY c.table_name, c.ordinal_position
                    """
                )
            )
            columns_by_table: dict[str, list[ColumnSchema]] = {}
            for row in columns_result.fetchall():
                table_name, col_name, data_type, is_nullable, is_pk = row
                columns_by_table.setdefault(table_name, []).append(
                    ColumnSchema(
                        name=col_name,
                        type=normalize_pg_type(data_type),
                        pk=is_pk,
                        nullable=is_nullable == "YES",
                    )
                )

            fk_result = await conn.execute(
                text(
                    """
                    SELECT
                        tc.table_name,
                        kcu.column_name,
                        ccu.table_name AS foreign_table_name,
                        ccu.column_name AS foreign_column_name
                    FROM information_schema.table_constraints AS tc
                    JOIN information_schema.key_column_usage AS kcu
                      ON tc.constraint_name = kcu.constraint_name
                     AND tc.table_schema = kcu.table_schema
                    JOIN information_schema.constraint_column_usage AS ccu
                      ON ccu.constraint_name = tc.constraint_name
                     AND ccu.table_schema = tc.table_schema
                    WHERE tc.constraint_type = 'FOREIGN KEY'
                      AND tc.table_schema = 'public'
                    """
                )
            )
            fks_by_table: dict[str, list[ForeignKeySchema]] = {}
            relationships: list[RelationshipSchema] = []
            for row in fk_result.fetchall():
                table_name, column_name, ref_table, ref_column = row
                fks_by_table.setdefault(table_name, []).append(
                    ForeignKeySchema(
                        column=column_name,
                        refTable=ref_table,
                        refColumn=ref_column,
                    )
                )
                relationships.append(
                    RelationshipSchema(
                        **{
                            "from": f"{table_name}.{column_name}",
                            "to": f"{ref_table}.{ref_column}",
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
