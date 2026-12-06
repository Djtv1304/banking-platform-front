import { createContext } from 'react'
import type { Language } from '@/shared/i18n/language-store'

export const TranslationScope = createContext<Language | null>(null)
