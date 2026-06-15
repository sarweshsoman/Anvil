import { SchemaExplorer } from './panels/SchemaExplorer/SchemaExplorer'
import { WorkflowCanvas } from './panels/WorkflowCanvas/WorkflowCanvas'
import { CodePreview } from './panels/CodePreview/CodePreview'
import { scanProject } from './api/client'
import { isTauri, openProjectFolder } from './lib/tauri'
import { useAppStore } from './store/useAppStore'

export default function App() {
  const error = useAppStore((s) => s.error)
  const projectPath = useAppStore((s) => s.projectPath)
  const isScanning = useAppStore((s) => s.isScanning)
  const { setIsScanning, setError, loadProjectMetadata, resetProject } = useAppStore()

  const handleOpenProject = async () => {
    setIsScanning(true)
    setError(null)
    try {
      const path = await openProjectFolder()
      if (!path) return
      const metadata = await scanProject(path)
      loadProjectMetadata(metadata)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open project')
    } finally {
      setIsScanning(false)
    }
  }

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center justify-between border-b border-panel-border bg-panel-header px-4 py-2">
        <div className="flex items-center gap-3">
          <div className="flex h-7 w-7 items-center justify-center rounded bg-accent text-sm font-bold text-white">
            API
          </div>
          <h1 className="text-sm font-semibold text-gray-200">API Visualizer & Creator</h1>
          {isTauri() && (
            <span className="rounded bg-panel-bg px-1.5 py-0.5 text-xs text-gray-500">Desktop</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleOpenProject}
            disabled={isScanning}
            className="rounded bg-accent px-3 py-1 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {isScanning ? 'Scanning...' : 'Open Project'}
          </button>
          <button
            onClick={resetProject}
            className="rounded border border-panel-border px-3 py-1 text-xs text-gray-300 hover:bg-panel-hover"
          >
            New
          </button>
          {projectPath && (
            <span className="max-w-[200px] truncate text-xs text-gray-500" title={projectPath}>
              {projectPath.split('/').pop()}
            </span>
          )}
        </div>
      </header>

      {error && (
        <div className="border-b border-red-900 bg-red-950/50 px-4 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="grid flex-1 grid-cols-[280px_1fr_420px] overflow-hidden">
        <aside className="border-r border-panel-border bg-panel-header">
          <SchemaExplorer />
        </aside>
        <main className="overflow-hidden">
          <WorkflowCanvas />
        </main>
        <aside className="border-l border-panel-border bg-panel-header">
          <CodePreview />
        </aside>
      </div>
    </div>
  )
}
