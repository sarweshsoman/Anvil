from __future__ import annotations

import ast
import re
from pathlib import Path

from app.models import (
    ApiEndpoint,
    ColumnSchema,
    DatabaseSchema,
    ForeignKeySchema,
    ProjectMetadata,
    RelationshipSchema,
    TableSchema,
)
from app.services.introspection import detect_engine, introspect_database
from app.services.workflow_builder import build_workflow_from_scan

DJANGO_FIELD_MAP = {
    "AutoField": "integer",
    "BigAutoField": "bigint",
    "BigIntegerField": "bigint",
    "BooleanField": "boolean",
    "CharField": "varchar",
    "DateField": "date",
    "DateTimeField": "timestamptz",
    "DecimalField": "numeric",
    "EmailField": "varchar",
    "FloatField": "float",
    "ForeignKey": "uuid",
    "IntegerField": "integer",
    "JSONField": "json",
    "PositiveIntegerField": "integer",
    "SmallIntegerField": "smallint",
    "TextField": "text",
    "UUIDField": "uuid",
}

VIEWSET_OPS = {
    "ModelViewSet": ["list", "retrieve", "create", "update", "destroy"],
    "ReadOnlyModelViewSet": ["list", "retrieve"],
}


def _read_text(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8")
    except OSError:
        return ""


def _expr_to_str(node: ast.expr | None) -> str | None:
    if node is None:
        return None
    if isinstance(node, ast.Constant):
        return str(node.value)
    if isinstance(node, ast.JoinedStr):
        return "".join(part.value if isinstance(part, ast.Constant) else "" for part in node.values)
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        base = _expr_to_str(node.value)
        return f"{base}.{node.attr}" if base else node.attr
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Div):
        left = _expr_to_str(node.left)
        right = _expr_to_str(node.right)
        if left and right:
            return f"{left}/{right}"
    try:
        return ast.unparse(node)
    except Exception:
        return None


def _model_table_name(class_name: str, meta: dict[str, str]) -> str:
    if "db_table" in meta:
        return meta["db_table"]
    name = re.sub(r"(.)([A-Z][a-z]+)", r"\1_\2", class_name)
    name = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", name).lower()
    return f"{name}s" if not name.endswith("s") else name


def _parse_models_file(path: Path) -> tuple[list[TableSchema], list[RelationshipSchema]]:
    source = _read_text(path)
    if not source.strip():
        return [], []
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return [], []

    tables: list[TableSchema] = []
    relationships: list[RelationshipSchema] = []

    for node in tree.body:
        if not isinstance(node, ast.ClassDef):
            continue
        if not any(isinstance(base, ast.Attribute) and base.attr == "Model" for base in node.bases):
            if not any(isinstance(base, ast.Name) and base.id == "Model" for base in node.bases):
                continue

        meta: dict[str, str] = {}
        columns: list[ColumnSchema] = []
        foreign_keys: list[ForeignKeySchema] = []

        for item in node.body:
            if isinstance(item, ast.ClassDef) and item.name == "Meta":
                for stmt in item.body:
                    if isinstance(stmt, ast.Assign):
                        for target in stmt.targets:
                            if isinstance(target, ast.Name):
                                value = _expr_to_str(stmt.value)
                                if value is not None:
                                    meta[target.id] = value.strip("'\"")
            elif isinstance(item, ast.Assign):
                for target in item.targets:
                    if not isinstance(target, ast.Name):
                        continue
                    field_name = target.id
                    if field_name in ("objects",):
                        continue
                    field_type = "text"
                    nullable = True
                    is_pk = field_name == "id"
                    ref_table = None

                    call = item.value
                    if isinstance(call, ast.Call):
                        func = call.func
                        if isinstance(func, ast.Attribute):
                            field_type = DJANGO_FIELD_MAP.get(func.attr, "text")
                            if func.attr == "ForeignKey" and call.args:
                                ref = _expr_to_str(call.args[0])
                                ref_table = ref.strip("'\"") if ref else None
                                for kw in call.keywords:
                                    if kw.arg == "to_field":
                                        pass
                        elif isinstance(func, ast.Name):
                            field_type = DJANGO_FIELD_MAP.get(func.id, "text")
                        for kw in call.keywords:
                            if kw.arg == "primary_key" and isinstance(kw.value, ast.Constant):
                                is_pk = bool(kw.value.value)
                            if kw.arg == "null" and isinstance(kw.value, ast.Constant):
                                nullable = bool(kw.value.value)

                    columns.append(
                        ColumnSchema(
                            name=field_name,
                            type=field_type,
                            pk=is_pk,
                            nullable=nullable,
                        )
                    )
                    if ref_table:
                        ref_table_name = _model_table_name(ref_table, {})
                        foreign_keys.append(
                            ForeignKeySchema(
                                column=field_name if field_name.endswith("_id") else f"{field_name}_id",
                                refTable=ref_table_name,
                                refColumn="id",
                            )
                        )
                        relationships.append(
                            RelationshipSchema(
                                **{
                                    "from": f"{_model_table_name(node.name, meta)}.{field_name}",
                                    "to": f"{ref_table_name}.id",
                                    "type": "many-to-one",
                                }
                            )
                        )

        table_name = _model_table_name(node.name, meta)
        tables.append(TableSchema(name=table_name, columns=columns, foreignKeys=foreign_keys))

    return tables, relationships


