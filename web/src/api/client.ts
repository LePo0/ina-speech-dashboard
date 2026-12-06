// Client HTTP minimal : construit l'URL, appelle fetch, lève ApiError si le statut n'est pas 2xx.

/** Base de l'API. Vide en dev : Vite proxifie /api vers localhost:8000 (vite.config.ts). */
const API_URL: string = import.meta.env.VITE_API_URL ?? ''

export type QueryValue = string | number | readonly string[] | undefined
export type QueryParams = Record<string, QueryValue>

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Les listes deviennent des paramètres répétés (?channels=a&channels=b), format attendu par FastAPI. */
export function buildUrl(path: string, params: QueryParams = {}, base: string = API_URL): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue
    if (Array.isArray(value)) {
      for (const item of value) search.append(key, item)
    } else {
      search.append(key, String(value))
    }
  }
  const query = search.toString()
  return `${base}${path}${query ? `?${query}` : ''}`
}

/** Extrait un message lisible d'une erreur FastAPI ({"detail": "..."} ou {"detail": [{"msg": ...}]}). */
async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object' && 'detail' in body) {
      const { detail } = body
      if (typeof detail === 'string') return detail
      if (Array.isArray(detail)) {
        return detail
          .map((d: unknown) =>
            d && typeof d === 'object' && 'msg' in d ? String(d.msg) : String(d),
          )
          .join(' ; ')
      }
    }
  } catch {
    // corps absent ou non JSON : message générique ci-dessous
  }
  return `Erreur ${response.status}`
}

export async function getJson<T>(
  path: string,
  params?: QueryParams,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(buildUrl(path, params), { signal })
  if (!response.ok) {
    throw new ApiError(response.status, await errorMessage(response))
  }
  return (await response.json()) as T
}
