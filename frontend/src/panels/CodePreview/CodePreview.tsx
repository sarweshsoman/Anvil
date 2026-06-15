import Editor from '@monaco-editor/react'
import JSZip from 'jszip'
import { useCallback, useEffect, useRef } from 'react'
import { generateDjangoCode, mergeDjangoCode } from '../../api/client'
import { isTauri, writeProjectFiles } from '../../lib/tauri'
import { useAppStore } from '../../store/useAppStore'
import { CODE_TABS, type CodeTab } from '../../types'

function resolveExistingTabKey(
  activeTab: CodeTab,
  existingFiles: Record<string, string>,
): string | null {
  const filename = activeTab.split('/').pop() || activeTab
  for (const key of Object.keys(existingFiles)) {
    if (key.endsWith(filename)) return key
  }
  return null
}

export function CodePreview() {
  const {
    schema,
    nodes,
    edges,
    generatedFiles,
    existingFiles,
    mergeDiff,
    activeTab,
    isGenerating,
    projectName,
    projectPath,
    databaseEngine,
    projectMetadata,
    previewMode,
    setGeneratedFiles,
    setMergeDiff,
    setActiveTab,
    setIsGenerating,
    setError,
    setProjectName,
    setPreviewMode,
  } = useAppStore()

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const runCodegen = useCallback(async () => {
    if (!schema) {
      setGeneratedFiles({})
      setMergeDiff({})
      return
    }
    setIsGenerating(true)
    try {
      if (projectPath && Object.keys(existingFiles).length > 0) {
        const result = await mergeDjangoCode(
          schema,
          { nodes, edges },
          projectPath,
          projectName,
          existingFiles,
        )
        setGeneratedFiles(result.files)
        setMergeDiff(result.diff)
      } else {
        const files = await generateDjangoCode(
          schema,
          { nodes, edges },
          projectName,
          databaseEngine,
          projectMetadata?.database_config,
        )
        setGeneratedFiles(files)
        setMergeDiff({})
      }
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Codegen failed')
    } finally {
      setIsGenerating(false)
    }
  }, [
    schema,
    nodes,
    edges,
    projectName,
    projectPath,
    existingFiles,
    databaseEngine,
    projectMetadata,
    setGeneratedFiles,
    setMergeDiff,
    setIsGenerating,
    setError,
  ])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(runCodegen, 300)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [runCodegen])

  const existingKey = resolveExistingTabKey(activeTab, existingFiles)
  const diffLines = existingKey ? mergeDiff[existingKey] || [] : []

  let currentCode = generatedFiles[activeTab] || ''
  if (previewMode === 'existing' && existingKey) {
    currentCode = existingFiles[existingKey] || ''
  } else if (previewMode === 'diff' && diffLines.length > 0) {
    currentCode = diffLines.join('\n')
  }

  const availableTabs = CODE_TABS.filter(
    (tab) => generatedFiles[tab] !== undefined || resolveExistingTabKey(tab, existingFiles),
  )

  const handleCopy = async () => {
    await navigator.clipboard.writeText(currentCode)
  }

  const handleExport = async () => {
    if (Object.keys(generatedFiles).length === 0) return
    const zip = new JSZip()
    for (const [path, content] of Object.entries(generatedFiles)) {
      zip.file(path, content)
    }
    const blob = await zip.generateAsync({ type: 'blob' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${projectName}.zip`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleApply = async () => {
    if (!projectPath || Object.keys(generatedFiles).length === 0) return
    if (!window.confirm(`Apply changes to ${projectPath}? A backup will be created.`)) return
    try {
      const patchFiles: Record<string, string> = {}
      for (const [path, content] of Object.entries(generatedFiles)) {
        const existing = resolveExistingTabKey(path as CodeTab, existingFiles)
        if (existing || path.startsWith('api/')) {
          patchFiles[existing || path] = content
        }
      }
      for (const [relPath, content] of Object.entries(generatedFiles)) {
        const match = Object.keys(existingFiles).find((k) => k.endsWith(relPath.split('/').pop()!))
        patchFiles[match || relPath] = content
      }
      await writeProjectFiles(projectPath, patchFiles)
      setError(null)
      setPreviewMode('existing')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply changes')
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-panel-border px-3 py-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-gray-300">Code</h2>
          <input
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="w-28 rounded border border-panel-border bg-panel-bg px-2 py-0.5 font-mono text-xs text-gray-300"
          />
        </div>
        <div className="flex gap-1">
          {projectPath && (
            <>
              <button
                onClick={() => setPreviewMode('existing')}
                className={`rounded px-2 py-1 text-xs ${
                  previewMode === 'existing'
                    ? 'bg-accent/30 text-white'
                    : 'text-gray-400 hover:bg-panel-hover'
                }`}
              >
                Existing
              </button>
              <button
                onClick={() => setPreviewMode('generated')}
                className={`rounded px-2 py-1 text-xs ${
                  previewMode === 'generated'
                    ? 'bg-accent/30 text-white'
                    : 'text-gray-400 hover:bg-panel-hover'
                }`}
              >
                Merged
              </button>
              <button
                onClick={() => setPreviewMode('diff')}
                className={`rounded px-2 py-1 text-xs ${
                  previewMode === 'diff'
                    ? 'bg-accent/30 text-white'
                    : 'text-gray-400 hover:bg-panel-hover'
                }`}
              >
                Diff
              </button>
            </>
          )}
          <button
            onClick={handleCopy}
            disabled={!currentCode}
            className="rounded border border-panel-border px-2 py-1 text-xs text-gray-300 hover:bg-panel-hover disabled:opacity-50"
          >
            Copy
          </button>
          {projectPath && isTauri() ? (
            <button
              onClick={handleApply}
              disabled={availableTabs.length === 0}
              className="rounded bg-accent px-2 py-1 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
            >
              Apply
            </button>
          ) : (
            <button
              onClick={handleExport}
              disabled={availableTabs.length === 0}
              className="rounded bg-accent px-2 py-1 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
            >
              Export ZIP
            </button>
          )}
        </div>
      </div>

      <div className="flex overflow-x-auto border-b border-panel-border">
        {(availableTabs.length > 0 ? availableTabs : CODE_TABS).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab as CodeTab)}
            className={`shrink-0 border-b-2 px-3 py-1.5 font-mono text-xs ${
              activeTab === tab
                ? 'border-accent text-white'
                : 'border-transparent text-gray-500 hover:text-gray-300'
            }`}
          >
            {tab.split('/').pop()}
          </button>
        ))}
      </div>

      <div className="relative flex-1">
        {isGenerating && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-panel-bg/60 text-sm text-gray-400">
            Generating...
          </div>
        )}
        {!schema ? (
          <div className="flex h-full items-center justify-center p-4 text-center text-sm text-gray-500">
            Open a Django project or connect to a database to preview code
          </div>
        ) : (
          <Editor
            height="100%"
            language={previewMode === 'diff' ? 'diff' : 'python'}
            theme="vs-dark"
            value={currentCode}
            options={{
              readOnly: true,
              minimap: { enabled: false },
              fontSize: 13,
              scrollBeyondLastLine: false,
              wordWrap: 'on',
            }}
          />
        )}
      </div>
    </div>
  )
}
