import { describe, expect, it, vi } from 'vitest'
import { ApiError, buildUrl, getJson } from './client'

describe('buildUrl', () => {
  it('répète les paramètres de liste', () => {
    expect(buildUrl('/api/timeseries', { channels: ['tf1', 'france-2'], year_from: 2010 }, '')).toBe(
      '/api/timeseries?channels=tf1&channels=france-2&year_from=2010',
    )
  })

  it('ignore les paramètres undefined et préfixe la base', () => {
    expect(buildUrl('/api/ranking', { media: 'tv', year: undefined }, 'https://api.test')).toBe(
      'https://api.test/api/ranking?media=tv',
    )
  })

  it('n’ajoute pas de « ? » sans paramètre', () => {
    expect(buildUrl('/api/health', {}, '')).toBe('/api/health')
  })
})

function mockFetch(status: number, body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

describe('getJson', () => {
  it('renvoie le JSON si le statut est 2xx', async () => {
    const fetchSpy = mockFetch(200, [{ hour: 10, female_share: 0.3, n_slots: 4 }])
    await expect(getJson('/api/hourly', { media: 'tv' })).resolves.toEqual([
      { hour: 10, female_share: 0.3, n_slots: 4 },
    ])
    expect(fetchSpy).toHaveBeenCalledWith('/api/hourly?media=tv', { signal: undefined })
  })

  it('lève ApiError avec le detail FastAPI (chaîne)', async () => {
    mockFetch(422, { detail: 'year_from (2018) doit être inférieur ou égal à year_to (2010)' })
    const error = await getJson('/api/hourly').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 422, message: expect.stringContaining('year_from') })
  })

  it('lève ApiError avec les messages de validation (liste)', async () => {
    mockFetch(422, { detail: [{ msg: 'Input should be tv or radio' }, { msg: 'Field required' }] })
    await expect(getJson('/api/channels')).rejects.toThrow(
      'Input should be tv or radio ; Field required',
    )
  })

  it('donne un message générique si le corps n’est pas du JSON', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('boom', { status: 500 }))
    await expect(getJson('/api/ranking')).rejects.toThrow('Erreur 500')
  })
})
