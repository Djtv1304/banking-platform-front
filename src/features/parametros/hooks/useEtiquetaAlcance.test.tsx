import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { useEtiquetaAlcance } from '@/features/parametros/hooks/useEtiquetaAlcance'

function Ejemplo() {
  const etiqueta = useEtiquetaAlcance()
  return <>{etiqueta('042', [{ idAgencia: '042', codigo: 'QA-ñ', esMatriz: true }])}</>
}

describe('etiqueta de alcance', () => {
  it('localiza la etiqueta sin cambiar el código ni el identificador', () => {
    const html = renderToStaticMarkup(<TranslationScope.Provider value="en"><Ejemplo /></TranslationScope.Provider>)
    expect(html).toContain('Branch QA-ñ (042) · Head office')
  })
})
