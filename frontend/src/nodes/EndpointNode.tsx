import { Handle, Position, type NodeProps } from '@xyflow/react'

export function EndpointNode({ data, selected }: NodeProps) {
  const method = (data.method as string) || 'GET'
  const path = (data.path as string) || '/api/'

  return (
    <div
      className={`min-w-[200px] rounded-lg border bg-panel-header px-3 py-2 shadow-lg ${
        selected ? 'border-accent' : 'border-panel-border'
      }`}
    >
      <Handle type="target" position={Position.Left} className="!bg-accent" />
      <div className="text-xs uppercase tracking-wide text-gray-400">Endpoint</div>
      <div className="mt-1 flex items-center gap-2">
        <span
          className={`rounded px-1.5 py-0.5 text-xs font-bold ${
            method === 'GET'
              ? 'bg-green-900/50 text-green-300'
              : method === 'POST'
                ? 'bg-blue-900/50 text-blue-300'
                : method === 'PUT' || method === 'PATCH'
                  ? 'bg-yellow-900/50 text-yellow-300'
                  : 'bg-red-900/50 text-red-300'
          }`}
        >
          {method}
        </span>
        <span className="truncate font-mono text-sm text-gray-200">{path}</span>
      </div>
      <div className="mt-1 text-xs text-gray-500">maps to: {data.mapsTo as string}</div>
    </div>
  )
}
