import { Handle, Position, type NodeProps } from '@xyflow/react'

const OPERATIONS = ['list', 'retrieve', 'create', 'update', 'destroy'] as const

export function CrudNode({ data, selected }: NodeProps) {
  const operations = (data.operations as string[]) || []

  return (
    <div
      className={`min-w-[180px] rounded-lg border bg-panel-header px-3 py-2 shadow-lg ${
        selected ? 'border-accent' : 'border-panel-border'
      }`}
    >
      <Handle type="target" position={Position.Left} className="!bg-accent" />
      <Handle type="source" position={Position.Right} className="!bg-accent" />
      <div className="text-xs uppercase tracking-wide text-gray-400">CRUD</div>
      <div className="mt-1 flex flex-wrap gap-1">
        {OPERATIONS.map((op) => (
          <span
            key={op}
            className={`rounded px-1.5 py-0.5 text-xs ${
              operations.includes(op)
                ? 'bg-accent/30 text-blue-200'
                : 'bg-panel-bg text-gray-500'
            }`}
          >
            {op}
          </span>
        ))}
      </div>
    </div>
  )
}

export { OPERATIONS as CRUD_OPERATIONS }
