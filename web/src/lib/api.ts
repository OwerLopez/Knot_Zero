const root = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

export function apiURL(path: string) {
  return root + '/api/' + path
}

export async function apiJSON<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(apiURL(path), options)
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    const body = await response.json().catch(() => null)
    const detail = typeof body?.detail === 'string' ? body.detail : null
    throw new Error(detail ?? `Servicio de evidencia no disponible (HTTP ${response.status}).`)
  }
  return response.json() as Promise<T>
}
