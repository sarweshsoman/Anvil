import { create } from 'zustand'
import type {
  ApiEndpoint,
  CodegenFiles,
  CodeTab,
  DatabaseEngine,
  DatabaseSchema,
  MergeDiff,
  ProjectMetadata,
  WorkflowEdge,
  WorkflowNode,
} from '../types'
import { CODE_TABS, DEFAULT_CONNECTION, DEFAULT_SQLITE, normalizeWorkflowNodes } from '../types'

interface AppState {
  connectionString: string
  databaseEngine: DatabaseEngine
  schema: DatabaseSchema | null
  endpoints: ApiEndpoint[]
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  generatedFiles: CodegenFiles
  existingFiles: Record<string, string>
  mergeDiff: MergeDiff
  activeTab: CodeTab
  isConnecting: boolean
  isGenerating: boolean
  isScanning: boolean
  error: string | null
  projectName: string
  projectPath: string | null
  projectMetadata: ProjectMetadata | null
  selectedNodeId: string | null
  leftPanelTab: 'models' | 'routes'
  previewMode: 'generated' | 'existing' | 'diff'

  setConnectionString: (value: string) => void
  setDatabaseEngine: (engine: DatabaseEngine) => void
  setSchema: (schema: DatabaseSchema | null) => void
  setEndpoints: (endpoints: ApiEndpoint[]) => void
  setNodes: (nodes: WorkflowNode[]) => void
  setEdges: (edges: WorkflowEdge[]) => void
  addTableNode: (tableName: string, position?: { x: number; y: number }) => void
  addCrudNode: (position?: { x: number; y: number }) => string
  addEndpointNode: (tableName: string, position?: { x: number; y: number }) => string
  setGeneratedFiles: (files: CodegenFiles) => void
  setExistingFiles: (files: Record<string, string>) => void
  setMergeDiff: (diff: MergeDiff) => void
  setActiveTab: (tab: CodeTab) => void
  setIsConnecting: (value: boolean) => void
  setIsGenerating: (value: boolean) => void
  setIsScanning: (value: boolean) => void
  setError: (error: string | null) => void
  setProjectName: (name: string) => void
  setProjectPath: (path: string | null) => void
  setProjectMetadata: (metadata: ProjectMetadata | null) => void
  setSelectedNodeId: (id: string | null) => void
  setLeftPanelTab: (tab: 'models' | 'routes') => void
  setPreviewMode: (mode: 'generated' | 'existing' | 'diff') => void
  loadProjectMetadata: (metadata: ProjectMetadata) => void
  resetProject: () => void
}

let nodeCounter = 0

function nextId(prefix: string) {
  nodeCounter += 1
  return `${prefix}-${nodeCounter}`
}

export const useAppStore = create<AppState>((set, get) => ({
  connectionString: localStorage.getItem('db_connection') || DEFAULT_CONNECTION,
  databaseEngine: (localStorage.getItem('db_engine') as DatabaseEngine) || 'postgresql',
  schema: null,
  endpoints: [],
  nodes: [],
  edges: [],
  generatedFiles: {},
  existingFiles: {},
  mergeDiff: {},
  activeTab: CODE_TABS[0],
  isConnecting: false,
  isGenerating: false,
  isScanning: false,
  error: null,
  projectName: 'generated_api',
  projectPath: null,
  projectMetadata: null,
  selectedNodeId: null,
  leftPanelTab: 'models',
  previewMode: 'generated',

  setConnectionString: (value) => {
    localStorage.setItem('db_connection', value)
    set({ connectionString: value })
  },
  setDatabaseEngine: (engine) => {
    localStorage.setItem('db_engine', engine)
    set({ databaseEngine: engine })
  },
  setSchema: (schema) => set({ schema }),
  setEndpoints: (endpoints) => set({ endpoints }),
  setNodes: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges }),

  addTableNode: (tableName, position = { x: 100, y: 100 }) => {
    const id = nextId('table')
    const node: WorkflowNode = { id, type: 'table', position, data: { tableName } }
    set({ nodes: [...get().nodes, node] })
  },

  addCrudNode: (position = { x: 350, y: 100 }) => {
    const id = nextId('crud')
    const node: WorkflowNode = {
      id,
      type: 'crud',
      position,
      data: { operations: ['list', 'retrieve', 'create', 'update', 'destroy'] },
    }
    set({ nodes: [...get().nodes, node] })
    return id
  },

  addEndpointNode: (tableName, position = { x: 600, y: 100 }) => {
    const id = nextId('endpoint')
    const node: WorkflowNode = {
      id,
      type: 'endpoint',
      position,
      data: {
        method: 'GET',
        path: `/api/${tableName}/`,
        mapsTo: 'list',
        fieldMappings: {},
      },
    }
    set({ nodes: [...get().nodes, node] })
    return id
  },

  setGeneratedFiles: (files) => set({ generatedFiles: files }),
  setExistingFiles: (files) => set({ existingFiles: files }),
  setMergeDiff: (diff) => set({ mergeDiff: diff }),
  setActiveTab: (tab) => set({ activeTab: tab }),
  setIsConnecting: (value) => set({ isConnecting: value }),
  setIsGenerating: (value) => set({ isGenerating: value }),
  setIsScanning: (value) => set({ isScanning: value }),
  setError: (error) => set({ error }),
  setProjectName: (name) => set({ projectName: name }),
  setProjectPath: (path) => set({ projectPath: path }),
  setProjectMetadata: (metadata) => set({ projectMetadata: metadata }),
  setSelectedNodeId: (id) => set({ selectedNodeId: id }),
  setLeftPanelTab: (tab) => set({ leftPanelTab: tab }),
  setPreviewMode: (mode) => set({ previewMode: mode }),

  loadProjectMetadata: (metadata) => {
    const nodes = normalizeWorkflowNodes(metadata.workflow.nodes)
    const edges = metadata.workflow.edges.map((e, i) => ({
      id: `e-${i}-${e.source}-${e.target}`,
      source: e.source,
      target: e.target,
    }))
    set({
      projectMetadata: metadata,
      projectPath: metadata.project_path,
      projectName: metadata.project_name,
      schema: metadata.schema,
      endpoints: metadata.endpoints,
      nodes,
      edges,
      existingFiles: metadata.existing_files,
      connectionString: metadata.database_path || get().connectionString,
      databaseEngine: metadata.database_engine || 'unknown',
      error: null,
      previewMode: 'existing',
    })
  },

  resetProject: () => {
    set({
      projectMetadata: null,
      projectPath: null,
      schema: null,
      endpoints: [],
      nodes: [],
      edges: [],
      generatedFiles: {},
      existingFiles: {},
      mergeDiff: {},
      previewMode: 'generated',
      connectionString: get().databaseEngine === 'sqlite' ? DEFAULT_SQLITE : DEFAULT_CONNECTION,
    })
  },
}))
