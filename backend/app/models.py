from typing import Any, Literal

from pydantic import BaseModel, Field


class ColumnSchema(BaseModel):
    name: str
    type: str
    pk: bool = False
    nullable: bool = True


class ForeignKeySchema(BaseModel):
    column: str
    refTable: str
    refColumn: str


class TableSchema(BaseModel):
    name: str
    columns: list[ColumnSchema]
    foreignKeys: list[ForeignKeySchema] = Field(default_factory=list)


class RelationshipSchema(BaseModel):
    from_: str = Field(alias="from")
    to: str
    type: Literal["many-to-one", "one-to-many", "many-to-many"] = "many-to-one"

    model_config = {"populate_by_name": True}


class DatabaseSchema(BaseModel):
    tables: list[TableSchema]
    relationships: list[RelationshipSchema] = Field(default_factory=list)


class IntrospectRequest(BaseModel):
    connection_string: str


class IntrospectResponse(BaseModel):
    db_schema: DatabaseSchema = Field(validation_alias="schema", serialization_alias="schema")
    database_engine: Literal["postgresql", "sqlite", "unknown"] = "unknown"

    model_config = {"populate_by_name": True}


class ScanProjectRequest(BaseModel):
    project_path: str


class ApiEndpoint(BaseModel):
    method: str
    path: str
    viewset: str
    model: str | None = None
    operations: list[str] = Field(default_factory=list)


class WorkflowNode(BaseModel):
    id: str
    type: Literal["table", "crud", "endpoint"]
    data: dict[str, Any] = Field(default_factory=dict)


class WorkflowEdge(BaseModel):
    source: str
    target: str


class WorkflowGraph(BaseModel):
    nodes: list[WorkflowNode]
    edges: list[WorkflowEdge]


class ProjectMetadata(BaseModel):
    project_path: str
    project_name: str
    django_apps: list[str]
    db_schema: DatabaseSchema = Field(validation_alias="schema", serialization_alias="schema")
    endpoints: list[ApiEndpoint] = Field(default_factory=list)
    workflow: WorkflowGraph
    existing_files: dict[str, str] = Field(default_factory=dict)
    database_config: dict[str, Any] | None = None
    database_engine: Literal["postgresql", "sqlite", "unknown"] | None = None
    database_path: str | None = None
    source: Literal["django_scan", "db_introspect", "hybrid"] = "django_scan"
    warnings: list[str] = Field(default_factory=list)

    model_config = {"populate_by_name": True}


class CodegenRequest(BaseModel):
    db_schema: DatabaseSchema = Field(validation_alias="schema", serialization_alias="schema")
    workflow: WorkflowGraph
    project_name: str = "generated_api"
    database_engine: Literal["postgresql", "sqlite"] | None = None
    database_config: dict[str, Any] | None = None

    model_config = {"populate_by_name": True}


class CodegenResponse(BaseModel):
    files: dict[str, str]


class MergeCodegenRequest(BaseModel):
    db_schema: DatabaseSchema = Field(validation_alias="schema", serialization_alias="schema")
    workflow: WorkflowGraph
    project_path: str
    project_name: str = "generated_api"
    existing_files: dict[str, str] = Field(default_factory=dict)

    model_config = {"populate_by_name": True}


class MergeCodegenResponse(BaseModel):
    files: dict[str, str]
    diff: dict[str, list[str]] = Field(default_factory=dict)
