import { navigation } from '@/shared/i18n/navigation-messages'
import { interfaceMessages } from '@/shared/i18n/interface-messages'
import { registrationMessages } from '@/shared/i18n/registration-messages'
import { clientSearchMessages } from '@/shared/i18n/client-search-messages'
import { clientProfileMessages } from '@/shared/i18n/client-profile-messages'
import { clientContactMessages } from '@/shared/i18n/client-contact-messages'
import { clientErrorMessages } from '@/shared/i18n/client-error-messages'
import { securityMessages } from '@/shared/i18n/security-messages'
import { productListMessages } from '@/shared/i18n/product-list-messages'
import type { Language } from '@/shared/i18n/language-store'

export const messageCatalogs = [
  navigation, interfaceMessages, registrationMessages,
  clientSearchMessages, clientProfileMessages, clientContactMessages, clientErrorMessages, securityMessages, productListMessages,
] as const

export const english = {
  ...navigation, ...interfaceMessages, ...registrationMessages,
  ...clientSearchMessages, ...clientProfileMessages, ...clientContactMessages, ...clientErrorMessages, ...securityMessages, ...productListMessages,
} as const

export type Message = keyof typeof english
export type MessageValues = Readonly<Record<string, string | number>>

export function interpolate(message: string, values: MessageValues = {}) {
  return message.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (token, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : token,
  )
}

export function isMessage(source: string): source is Message {
  return Object.hasOwn(english, source)
}

export function translate(language: Language, source: Message, values?: MessageValues) {
  if (language === 'es') return interpolate(source, values)
  const translation = isMessage(source) ? english[source] : undefined
  if (!translation?.trim() && import.meta.env.DEV) console.warn('Missing English translation:', source)
  return interpolate(translation?.trim() ? translation : source, values)
}
