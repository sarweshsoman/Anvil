import { useEffect, useState } from 'react'
import { introspectSchema } from '../../api/client'
import { openDatabaseFile } from '../../lib/tauri'
import { useAppStore } from '../../store/useAppStore'
import type { DatabaseEngine, TableSchema } from '../../types'
import { ApiRoutesTab } from './ApiRoutesTab'

function TableItem({ table, onDragStart }: { table: TableSchema; onDragStart: (e: React.DragEvent) => void }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="select-none">
      <div
        draggable
        onDragStart={onDragStart}
        onClick={() => setExpanded(!expanded)}
        className="flex cursor-grab items-center gap-2 rounded px-2 py-1.5 hover:bg-panel-hover active:cursor-grabbing"
      >
        <span className="text-gray-500">{expanded ? '▼' : '▶'}</span>
        <span className="font-mono text-sm text-gray-200">{table.name}</span>
        <span className="ml-auto text-xs text-gray-500">{table.columns.length} cols</span>
      </div>
      {expanded && (
        <div className="ml-6 border-l border-panel-border pl-2">
          {table.columns.map((col) => (
            <div key={col.name} className="flex items-center gap-2 py-0.5 text-xs text-gray-400">
              {col.pk && <span className="text-yellow-500" title="Primary Key">PK</span>}
              <span className="font-mono text-gray-300">{col.name}</span>
              <span className="text-gray-600">{col.type}</span>
            </div>
          ))}
          {table.foreignKeys.map((fk) => (
            <div key={fk.column} className="py-0.5 text-xs text-purple-400">
              → {fk.refTable}.{fk.refColumn}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function SchemaExplorer() {
  const {
    connectionString,
    databaseEngine,
    schema,
    endpoints,
    projectPath,
    projectMetadata,
    isConnecting,
    leftPanelTab,
    setConnectionString,
    setDatabaseEngine,
    setSchema,
    setIsConnecting,
    setError,
    setLeftPanelTab,
    addTableNode,
  } = useAppStore()

  const [localConnection, setLocalConnection] = useState(connectionString)
  const [localEngine, setLocalEngine] = useState<DatabaseEngine>(databaseEngine)

  useEffect(() => {
    setLocalConnection(connectionString)
    setLocalEngine(databaseEngine)
  }, [connectionString, databaseEngine])

  const handleConnect = async () => {
    setIsConnecting(true)
    setError(null)
    setConnectionString(localConnection)
    setDatabaseEngine(localEngine)
    try {
      const result = await introspectSchema(localConnection)
      setSchema(result.schema)
      setDatabaseEngine(result.database_engine)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed')
      setSchema(null)
    } finally {
      setIsConnecting(false)
    }
  }

  const handlePickSqlite = async () => {
    const path = await openDatabaseFile()
    if (path) {
      const url = path.startsWith('sqlite:') ? path : `sqlite:///${path}`
      setLocalConnection(url)
      setLocalEngine('sqlite')
    }
  }

  const handleDragStart = (e: React.DragEvent, tableName: string) => {
    e.dataTransfer.setData('application/table', tableName)
    e.dataTransfer.effectAllowed = 'copy'
  }

  const handleAddTable = (tableName: string) => {
    const offset = (schema?.tables.findIndex((t) => t.name === tableName) ?? 0) * 80
    addTableNode(tableName, { x: 80, y: 80 + offset })
  }

  const engineBadge = projectMetadata?.database_engine || localEngine

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-panel-border px-3 py-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-300">Schema Explorer</h2>
          {engineBadge && engineBadge !== 'unknown' && (
            <span className="rounded bg-panel-bg px-1.5 py-0.5 text-xs capitalize text-accent">
              {engineBadge}
            </span>
          )}
        </div>
        {projectPath && (
          <p className="mt-1 truncate text-xs text-gray-500" title={projectPath}>
            {projectPath}
          </p>
        )}
      </div>

      <div className="border-b border-panel-border p-3">
        <label className="mb-1 block text-xs text-gray-500">Database Connection</label>
        <select
          value={localEngine}
          onChange={(e) => setLocalEngine(e.target.value as DatabaseEngine)}
          className="mb-2 w-full rounded border border-panel-border bg-panel-bg px-2 py-1 text-xs text-gray-200"
        >
          <option value="postgresql">PostgreSQL</option>
          <option value="sqlite">SQLite</option>
        </select>
        <input
          type="text"
          value={localConnection}
          onChange={(e) => setLocalConnection(e.target.value)}
          className="mb-2 w-full rounded border border-panel-border bg-panel-bg px-2 py-1.5 font-mono text-xs text-gray-200 outline-none focus:border-accent"
          placeholder={
            localEngine === 'sqlite'
              ? 'sqlite:///path/to/db.sqlite3'
              : 'postgresql://user:pass@host:port/db'
          }
        />
        <div className="flex gap-2">
          <button
            onClick={handleConnect}
            disabled={isConnecting}
            className="flex-1 rounded bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {isConnecting ? 'Connecting...' : 'Connect'}
          </button>
          {localEngine === 'sqlite' && (
            <button
              onClick={handlePickSqlite}
              className="rounded border border-panel-border px-2 py-1.5 text-xs text-gray-300 hover:bg-panel-hover"
              title="Pick SQLite file"
            >
              Browse
            </button>
          )}
        </div>
      </div>

      <div className="flex border-b border-panel-border">
        <button
          onClick={() => setLeftPanelTab('models')}
          className={`flex-1 px-3 py-1.5 text-xs ${
            leftPanelTab === 'models'
              ? 'border-b-2 border-accent text-white'
              : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          Models
        </button>
        <button
          onClick={() => setLeftPanelTab('routes')}
          className={`flex-1 px-3 py-1.5 text-xs ${
            leftPanelTab === 'routes'
              ? 'border-b-2 border-accent text-white'
              : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          API Routes
        </button>
      </div>

      {leftPanelTab === 'routes' ? (
        <ApiRoutesTab endpoints={endpoints} />
      ) : (
        <div className="flex-1 overflow-y-auto p-2">
          {!schema && (
            <p className="p-2 text-xs text-gray-500">
              Open a Django project or connect to a database to browse tables.
            </p>
          )}
          {schema?.tables.map((table) => (
            <div key={table.name} className="group relative">
              <TableItem table={table} onDragStart={(e) => handleDragStart(e, table.name)} />
              <button
                onClick={() => handleAddTable(table.name)}
                className="absolute right-2 top-1.5 hidden rounded bg-panel-bg px-1.5 py-0.5 text-xs text-accent group-hover:block"
                title="Add to canvas"
              >
                +
              </button>
            </div>
          ))}
        </div>
      )}

      {leftPanelTab === 'models' && schema && schema.relationships.length > 0 && (
        <div className="border-t border-panel-border p-3">
          <h3 className="mb-2 text-xs font-semibold uppercase text-gray-500">Relationships</h3>
          <div className="max-h-32 space-y-1 overflow-y-auto">
            {schema.relationships.map((rel, i) => (
              <div key={i} className="font-mono text-xs text-purple-300">
                {rel.from} → {rel.to}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
