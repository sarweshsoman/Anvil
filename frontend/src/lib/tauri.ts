declare global {
  interface Window {
    __TAURI__?: unknown
  }
}

export function isTauri(): boolean {
  return typeof window !== 'undefined' && Boolean(window.__TAURI__)
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri()) {
    throw new Error('Tauri API not available')
  }
  const { invoke: tauriInvoke } = await import('@tauri-apps/api/core')
  return tauriInvoke<T>(cmd, args)
}

let cachedBackendUrl: string | null = null

export async function getBackendUrl(): Promise<string> {
  if (!isTauri()) {
    return '/api'
  }
  if (cachedBackendUrl) return cachedBackendUrl
  const url = await invoke<string>('get_backend_url')
  cachedBackendUrl = `${url}/api`
  return cachedBackendUrl
}

export async function openProjectFolder(): Promise<string | null> {
  if (!isTauri()) {
    const path = window.prompt('Enter Django project path:')
    return path || null
  }
  return invoke<string | null>('open_project_folder')
}

export async function openDatabaseFile(): Promise<string | null> {
  if (!isTauri()) {
    return null
  }
  return invoke<string | null>('open_database_file')
}

export async function writeProjectFiles(
  projectPath: string,
  files: Record<string, string>,
): Promise<void> {
  if (!isTauri()) {
    throw new Error('Write to project is only available in the desktop app')
  }
  await invoke('write_project_files', { projectPath, files })
}
