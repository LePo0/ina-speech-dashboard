import { afterEach, describe, expect, it } from 'vitest'
import { rankingTable } from '../charts/dataTables'
import { formatShare, hourlyOption, periodLabel } from '../charts/options'
import { LANGS, MESSAGES } from './messages'
import { parseLang } from './useI18n'

describe('dictionnaires', () => {
  it('ont les mêmes clés dans toutes les langues', () => {
    const keys = (lang: (typeof LANGS)[number]) => Object.keys(MESSAGES[lang]).sort()
    for (const lang of LANGS) expect(keys(lang)).toEqual(keys('fr'))
  })

  it('formatent parts, nombres, heures et pluriels selon la langue', () => {
    const { fr, en } = MESSAGES
    expect([fr.share(0.4375), en.share(0.4375), en.share(null)]).toEqual(['44 %', '44%', '—'])
    expect(en.number(1200)).toBe('1,200')
    expect([fr.hour(9), en.hour(9)]).toEqual(['9 h', '09:00'])
    expect([en.slots(1), en.slots(3)]).toEqual(['1 slot measured', '3 slots measured'])
    expect(fr.slots(2)).toBe('2 tranches mesurées')
  })
})

describe('textes des graphiques en anglais', () => {
  const en = MESSAGES.en

  it('libelle mois, parts et heures', () => {
    expect(periodLabel('2001-11', en)).toBe('Nov 2001')
    expect(formatShare(0.5, en)).toBe('50%')
    const option = hourlyOption([{ hour: 5, female_share: 0.25, n_slots: 8 }], undefined, en)
    expect(option.xAxis).toMatchObject({ data: ['05:00'] })
  })

  it('traduit les tableaux de données', () => {
    const table = rankingTable(
      [{ channel_id: 'a', channel_name: 'A', is_public_channel: true, female_share: 0.5, n_slots: 1200 }],
      en,
    )
    expect(table.columns).toEqual(['Rank', 'Channel', 'Status', "Women's share", 'Slots measured'])
    expect(table.rows[0]).toEqual(['1', 'A', 'Public service', '50%', '1,200'])
  })
})

describe('parseLang', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('lit la langue de l’URL, français par défaut ou si inconnue', () => {
    expect(parseLang('?lang=en')).toBe('en')
    expect(parseLang('')).toBe('fr')
    expect(parseLang('?lang=de')).toBe('fr')
  })
})
