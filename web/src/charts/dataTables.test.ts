import { describe, expect, it } from 'vitest'
import { hourlyTable, rankingTable, timeseriesTable } from './dataTables'

describe('tableaux de données', () => {
  it('met une colonne par chaîne et signale les périodes sans mesure', () => {
    const table = timeseriesTable(
      [
        {
          channel_id: 'tf1',
          channel_name: 'TF1',
          renamed_on: null,
          points: [
            { year: 2016, month: null, female_share: 0.4, n_slots: 10 },
            { year: 2018, month: null, female_share: 0.42, n_slots: 10 },
          ],
        },
        {
          channel_id: 'm6',
          channel_name: 'M6',
          renamed_on: null,
          points: [{ year: 2017, month: null, female_share: null, n_slots: 3 }],
        },
      ],
      'year',
    )
    expect(table.columns).toEqual(['Année', 'TF1', 'M6'])
    expect(table.rows).toEqual([
      ['2016', '40 %', 'pas de mesure'],
      ['2017', 'pas de mesure', '—'],
      ['2018', '42 %', 'pas de mesure'],
    ])
  })

  it('libelle les mois en toutes lettres', () => {
    const table = timeseriesTable(
      [
        {
          channel_id: 'rtl',
          channel_name: 'RTL',
          renamed_on: null,
          points: [{ year: 2005, month: 3, female_share: 0.3, n_slots: 40 }],
        },
      ],
      'month',
    )
    expect(table.columns[0]).toBe('Mois')
    expect(table.rows[0][0]).toBe('mars 2005')
  })

  it('donne rang, statut et nombre de tranches du classement', () => {
    const table = rankingTable([
      { channel_id: 'a', channel_name: 'A', is_public_channel: true, female_share: 0.5, n_slots: 1200 },
    ])
    expect(table.rows).toEqual([['1', 'A', 'Service public', '50 %', '1 200']])
  })

  it('libelle les heures', () => {
    expect(hourlyTable([{ hour: 5, female_share: 0.25, n_slots: 8 }]).rows).toEqual([['5 h', '25 %', '8']])
  })
})
