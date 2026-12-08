import { describe, expect, it } from 'vitest'
import {
  addChannel,
  defaultFilters,
  MAX_CHANNELS,
  parseFilters,
  serializeFilters,
} from './urlState'

describe('parseFilters', () => {
  it('donne les défauts TV pour une URL vide', () => {
    expect(parseFilters('')).toEqual(defaultFilters('tv'))
    expect(parseFilters('').yearFrom).toBe(2010)
  })

  it('donne les défauts radio, qui remontent à 1995', () => {
    const filters = parseFilters('?media=radio')
    expect(filters.media).toBe('radio')
    expect(filters.yearFrom).toBe(1995)
    expect(filters.channels).toEqual(['france-inter', 'rtl'])
  })

  it('lit une URL complète', () => {
    const filters = parseFilters(
      '?media=tv&year=2015&year_from=2012&year_to=2016&channels=tf1&channels=d8-c8',
    )
    expect(filters).toEqual({
      media: 'tv',
      year: 2015,
      yearFrom: 2012,
      yearTo: 2016,
      granularity: 'year',
      channels: ['tf1', 'd8-c8'],
    })
  })

  it('remplace les valeurs invalides par les défauts', () => {
    const filters = parseFilters('?media=cinema&year=abc&year_from=1800&year_to=2030')
    expect(filters).toEqual(defaultFilters('tv'))
  })

  it('refuse une année TV avant 2010', () => {
    const filters = parseFilters('?media=tv&year=2005&year_from=1995')
    expect(filters.year).toBe(2018)
    expect(filters.yearFrom).toBe(2010)
  })

  it('lit la granularité, par année par défaut', () => {
    expect(parseFilters('?granularity=month').granularity).toBe('month')
    expect(parseFilters('?granularity=week').granularity).toBe('year')
  })

  it('remet la période dans l’ordre', () => {
    const filters = parseFilters('?year_from=2018&year_to=2012')
    expect([filters.yearFrom, filters.yearTo]).toEqual([2012, 2018])
  })

  it('dédoublonne, filtre et limite les chaînes', () => {
    const ids = ['a', 'a', 'b', 'BAD ID', 'c', 'd', 'e', 'f', 'g']
    const search = ids.map((id) => `channels=${encodeURIComponent(id)}`).join('&')
    expect(parseFilters(`?${search}`).channels).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(parseFilters(`?${search}`).channels).toHaveLength(MAX_CHANNELS)
  })
})

describe('serializeFilters', () => {
  it('fait un aller-retour sans perte', () => {
    const filters = {
      media: 'radio' as const,
      year: 2001,
      yearFrom: 1998,
      yearTo: 2004,
      granularity: 'month' as const,
      channels: ['france-inter', 'rtl'],
    }
    expect(parseFilters(serializeFilters(filters))).toEqual(filters)
  })

  it('garde une sélection vide au lieu de revenir aux défauts', () => {
    const filters = { ...defaultFilters('tv'), channels: [] }
    expect(parseFilters(serializeFilters(filters)).channels).toEqual([])
  })

  it('produit des paramètres répétés pour les chaînes', () => {
    const search = serializeFilters({ ...defaultFilters('tv'), channels: ['tf1', 'france-2'] })
    expect(search).toContain('channels=tf1&channels=france-2')
  })
})

describe('addChannel', () => {
  it('ajoute une chaîne absente à la fin', () => {
    expect(addChannel(['tf1'], 'm6')).toEqual(['tf1', 'm6'])
  })

  it('ne duplique pas une chaîne déjà comparée', () => {
    expect(addChannel(['tf1', 'm6'], 'tf1')).toEqual(['tf1', 'm6'])
  })

  it('fait sortir la plus ancienne quand la liste est pleine', () => {
    expect(addChannel(['a', 'b', 'c', 'd', 'e'], 'f')).toEqual(['b', 'c', 'd', 'e', 'f'])
  })
})
