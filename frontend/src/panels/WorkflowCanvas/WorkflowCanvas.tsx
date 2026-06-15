import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  applyNodeChanges,
  applyEdgeChanges,
  type Connection,
  type Node,
  type Edge,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useCallback } from 'react'
import { CrudNode, EndpointNode, TableNode } from '../../nodes'
import { CRUD_OPERATIONS } from '../../nodes/CrudNode'
import { useAppStore } from '../../store/useAppStore'
import type { WorkflowEdge, WorkflowNode } from '../../types'
import { NodeProperties } from './NodeProperties'

const nodeTypes = {
  table: TableNode,
  crud: CrudNode,
  endpoint: EndpointNode,
}

function isValidConnection(connection: Connection, nodes: Node[]): boolean {
  const source = nodes.find((n) => n.id === connection.source)
  const target = nodes.find((n) => n.id === connection.target)
  if (!source || !target) return false

  const allowed: Record<string, string[]> = {
    table: ['crud'],
    crud: ['endpoint'],
    endpoint: [],
  }
  return (allowed[source.type || ''] || []).includes(target.type || '')
}

function toFlowNodes(nodes: WorkflowNode[]): Node[] {
  return nodes.map((n) => ({ ...n, type: n.type }))
}

function toFlowEdges(edges: WorkflowEdge[]): Edge[] {
  return edges.map((e) => ({ ...e, type: 'smoothstep' }))
}

function WorkflowCanvasInner() {
  const {
    schema,
    nodes,
    edges,
    setNodes,
    setEdges,
    addCrudNode,
    addEndpointNode,
    setSelectedNodeId,
  } = useAppStore()

  const { screenToFlowPosition } = useReactFlow()
  const flowNodes = toFlowNodes(nodes)
  const flowEdges = toFlowEdges(edges)

  const onNodesChange = useCallback(
    (changes: Parameters<typeof applyNodeChanges>[0]) => {
      const updated = applyNodeChanges(changes, flowNodes) as WorkflowNode[]
      setNodes(updated)
    },
    [flowNodes, setNodes],
  )

  const onEdgesChange = useCallback(
    (changes: Parameters<typeof applyEdgeChanges>[0]) => {
      const updated = applyEdgeChanges(changes, flowEdges)
      setEdges(updated.map((e) => ({ id: e.id, source: e.source, target: e.target })))
    },
    [flowEdges, setEdges],
  )

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!isValidConnection(connection, flowNodes)) return
      const newEdge = {
        id: `e-${connection.source}-${connection.target}`,
        source: connection.source!,
        target: connection.target!,
      }
      setEdges([...edges, newEdge])
    },
    [flowNodes, edges, setEdges],
  )

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  }, [])

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      const tableName = e.dataTransfer.getData('application/table')
      if (!tableName) return

      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY })
      const ts = Date.now()
      const tableId = `table-${ts}`
      const crudId = `crud-${ts}`
      const endpointId = `endpoint-${ts}`

      setNodes([
        ...nodes,
        {
          id: tableId,
          type: 'table',
          position,
          data: { tableName },
        },
        {
          id: crudId,
          type: 'crud',
          position: { x: position.x + 220, y: position.y },
          data: { operations: [...CRUD_OPERATIONS] },
        },
        {
          id: endpointId,
          type: 'endpoint',
          position: { x: position.x + 460, y: position.y },
          data: {
            method: 'GET',
            path: `/api/${tableName}/`,
            mapsTo: 'list',
            fieldMappings: {},
          },
        },
      ])
      setEdges([
        ...edges,
        { id: `e-${tableId}-${crudId}`, source: tableId, target: crudId },
        { id: `e-${crudId}-${endpointId}`, source: crudId, target: endpointId },
      ])
    },
    [screenToFlowPosition, nodes, edges, setNodes, setEdges],
  )

  const handleAddCrud = () => {
    addCrudNode({ x: 300, y: 200 })
  }

  const handleAddEndpoint = () => {
    const tableName = schema?.tables[0]?.name || 'items'
    addEndpointNode(tableName, { x: 550, y: 200 })
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-panel-border px-3 py-2">
        <h2 className="text-sm font-semibold text-gray-300">Workflow Canvas</h2>
        <div className="flex gap-2">
          <button
            onClick={handleAddCrud}
            className="rounded border border-panel-border px-2 py-1 text-xs text-gray-300 hover:bg-panel-hover"
          >
            + CRUD
          </button>
          <button
            onClick={handleAddEndpoint}
            className="rounded border border-panel-border px-2 py-1 text-xs text-gray-300 hover:bg-panel-hover"
          >
            + Endpoint
          </button>
        </div>
      </div>
      <div className="flex-1" onDragOver={onDragOver} onDrop={onDrop}>
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={(_, node) => setSelectedNodeId(node.id)}
          onPaneClick={() => setSelectedNodeId(null)}
          nodeTypes={nodeTypes}
          fitView
          className="bg-panel-bg"
        >
          <Background gap={20} color="#333" />
          <Controls className="!bg-panel-header !border-panel-border !shadow-lg [&>button]:!bg-panel-header [&>button]:!border-panel-border [&>button]:!text-gray-300" />
          <MiniMap
            className="!bg-panel-header !border-panel-border"
            nodeColor={() => '#0078d4'}
          />
        </ReactFlow>
      </div>
      <NodeProperties />
      <div className="border-t border-panel-border px-3 py-1.5 text-xs text-gray-500">
        Drag tables from the left panel · Connect Table → CRUD → Endpoint
      </div>
    </div>
  )
}

export function WorkflowCanvas() {
  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner />
    </ReactFlowProvider>
  )
}
