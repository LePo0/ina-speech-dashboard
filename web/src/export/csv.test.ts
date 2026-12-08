import { describe, expect, it } from 'vitest'
import { hourlyCsv, rankingCsv, timeseriesCsv, toCsv } from './csv'

describe('toCsv', () => {
  it('sépare par des virgules et termine chaque ligne par CRLF', () => {
    expect(toCsv(['a', 'b'], [[1, 'x']])).toBe('a,b\r\n1,x\r\n')
  })

  it('échappe virgules, guillemets et sauts de ligne', () => {
    expect(toCsv(['v'], [['a,b'], ['dit "oui"'], ['l1\nl2']])).toBe(
      'v\r\n"a,b"\r\n"dit ""oui"""\r\n"l1\nl2"\r\n',
    )
  })

  it('écrit null en cellule vide et garde les booléens', () => {
    expect(toCsv(['a', 'b'], [[null, false]])).toBe('a,b\r\n,false\r\n')
  })
})

describe('exports des graphiques', () => {
  it('aplatit les séries : une ligne par chaîne et par période', () => {
    const csv = timeseriesCsv([
      {
        channel_id: 'tf1',
        channel_name: 'TF1',
        renamed_on: null,
        points: [
          { year: 2018, month: 1, female_share: 0.4, n_slots: 10 },
          { year: 2018, month: 2, female_share: null, n_slots: 0 },
        ],
      },
      { channel_id: 'd8-c8', channel_name: 'D8/C8', renamed_on: '2016-09-05', points: [] },
    ])
    expect(csv.split('\r\n')).toEqual([
      'channel_id,channel_name,year,month,female_share,n_slots',
      'tf1,TF1,2018,1,0.4,10',
      'tf1,TF1,2018,2,,0',
      '',
    ])
  })

  it('numérote le classement dans l’ordre reçu', () => {
    const csv = rankingCsv([
      { channel_id: 'a', channel_name: 'A', is_public_channel: true, female_share: 0.5, n_slots: 3 },
      { channel_id: 'b', channel_name: 'B', is_public_channel: false, female_share: 0.3, n_slots: 4 },
    ])
    expect(csv).toContain('1,a,A,true,0.5,3\r\n2,b,B,false,0.3,4')
  })

  it('exporte le profil horaire', () => {
    expect(hourlyCsv([{ hour: 5, female_share: 0.25, n_slots: 8 }])).toBe(
      'hour,female_share,n_slots\r\n5,0.25,8\r\n',
    )
  })
})
