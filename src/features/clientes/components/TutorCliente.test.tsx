import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import { ResumenCambioTutor } from '@/features/clientes/components/TutorCliente'
import { TranslationScope } from '@/shared/i18n/translation-scope'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', () => ({ usePuedeFuncion: () => false, usePermisos: () => [] }))
vi.mock('@/features/clientes/components/FirmantesCliente', () => ({ SelectorPersona: () => null }))

it('la confirmación del cambio de tutor muestra el documento enmascarado de cada persona', () => {
  const html = renderToStaticMarkup(
    <TranslationScope.Provider value="es">
      <ResumenCambioTutor titular="Menor QA" documento="******1111" sinCorreoPropio={false}
        anterior={{
          idRelacion: 1, nombre: 'Tutor Anterior', identificacion: '******2222', fechaInicio: '2026-01-05', fechaFin: null,
          tipoRespaldoAlta: null, respaldoAlta: null, tipoRespaldoFin: null, respaldoFin: null,
          creadoPor: null, fechaCreacion: '2026-01-05T10:00:00', finalizadoPor: null, finalizadoEn: null,
        }}
        nuevo={{ id: 3, nombre: 'Tutor Nuevo', identificacion: '******3333' }}
        datos={{ idClienteRelacionado: 3, fechaEfectiva: '2026-12-01', tipoRespaldo: 'Sentencia', referenciaRespaldo: 'QA-1' }} />
    </TranslationScope.Provider>,
  )
  expect(html).toContain('Menor QA · ******1111')
  expect(html).toContain('Tutor Anterior · ******2222')
  expect(html).toContain('Tutor Nuevo · ******3333')
})
