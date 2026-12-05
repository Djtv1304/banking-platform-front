import { useCallback, useContext } from 'react'

import { isMessage, translate, type Message, type MessageValues } from '@/shared/i18n/catalog'
import { useLanguageStore } from '@/shared/i18n/language-store'
import { TranslationScope } from '@/shared/i18n/translation-scope'

export function useLanguage() {
  const scoped = useContext(TranslationScope)
  return useLanguageStore((state) => scoped ?? state.language)
}

export function useTranslate() {
  const language = useLanguage()
  return useCallback((source: Message, values?: MessageValues) => translate(language, source, values), [language])
}

/** For existing authored messages delivered as strings, such as Zod field errors. */
export function useTranslateKnown() {
  const t = useTranslate()
  return (source: string) => isMessage(source) ? t(source) : source
}
