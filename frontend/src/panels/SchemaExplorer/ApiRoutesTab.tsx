import type { ApiEndpoint } from '../../types'

export function ApiRoutesTab({ endpoints }: { endpoints: ApiEndpoint[] }) {
  if (endpoints.length === 0) {
    return (
      <p className="p-3 text-xs text-gray-500">
        No API routes found. Open a Django project or wire endpoints on the canvas.
      </p>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto p-2">
      {endpoints.map((ep, i) => (
        <div
          key={`${ep.path}-${ep.viewset}-${i}`}
          className="mb-2 rounded border border-panel-border bg-panel-bg p-2"
        >
          <div className="flex items-center gap-2">
            <span className="rounded bg-green-900/40 px-1.5 py-0.5 text-xs font-bold text-green-300">
              {ep.method}
            </span>
            <span className="truncate font-mono text-xs text-gray-200">{ep.path}</span>
          </div>
          <div className="mt-1 text-xs text-gray-500">
            ViewSet: <span className="text-gray-400">{ep.viewset}</span>
            {ep.model && (
              <>
                {' '}
                · Model: <span className="text-gray-400">{ep.model}</span>
              </>
            )}
          </div>
          {ep.operations.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {ep.operations.map((op) => (
                <span key={op} className="rounded bg-accent/20 px-1 py-0.5 text-xs text-blue-200">
                  {op}
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
