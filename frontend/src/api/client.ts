import type {
  CodegenFiles,
  DatabaseEngine,
  DatabaseSchema,
  MergeDiff,
  ProjectMetadata,
  WorkflowGraph,
} from '../types'
import { getBackendUrl } from '../lib/tauri'

async function apiFetch(path: string, init?: RequestInit) {
  const base = await getBackendUrl()
  const res = await fetch(`${base}${path}`, init)
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || res.statusText)
  }
  return res
}

export async function introspectSchema(
  connectionString: string,
): Promise<{ schema: DatabaseSchema; database_engine: DatabaseEngine }> {
  const res = await apiFetch('/schema/introspect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ connection_string: connectionString }),
  })
  return res.json()
}

export async function scanProject(projectPath: string): Promise<ProjectMetadata> {
  const res = await apiFetch('/schema/scan-project', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_path: projectPath }),
  })
  return res.json()
}

export async function generateDjangoCode(
  schema: DatabaseSchema,
  workflow: WorkflowGraph,
  projectName = 'generated_api',
  databaseEngine?: DatabaseEngine | null,
  databaseConfig?: Record<string, unknown> | null,
): Promise<CodegenFiles> {
  const res = await apiFetch('/codegen/django', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      schema,
      workflow: {
        nodes: workflow.nodes.map(({ id, type, data }) => ({ id, type, data })),
        edges: workflow.edges.map(({ source, target }) => ({ source, target })),
      },
      project_name: projectName,
      database_engine: databaseEngine === 'postgresql' ? 'postgresql' : 'sqlite',
      database_config: databaseConfig,
    }),
  })
  const data = await res.json()
  return data.files
}

export async function mergeDjangoCode(
  schema: DatabaseSchema,
  workflow: WorkflowGraph,
  projectPath: string,
  projectName: string,
  existingFiles: Record<string, string>,
): Promise<{ files: CodegenFiles; diff: MergeDiff }> {
  const res = await apiFetch('/codegen/django/merge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      schema,
      workflow: {
        nodes: workflow.nodes.map(({ id, type, data }) => ({ id, type, data })),
        edges: workflow.edges.map(({ source, target }) => ({ source, target })),
      },
      project_path: projectPath,
      project_name: projectName,
      existing_files: existingFiles,
    }),
  })
  return res.json()
}
