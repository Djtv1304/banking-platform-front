import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { TablaEventos } from '@/features/auditoria/components/TablaEventos'
import { eventoItemSchema } from '@/features/auditoria/api/auditoria.contract'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

describe('historial de auditoría en inglés', () => {
  it('traduce encabezados y estados conocidos conservando descripción y código', () => {
    const evento = eventoItemSchema.parse({ id: 42, idEvento: null, codigoEvento: 'QA-CODE', modulo: null, severidad: 'Informativo', fechaHoraUtc: null, fechaHoraLocal: null, usuario: null, nombreUsuario: null, agencia: null, canal: null, origen: null, resultado: 'Exitoso', tipoObjetivo: null, idObjetivo: null, correlacion: null, descripcion: 'Aprobaciones', formatoAnterior: false })
    const html = renderToStaticMarkup(<TranslationScope.Provider value="en"><MemoryRouter><TablaEventos eventos={[evento]} titulo="QA" /></MemoryRouter></TranslationScope.Provider>)
    expect(html).toContain('Informational')
    expect(html).toContain('Successful')
    expect(html).toContain('QA-CODE')
    expect(html).toContain('Aprobaciones')
    expect(html).not.toContain('Approvals')
  })
})
