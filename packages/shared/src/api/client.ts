export type PortalKind = 'web' | 'partner' | 'admin'

const viteEnv = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {}

export function getApiBaseUrl(): string {
  const configured = viteEnv.VITE_API_BASE_URL?.trim() ?? ''
  return configured.replace(/\/+$/, '')
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  const normalized = path.startsWith('/') ? path : `/${path}`
  const base = getApiBaseUrl()
  return base ? `${base}${normalized}` : normalized
}

export function getPortalUrl(portal: PortalKind): string {
  const envMap: Record<PortalKind, string | undefined> = {
    web: viteEnv.VITE_WEB_URL,
    partner: viteEnv.VITE_PARTNER_URL,
    admin: viteEnv.VITE_ADMIN_URL,
  }
  const fromEnv = envMap[portal]?.trim()
  if (fromEnv) return fromEnv.replace(/\/+$/, '')

  if (typeof window !== 'undefined') {
    const host = window.location.hostname
    if (host === 'localhost' || host === '127.0.0.1') {
      const portMap: Record<PortalKind, number> = { web: 5173, partner: 5174, admin: 5175 }
      return `http://${host}:${portMap[portal]}`
    }
  }

  const domainMap: Record<PortalKind, string> = {
    web: 'https://dinevina-demo.duckdns.org',
    partner: 'https://dinevina-partner.duckdns.org',
    admin: 'https://dinevina-admin.duckdns.org',
  }
  return domainMap[portal]
}

export async function apiFetch(path: string, options?: RequestInit): Promise<Response> {
  return fetch(apiUrl(path), {
    ...options,
    credentials: 'include',
  })
}

export async function fetchVenueFilters<T>(signal?: AbortSignal): Promise<T> {
  const response = await apiFetch('/api/venues/filters', { signal })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return (await response.json()) as T
}
