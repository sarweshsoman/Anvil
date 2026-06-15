from __future__ import annotations

import re
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.models import DatabaseSchema, WorkflowGraph

TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates" / "django"

DJANGO_FIELD_MAP = {
    "uuid": "models.UUIDField",
    "varchar": "models.CharField",
    "text": "models.TextField",
    "integer": "models.IntegerField",
    "bigint": "models.BigIntegerField",
    "smallint": "models.SmallIntegerField",
    "boolean": "models.BooleanField",
    "timestamptz": "models.DateTimeField",
    "timestamp": "models.DateTimeField",
    "date": "models.DateField",
    "numeric": "models.DecimalField",
    "float": "models.FloatField",
    "json": "models.JSONField",
    "jsonb": "models.JSONField",
}


def to_class_name(table_name: str) -> str:
    return "".join(part.capitalize() for part in table_name.split("_"))


def to_singular(table_name: str) -> str:
    if table_name.endswith("ies"):
        return table_name[:-3] + "y"
    if table_name.endswith("s"):
        return table_name[:-1]
    return table_name


def to_model_class_name(table_name: str) -> str:
    return to_class_name(to_singular(table_name))


def get_env() -> Environment:
    return Environment(
        loader=FileSystemLoader(str(TEMPLATES_DIR)),
        autoescape=select_autoescape(),
        trim_blocks=True,
        lstrip_blocks=True,
    )


def build_workflow_context(schema: DatabaseSchema, workflow: WorkflowGraph) -> dict:
    table_lookup = {t.name: t for t in schema.tables}
    nodes_by_id = {n.id: n for n in workflow.nodes}

    chains: list[dict] = []
    for node in workflow.nodes:
        if node.type != "table":
            continue
        table_name = node.data.get("tableName")
        if not table_name or table_name not in table_lookup:
            continue

        crud_nodes = [
            nodes_by_id[e.target]
            for e in workflow.edges
            if e.source == node.id and e.target in nodes_by_id and nodes_by_id[e.target].type == "crud"
        ]
        for crud_node in crud_nodes:
            operations = crud_node.data.get("operations") or []
            endpoint_nodes = [
                nodes_by_id[e.target]
                for e in workflow.edges
                if e.source == crud_node.id
                and e.target in nodes_by_id
                and nodes_by_id[e.target].type == "endpoint"
            ]
            chains.append(
                {
                    "table_name": table_name,
                    "table": table_lookup[table_name],
                    "class_name": to_model_class_name(table_name),
                    "singular": to_singular(table_name),
                    "operations": operations,
                    "endpoints": [
                        {
                            "method": ep.data.get("method", "GET"),
                            "path": ep.data.get("path", f"/api/{table_name}/"),
                            "mapsTo": ep.data.get("mapsTo", "list"),
                            "fieldMappings": ep.data.get("fieldMappings") or {},
                        }
                        for ep in endpoint_nodes
                    ],
                }
            )

    if not chains and schema.tables:
        for table in schema.tables:
            chains.append(
                {
                    "table_name": table.name,
                    "table": table,
                    "class_name": to_model_class_name(table.name),
                    "singular": to_singular(table.name),
                    "operations": ["list", "retrieve", "create", "update", "destroy"],
                    "endpoints": [],
                }
            )

    used_tables = {c["table_name"] for c in chains}
    related_tables = set()
    for chain in chains:
        for fk in chain["table"].foreignKeys:
            related_tables.add(fk.refTable)

    all_model_tables = sorted(used_tables | related_tables)
    models = []
    for table_name in all_model_tables:
        if table_name not in table_lookup:
            continue
        table = table_lookup[table_name]
        fields = []
        for col in table.columns:
            if col.pk:
                continue
            fk = next((f for f in table.foreignKeys if f.column == col.name), None)
            if fk:
                fk_field = fk.column
                if fk_field.endswith("_id"):
                    fk_field = fk_field[:-3]
                fk_args = (
                    f"'{to_model_class_name(fk.refTable)}', on_delete=models.CASCADE, db_column='{fk.column}'"
                    + (", null=True, blank=True" if col.nullable else "")
                )
                fields.append(
                    {
                        "name": fk_field,
                        "django_type": "models.ForeignKey",
                        "args": fk_args,
                        "nullable": col.nullable,
                    }
                )
            else:
                django_type = DJANGO_FIELD_MAP.get(col.type, "models.TextField")
                args = ""
                if django_type == "models.CharField":
                    args = "max_length=255"
                elif django_type == "models.DecimalField":
                    args = "max_digits=10, decimal_places=2"
                if col.nullable and django_type not in ("models.BooleanField",):
                    args = f"{args}, null=True, blank=True" if args else "null=True, blank=True"
                fields.append(
                    {
                        "name": col.name,
                        "django_type": django_type,
                        "args": args,
                        "nullable": col.nullable,
                    }
                )
        models.append(
            {
                "table_name": table_name,
                "class_name": to_model_class_name(table_name),
                "fields": fields,
                "columns": table.columns,
                "foreign_keys": table.foreignKeys,
                "serializer_fields": [col.name for col in table.columns if not any(
                    fk.column == col.name for fk in table.foreignKeys
                )] + [
                    fk.column[:-3] if fk.column.endswith("_id") else fk.column
                    for fk in table.foreignKeys
                ],
            }
        )

    return {
        "models": models,
        "chains": chains,
        "schema": schema,
        "model_imports": ", ".join(c["class_name"] for c in chains) or ", ".join(m["class_name"] for m in models),
        "serializer_imports": ", ".join(f"{c['class_name']}Serializer" for c in chains)
        or ", ".join(f"{m['class_name']}Serializer" for m in models),
        "viewset_imports": ", ".join(f"{c['class_name']}ViewSet" for c in chains),
        "all_model_imports": ", ".join(m["class_name"] for m in models),
    }


def generate_django_project(
    schema: DatabaseSchema,
    workflow: WorkflowGraph,
    project_name: str = "generated_api",
    database_engine: str | None = None,
    database_config: dict | None = None,
) -> dict[str, str]:
    env = get_env()
    context = build_workflow_context(schema, workflow)
    context["project_name"] = re.sub(r"[^a-zA-Z0-9_]", "_", project_name)
    context["database_engine"] = database_engine or "sqlite"
    context["database_config"] = database_config or {}

    files = {
        "requirements.txt": env.get_template("requirements.txt.j2").render(**context),
        "manage.py": env.get_template("manage.py.j2").render(**context),
        f"{context['project_name']}/__init__.py": "",
        f"{context['project_name']}/settings.py": env.get_template("settings.py.j2").render(**context),
        f"{context['project_name']}/urls.py": env.get_template("project_urls.py.j2").render(**context),
        f"{context['project_name']}/wsgi.py": env.get_template("wsgi.py.j2").render(**context),
        f"{context['project_name']}/asgi.py": env.get_template("asgi.py.j2").render(**context),
        "api/__init__.py": "",
        "api/apps.py": env.get_template("apps.py.j2").render(**context),
        "api/models.py": env.get_template("models.py.j2").render(**context),
        "api/serializers.py": env.get_template("serializers.py.j2").render(**context),
        "api/views.py": env.get_template("views.py.j2").render(**context),
        "api/urls.py": env.get_template("urls.py.j2").render(**context),
    }
    return files
