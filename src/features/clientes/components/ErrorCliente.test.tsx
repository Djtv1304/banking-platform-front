import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ErrorCliente } from '@/features/clientes/components/ErrorCliente'
import { ApiError } from '@/shared/api'
import { TranslationScope } from '@/shared/i18n/translation-scope'

describe('orientación para errores de clientes', () => {
  it('traduce por código y conserva la referencia de soporte', () => {
    const error = new ApiError('Detalle del servidor', 409, 'EMAIL_DUPLICADO', [], 'qa-ref-123')
    const vista = renderToStaticMarkup(
      <TranslationScope.Provider value="en"><ErrorCliente error={error} /></TranslationScope.Provider>,
    )
    expect(vista).toContain('This email is already registered for this client.')
    expect(vista).toContain('qa-ref-123')
    expect(vista).toContain('Support code')
  })

  it('conserva un error externo aunque su texto coincida con una etiqueta del catálogo', () => {
    const error = new ApiError('Activo', 409, 'QA_EXTERNO')
    const vista = renderToStaticMarkup(
      <TranslationScope.Provider value="en"><ErrorCliente error={error} /></TranslationScope.Provider>,
    )
    expect(vista).toContain('>Activo<')
  })

  it('conserva la indicación del servidor cuando el código no se reconoce', () => {
    const error = new ApiError('Selecciona la agencia del responsable.', 409, 'QA_CODE')
    const vista = renderToStaticMarkup(
      <TranslationScope.Provider value="en"><ErrorCliente error={error} /></TranslationScope.Provider>,
    )
    expect(vista).toContain('Selecciona la agencia del responsable.')
  })
})
