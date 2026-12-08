// Langue de l'interface : paramètre `lang` de l'URL (un lien partagé garde sa langue),
// français par défaut. Met à jour <html lang> et le titre de l'onglet.

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { getSearch, pushSearch, subscribeToUrl } from '../filters/useFilters'
import { DEFAULT_LANG, type Lang, LANGS, MESSAGES, type Messages } from './messages'

export function parseLang(search: string): Lang {
  const value = new URLSearchParams(search).get('lang')
  return LANGS.find((lang) => lang === value) ?? DEFAULT_LANG
}

export function useI18n(): { lang: Lang; m: Messages; setLang: (lang: Lang) => void } {
  const lang = parseLang(useSyncExternalStore(subscribeToUrl, getSearch))
  const m = MESSAGES[lang]

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = m.documentTitle
  }, [lang, m])

  const setLang = useCallback((next: Lang) => {
    const params = new URLSearchParams(window.location.search)
    // Langue par défaut : pas de paramètre, pour garder des liens courts.
    if (next === DEFAULT_LANG) params.delete('lang')
    else params.set('lang', next)
    pushSearch(params)
  }, [])

  return { lang, m, setLang }
}
