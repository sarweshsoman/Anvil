export type DatabaseEngine = 'postgresql' | 'sqlite' | 'unknown'

export interface ColumnSchema {
  name: string
  type: string
  pk: boolean
  nullable: boolean
}

export interface ForeignKeySchema {
  column: string
  refTable: string
  refColumn: string
}

export interface TableSchema {
  name: string
  columns: ColumnSchema[]
  foreignKeys: ForeignKeySchema[]
}

export interface RelationshipSchema {
  from: string
  to: string
  type: 'many-to-one' | 'one-to-many' | 'many-to-many'
}

export interface DatabaseSchema {
  tables: TableSchema[]
  relationships: RelationshipSchema[]
}

export interface ApiEndpoint {
  method: string
  path: string
  viewset: string
  model: string | null
  operations: string[]
}

export interface WorkflowNode {
  id: string
  type: 'table' | 'crud' | 'endpoint'
  position: { x: number; y: number }
  data: Record<string, unknown>
}

export interface WorkflowEdge {
  id: string
  source: string
  target: string
}

export interface WorkflowGraph {
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}

export interface ProjectMetadata {
  project_path: string
  project_name: string
  django_apps: string[]
  schema: DatabaseSchema
  endpoints: ApiEndpoint[]
  workflow: WorkflowGraph
  existing_files: Record<string, string>
  database_config: Record<string, unknown> | null
  database_engine: DatabaseEngine | null
  database_path: string | null
  source: 'django_scan' | 'db_introspect' | 'hybrid'
  warnings: string[]
}

export type CodegenFiles = Record<string, string>
export type MergeDiff = Record<string, string[]>

export const CODE_TABS = [
  'api/models.py',
  'api/serializers.py',
  'api/views.py',
  'api/urls.py',
  'requirements.txt',
] as const

export type CodeTab = (typeof CODE_TABS)[number]

export const DEFAULT_CONNECTION =
  'postgresql://apiviz:apiviz@localhost:5433/apiviz'

export const DEFAULT_SQLITE = 'sqlite:///seed/demo.sqlite3'

export function normalizeWorkflowNodes(
  nodes: Array<{
    id: string
    type: 'table' | 'crud' | 'endpoint'
    data: Record<string, unknown>
  }>,
): WorkflowNode[] {
  return nodes.map((n, i) => {
    const pos = n.data.position as { x: number; y: number } | undefined
    return {
      id: n.id,
      type: n.type,
      position: pos ?? { x: 80 + (i % 3) * 200, y: 80 + Math.floor(i / 3) * 120 },
      data: Object.fromEntries(
        Object.entries(n.data).filter(([key]) => key !== 'position'),
      ),
    }
  })
}
