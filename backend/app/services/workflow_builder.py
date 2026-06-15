from __future__ import annotations

from app.models import ApiEndpoint, TableSchema, WorkflowEdge, WorkflowGraph, WorkflowNode

CRUD_DEFAULT = ["list", "retrieve", "create", "update", "destroy"]


def build_workflow_from_scan(
    tables: list[TableSchema],
    endpoints: list[ApiEndpoint],
) -> WorkflowGraph:
    nodes: list[WorkflowNode] = []
    edges: list[WorkflowEdge] = []

    endpoint_by_model: dict[str, ApiEndpoint] = {}
    for ep in endpoints:
        if ep.model:
            endpoint_by_model[ep.model] = ep

    y_offset = 80
    for i, table in enumerate(tables):
        y = y_offset + i * 180
        table_id = f"table-{table.name}"
        crud_id = f"crud-{table.name}"
        endpoint_id = f"endpoint-{table.name}"

        ep = endpoint_by_model.get(table.name)
        operations = ep.operations if ep else CRUD_DEFAULT

        nodes.extend(
            [
                WorkflowNode(
                    id=table_id,
                    type="table",
                    data={"tableName": table.name, "position": {"x": 80, "y": y}},
                ),
                WorkflowNode(
                    id=crud_id,
                    type="crud",
                    data={"operations": operations, "position": {"x": 300, "y": y}},
                ),
                WorkflowNode(
                    id=endpoint_id,
                    type="endpoint",
                    data={
                        "method": ep.method if ep else "GET",
                        "path": ep.path if ep else f"/api/{table.name}/",
                        "mapsTo": "list",
                        "fieldMappings": {},
                        "position": {"x": 520, "y": y},
                    },
                ),
            ]
        )
        edges.extend(
            [
                WorkflowEdge(source=table_id, target=crud_id),
                WorkflowEdge(source=crud_id, target=endpoint_id),
            ]
        )

    if not tables and endpoints:
        for i, ep in enumerate(endpoints):
            y = y_offset + i * 120
            endpoint_id = f"endpoint-{i}"
            nodes.append(
                WorkflowNode(
                    id=endpoint_id,
                    type="endpoint",
                    data={
                        "method": ep.method,
                        "path": ep.path,
                        "mapsTo": ep.operations[0] if ep.operations else "list",
                        "fieldMappings": {},
                        "position": {"x": 520, "y": y},
                    },
                )
            )

    return WorkflowGraph(nodes=nodes, edges=edges)
