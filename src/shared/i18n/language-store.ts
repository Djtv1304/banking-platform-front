import { create } from 'zustand'

export type Language = 'es' | 'en'
export type LanguagePreference = 'system' | Language

export const LANGUAGE_STORAGE_KEY = 'enquocoop-language'
export const LOCALES = { es: 'es-EC', en: 'en-US' } as const

function isPreference(value: unknown): value is LanguagePreference {
  return value === 'system' || value === 'es' || value === 'en'
}

export function resolveLanguage(preference: LanguagePreference, languages: readonly string[]): Language {
  if (preference !== 'system') return preference

  for (const tag of languages) {
    const language = tag.toLowerCase().split('-')[0]
    if (language === 'es' || language === 'en') return language
  }

  return 'es'
}

function browserLanguages() {
  if (typeof window === 'undefined') return []
  return window.navigator.languages ?? [window.navigator.language]
}

function savedPreference(): LanguagePreference {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY)
    return isPreference(saved) ? saved : 'system'
  } catch {
    return 'system'
  }
}

interface LanguageState {
  preference: LanguagePreference
  language: Language
  setPreference: (preference: LanguagePreference) => void
}

const preference = savedPreference()

export const useLanguageStore = create<LanguageState>()((set) => ({
  preference,
  language: resolveLanguage(preference, browserLanguages()),
  setPreference: (next) => {
    if (!isPreference(next)) return
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next)
    } catch {
      // The current tab can still change language if browser storage is unavailable.
    }
    set({ preference: next, language: resolveLanguage(next, browserLanguages()) })
  },
}))

export function initLanguage() {
  function syncDocument() {
    document.documentElement.lang = useLanguageStore.getState().language
  }

  function browserLanguageChanged() {
    if (useLanguageStore.getState().preference === 'system') {
      useLanguageStore.setState({ language: resolveLanguage('system', browserLanguages()) })
    }
  }

  syncDocument()
  const unsubscribe = useLanguageStore.subscribe(syncDocument)
  window.addEventListener('languagechange', browserLanguageChanged)
  return () => {
    unsubscribe()
    window.removeEventListener('languagechange', browserLanguageChanged)
  }
}