def _parse_viewsets(path: Path) -> dict[str, dict]:
    source = _read_text(path)
    if not source.strip():
        return {}
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return {}

    viewsets: dict[str, dict] = {}
    for node in tree.body:
        if not isinstance(node, ast.ClassDef):
            continue
        for base in node.bases:
            base_name = None
            if isinstance(base, ast.Name):
                base_name = base.id
            elif isinstance(base, ast.Attribute):
                base_name = base.attr
            if base_name in VIEWSET_OPS:
                serializer = None
                model = None
                for item in node.body:
                    if isinstance(item, ast.Assign):
                        for target in item.targets:
                            if isinstance(target, ast.Name) and target.id == "serializer_class":
                                serializer = _expr_to_str(item.value)
                viewsets[node.name] = {
                    "operations": VIEWSET_OPS[base_name],
                    "serializer": serializer,
                    "model": model,
                }
    return viewsets


def _parse_serializers(path: Path) -> dict[str, str]:
    source = _read_text(path)
    if not source.strip():
        return {}
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return {}

    mapping: dict[str, str] = {}
    for node in tree.body:
        if not isinstance(node, ast.ClassDef) or not node.name.endswith("Serializer"):
            continue
        model = None
        for item in node.body:
            if isinstance(item, ast.ClassDef) and item.name == "Meta":
                for stmt in item.body:
                    if isinstance(stmt, ast.Assign):
                        for target in stmt.targets:
                            if isinstance(target, ast.Name) and target.id == "model":
                                model = _expr_to_str(stmt.value)
        if model:
            mapping[node.name] = model.strip()
    return mapping


def _parse_urls(path: Path, viewsets: dict[str, dict]) -> list[ApiEndpoint]:
    source = _read_text(path)
    if not source.strip():
        return []
    endpoints: list[ApiEndpoint] = []
    for match in re.finditer(
        r"router\.register\(\s*r?['\"]([^'\"]+)['\"]\s*,\s*(\w+)",
        source,
    ):
        route, viewset_name = match.group(1), match.group(2)
        ops = viewsets.get(viewset_name, {}).get("operations", ["list"])
        path_str = f"/api/{route}/" if not route.endswith("/") else f"/api/{route}"
        endpoints.append(
            ApiEndpoint(
                method="GET",
                path=path_str,
                viewset=viewset_name,
                model=route.rstrip("/"),
                operations=ops,
            )
        )
    return endpoints


def _parse_database_config(settings_path: Path, project_root: Path) -> tuple[dict | None, str | None, str | None]:
    source = _read_text(settings_path)
    if not source.strip():
        return None, None, None

    engine = None
    db_path = None
    config: dict[str, str] = {}

    engine_match = re.search(r"['\"]ENGINE['\"]\s*:\s*['\"]([^'\"]+)['\"]", source)
    if engine_match:
        engine_raw = engine_match.group(1)
        if "sqlite" in engine_raw:
            engine = "sqlite"
        elif "postgresql" in engine_raw or "postgres" in engine_raw:
            engine = "postgresql"
        else:
            engine = "unknown"

    if engine == "sqlite":
        name_match = re.search(r"['\"]NAME['\"]\s*:\s*(.+?)(?:,|\n)", source)
        if name_match:
            raw = name_match.group(1).strip()
            raw = raw.strip("'\"").strip()
            if "BASE_DIR" in raw:
                name_match2 = re.search(r"['\"]NAME['\"]\s*:\s*BASE_DIR\s*/\s*['\"]([^'\"]+)['\"]", source)
                if name_match2:
                    db_path = str((project_root / name_match2.group(1)).resolve())
            else:
                candidate = Path(raw)
                db_path = str(candidate if candidate.is_absolute() else (project_root / candidate).resolve())
        config = {"ENGINE": "sqlite3", "NAME": db_path or ""}
    elif engine == "postgresql":
        for key in ("NAME", "USER", "PASSWORD", "HOST", "PORT"):
            m = re.search(rf"['\"]{key}['\"]\s*:\s*['\"]([^'\"]*)['\"]", source)
            if m:
                config[key] = m.group(1)
        if config.get("NAME"):
            user = config.get("USER", "")
            password = config.get("PASSWORD", "")
            host = config.get("HOST", "localhost")
            port = config.get("PORT", "5432")
            db_path = f"postgresql://{user}:{password}@{host}:{port}/{config['NAME']}"

    return config or None, engine, db_path


