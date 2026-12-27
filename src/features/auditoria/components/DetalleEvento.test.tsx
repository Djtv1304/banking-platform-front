import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { DetalleEvento } from '@/features/auditoria/components/DetalleEvento'
import { detalleEventoSchema } from '@/features/auditoria/api/auditoria.contract'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

describe('detalle de auditoría ES/EN', () => {
  it('traduce las etiquetas y conserva datos del registro y códigos desconocidos', () => {
    const evento = detalleEventoSchema.parse({ aprobacion: null, relacionados: [], cambios: null, id: 42, idEvento: null, codigoEvento: 'QA_EVENTO_PERSONAL', modulo: null, severidad: 'Informativo', fechaHoraUtc: null, fechaHoraLocal: null, usuario: null, nombreUsuario: null, agencia: null, canal: null, origen: null, resultado: 'Exitoso', tipoObjetivo: null, idObjetivo: null, correlacion: null, descripcion: 'Aprobaciones_QA', formatoAnterior: false })
    const vista = (idioma: 'es' | 'en') => renderToStaticMarkup(
      <TranslationScope.Provider value={idioma}>
        <MemoryRouter><DetalleEvento evento={evento} /></MemoryRouter>
      </TranslationScope.Provider>,
    )
    expect(vista('es')).toContain('Fecha local')
    const ingles = vista('en')
    expect(ingles).toContain('Informational')
    expect(ingles).toContain('Successful')
    expect(ingles).toContain('QA_EVENTO_PERSONAL')
    expect(ingles).toContain('Aprobaciones_QA')
    expect(ingles).not.toContain('Fecha local')
  })
})
