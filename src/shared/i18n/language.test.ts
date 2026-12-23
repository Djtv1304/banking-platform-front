import { describe, expect, it, vi } from 'vitest'

import { english, messageCatalogs, translate, type Message } from '@/shared/i18n/catalog'
import { formatCurrency, monthName } from '@/shared/i18n/formats'
import { resolveLanguage } from '@/shared/i18n/language-store'

describe('language preference', () => {
  it.each([
    [['es-EC', 'en-US'], 'es'],
    [['en-US', 'es-EC'], 'en'],
    [['fr-FR', 'en-GB', 'es-EC'], 'en'],
    [['fr-FR', 'ES-EC', 'en-US'], 'es'],
    [['de-DE', 'fr-FR'], 'es'],
    [[], 'es'],
  ] as const)('resolves %j to %s in system mode', (languages, expected) => {
    expect(resolveLanguage('system', languages)).toBe(expected)
  })

  it('gives explicit preferences priority over the browser', () => {
    expect(resolveLanguage('en', ['es-EC'])).toBe('en')
    expect(resolveLanguage('es', ['en-US'])).toBe('es')
  })
})

describe('catalog integrity', () => {
  const parameters = (message: string) => [...message.matchAll(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g)]
    .map((match) => match[1])
    .sort()

  it('has no collisions between namespaces or empty translations, and preserves template parameters', () => {
    expect(Object.keys(english).length).toBe(messageCatalogs.flatMap(Object.keys).length)
    for (const [source, translation] of Object.entries(english)) {
      expect(source.trim()).not.toBe('')
      expect(translation.trim(), source).not.toBe('')
      expect(parameters(translation), source).toEqual(parameters(source))
    }
  })

  it('keeps the accents in the Spanish source', () => {
    const sinTilde = /(?<!\p{L})(\p{L}+[cs]ion|parametros?|numeros?|minimos?|maximos?|ultim[oa]s?|codigos?|creditos?|debitos?|limites?|dias?|catalogos?|vinculos?|digitos?|modulos?|periodos?|historicos?|unicamente|despues|todavia|tambien|para mi)(?!\p{L})/iu
    const visible = (source: string) => source.replace(/\{[^}]*\}/g, '')
    expect(Object.keys(english).filter((source) => sinTilde.test(visible(source)))).toEqual([])
  })

  it('falls back to the Spanish source for an unexpectedly missing English key', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const missing = 'Mensaje ausente' as Message
      expect(translate('en', missing)).toBe(missing)
      expect(warning).toHaveBeenCalledWith('Missing English translation:', missing)
    } finally {
      warning.mockRestore()
    }
  })

  it('interpolates parameters without modifying user data', () => {
    expect(translate('en', 'Agencia {v1}', { v1: 'Matriz Norte' })).toBe('Branch Matriz Norte')
  })
})

describe('presentation formats', () => {
  it('changes the USD formatting in the UI and translates the month name', () => {
    expect(formatCurrency('es', 12480.35, 'USD')).toMatch(/12\.480,35/)
    expect(formatCurrency('en', 12480.35, 'USD')).toBe('$12,480.35')
    expect(monthName('es', 0)).toBe('enero')
    expect(monthName('en', 0)).toBe('January')
  })
})