def _discover_apps(project_root: Path) -> list[Path]:
    apps: list[Path] = []
    for path in project_root.rglob("models.py"):
        if "migrations" in path.parts or "venv" in path.parts or ".venv" in path.parts:
            continue
        apps.append(path.parent)
    return sorted(set(apps))


def _collect_existing_files(project_root: Path) -> dict[str, str]:
    patterns = ("models.py", "views.py", "serializers.py", "urls.py", "settings.py")
    files: dict[str, str] = {}
    for path in project_root.rglob("*"):
        if path.name in patterns and "migrations" not in path.parts and "venv" not in path.parts:
            rel = str(path.relative_to(project_root))
            files[rel] = _read_text(path)
    return files


async def scan_django_project(project_path: str) -> ProjectMetadata:
    root = Path(project_path).resolve()
    if not (root / "manage.py").exists():
        raise ValueError(f"No manage.py found in {project_path}")

    project_name = root.name
    apps = _discover_apps(root)

    all_tables: list[TableSchema] = []
    all_relationships: list[RelationshipSchema] = []
    viewsets: dict[str, dict] = {}
    serializers: dict[str, str] = {}
    endpoints: list[ApiEndpoint] = []

    settings_path = next(root.rglob("settings.py"), None)
    db_config, db_engine, db_path = (
        _parse_database_config(settings_path, root) if settings_path else (None, None, None)
    )

    for app_dir in apps:
        models_path = app_dir / "models.py"
        tables, rels = _parse_models_file(models_path)
        all_tables.extend(tables)
        all_relationships.extend(rels)

        vs = _parse_viewsets(app_dir / "views.py")
        viewsets.update(vs)
        serializers.update(_parse_serializers(app_dir / "serializers.py"))
        endpoints.extend(_parse_urls(app_dir / "urls.py", viewsets))

    for vs_name, info in viewsets.items():
        ser = info.get("serializer", "")
        if ser and ser in serializers:
            model_class = serializers[ser]
            info["model"] = _model_table_name(model_class.strip(), {})

    schema = DatabaseSchema(tables=all_tables, relationships=all_relationships)
    source = "django_scan"

    if db_path and ((db_engine == "sqlite" and Path(db_path).exists()) or db_engine == "postgresql"):
        try:
            db_schema = await introspect_database(db_path)
            schema = _merge_schemas(schema, db_schema)
            source = "hybrid"
        except Exception:
            pass

    workflow = build_workflow_from_scan(all_tables, endpoints)
    existing_files = _collect_existing_files(root)

    return ProjectMetadata(
        project_path=str(root),
        project_name=project_name,
        django_apps=[a.name for a in apps],
        db_schema=schema,
        endpoints=endpoints,
        workflow=workflow,
        existing_files=existing_files,
        database_config=db_config,
        database_engine=db_engine,
        database_path=db_path,
        source=source,
        warnings=[],
    )


def _merge_schemas(model_schema: DatabaseSchema, db_schema: DatabaseSchema) -> DatabaseSchema:
    db_lookup = {t.name: t for t in db_schema.tables}
    merged_tables: list[TableSchema] = []
    seen = set()
    for table in model_schema.tables:
        seen.add(table.name)
        if table.name in db_lookup:
            merged_tables.append(db_lookup[table.name])
        else:
            merged_tables.append(table)
    for name, table in db_lookup.items():
        if name not in seen:
            merged_tables.append(table)
    return DatabaseSchema(tables=merged_tables, relationships=db_schema.relationships or model_schema.relationships)
