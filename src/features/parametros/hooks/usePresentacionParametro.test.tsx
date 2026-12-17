import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { usePresentacionParametro } from '@/features/parametros/hooks/usePresentacionParametro'
import { TranslationScope } from '@/shared/i18n/translation-scope'

function Ejemplo() {
  const { fechaCivil, valorVisible } = usePresentacionParametro()
  return <>{fechaCivil('2026-12-15')} | {valorVisible('Booleano', 'true')} | {valorVisible('Texto', 'true')} | {valorVisible('Texto', 'Valor propio ñ')}</>
}

describe('presentación de parámetros', () => {
  it('localiza el día civil y el booleano sin cambiar texto libre que coincide con etiquetas', () => {
    const htmlEn = renderToStaticMarkup(<TranslationScope.Provider value="en"><Ejemplo /></TranslationScope.Provider>)
    const htmlEs = renderToStaticMarkup(<TranslationScope.Provider value="es"><Ejemplo /></TranslationScope.Provider>)
    expect(htmlEn).toContain('Dec 15, 2026 | Enabled | true | Valor propio ñ')
    expect(htmlEs).toContain('15 dic 2026 | Activado | true | Valor propio ñ')
  })
})
