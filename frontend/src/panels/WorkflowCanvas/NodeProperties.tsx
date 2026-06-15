import { useAppStore } from '../../store/useAppStore'
import { CRUD_OPERATIONS } from '../../nodes/CrudNode'

export function NodeProperties() {
  const { nodes, schema, selectedNodeId, setNodes } = useAppStore()
  const selected = nodes.find((n) => n.id === selectedNodeId)

  if (!selected) {
    return (
      <div className="border-t border-panel-border px-3 py-2 text-xs text-gray-500">
        Select a node to configure operations and field mappings
      </div>
    )
  }

  const updateData = (patch: Record<string, unknown>) => {
    setNodes(
      nodes.map((n) =>
        n.id === selected.id ? { ...n, data: { ...n.data, ...patch } } : n,
      ),
    )
  }

  if (selected.type === 'crud') {
    const operations = (selected.data.operations as string[]) || []
    return (
      <div className="border-t border-panel-border px-3 py-2">
        <div className="mb-2 text-xs font-semibold text-gray-400">CRUD Operations</div>
        <div className="flex flex-wrap gap-2">
          {CRUD_OPERATIONS.map((op) => (
            <label key={op} className="flex items-center gap-1 text-xs text-gray-300">
              <input
                type="checkbox"
                checked={operations.includes(op)}
                onChange={(e) => {
                  const next = e.target.checked
                    ? [...operations, op]
                    : operations.filter((o) => o !== op)
                  updateData({ operations: next })
                }}
                className="accent-accent"
              />
              {op}
            </label>
          ))}
        </div>
      </div>
    )
  }

  if (selected.type === 'endpoint') {
    const method = (selected.data.method as string) || 'GET'
    const path = (selected.data.path as string) || ''
    const mapsTo = (selected.data.mapsTo as string) || 'list'
    const fieldMappings = (selected.data.fieldMappings as Record<string, string>) || {}

    const connectedTable = findConnectedTable(selected.id, nodes, useAppStore.getState().edges)
    const table = schema?.tables.find((t) => t.name === connectedTable)
    const columns = table?.columns || []

    return (
      <div className="border-t border-panel-border px-3 py-2">
        <div className="mb-2 text-xs font-semibold text-gray-400">Endpoint Configuration</div>
        <div className="mb-2 grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-xs text-gray-500">Method</label>
            <select
              value={method}
              onChange={(e) => updateData({ method: e.target.value })}
              className="w-full rounded border border-panel-border bg-panel-bg px-2 py-1 text-xs text-gray-200"
            >
              {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <label className="mb-1 block text-xs text-gray-500">Path</label>
            <input
              value={path}
              onChange={(e) => updateData({ path: e.target.value })}
              className="w-full rounded border border-panel-border bg-panel-bg px-2 py-1 font-mono text-xs text-gray-200"
            />
          </div>
        </div>
        <div className="mb-2">
          <label className="mb-1 block text-xs text-gray-500">Maps to operation</label>
          <select
            value={mapsTo}
            onChange={(e) => updateData({ mapsTo: e.target.value })}
            className="w-full rounded border border-panel-border bg-panel-bg px-2 py-1 text-xs text-gray-200"
          >
            {CRUD_OPERATIONS.map((op) => (
              <option key={op} value={op}>{op}</option>
            ))}
          </select>
        </div>
        {columns.length > 0 && (
          <div>
            <div className="mb-1 text-xs text-gray-500">Field mappings (column → API field)</div>
            <div className="max-h-24 space-y-1 overflow-y-auto">
              {columns.map((col) => (
                <div key={col.name} className="flex items-center gap-2 text-xs">
                  <span className="w-24 font-mono text-gray-400">{col.name}</span>
                  <span className="text-gray-600">→</span>
                  <input
                    value={fieldMappings[col.name] ?? col.name}
                    onChange={(e) =>
                      updateData({
                        fieldMappings: { ...fieldMappings, [col.name]: e.target.value },
                      })
                    }
                    className="flex-1 rounded border border-panel-border bg-panel-bg px-2 py-0.5 font-mono text-gray-200"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="border-t border-panel-border px-3 py-2 text-xs text-gray-500">
      Table: <span className="font-mono text-gray-300">{selected.data.tableName as string}</span>
    </div>
  )
}

function findConnectedTable(
  endpointId: string,
  nodes: ReturnType<typeof useAppStore.getState>['nodes'],
  edges: ReturnType<typeof useAppStore.getState>['edges'],
): string | undefined {
  const crudEdge = edges.find((e) => e.target === endpointId)
  if (!crudEdge) return undefined
  const tableEdge = edges.find((e) => e.target === crudEdge.source)
  if (!tableEdge) return undefined
  const tableNode = nodes.find((n) => n.id === tableEdge.source && n.type === 'table')
  return tableNode?.data.tableName as string | undefined
}
