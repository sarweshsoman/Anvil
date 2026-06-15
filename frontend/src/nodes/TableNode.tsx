import { Handle, Position, type NodeProps } from '@xyflow/react'

export function TableNode({ data, selected }: NodeProps) {
  const tableName = data.tableName as string
  return (
    <div
      className={`min-w-[160px] rounded-lg border bg-panel-header px-3 py-2 shadow-lg ${
        selected ? 'border-accent' : 'border-panel-border'
      }`}
    >
      <Handle type="source" position={Position.Right} className="!bg-accent" />
      <div className="text-xs uppercase tracking-wide text-gray-400">Table</div>
      <div className="font-semibold text-white">{tableName}</div>
    </div>
  )
}
