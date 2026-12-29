import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

import { ResumenOficina } from '@/features/organizacion/components/ResumenOficina'

vi.mock('@/features/organizacion/hooks/useProductosAdmin', () => ({ useProductosAdmin: () => ({ data: [] }) }))
vi.mock('@/shared/ui', async () => ({ ComparadorCambios: (await import('@/shared/ui/comparador-cambios')).ComparadorCambios }))

const solicitud = (estado: string, constancia: Record<string, unknown>) => ({
  tipoObjetivo: 'Agencia', idObjetivo: '002', antes: { idAgencia: '002', estado: 'A' }, despues: { idAgencia: '002', estado, ...constancia },
})

it('quien aprueba un cierre ve la constancia que lo respalda', () => {
  const html = renderToStaticMarkup(<ResumenOficina solicitud={solicitud('C', { fechaCierre: '2026-12-29', resolucionCierre: 'RES-7', fechaAvisoCierre: '2026-12-20', cierreDispuestoPorControl: false })} />)
  for (const texto of ['Fecha de cierre', 'Resolución del Consejo (cierre)', 'RES-7', 'Fecha del aviso a la Superintendencia y al público', 'Cierre o suspensión dispuesto por el organismo de control', '29/12/2026', '20/12/2026']) expect(html).toContain(texto)
  expect(html).not.toContain('fecha Cierre')
})

it('una suspensión dispuesta por el control no muestra claves sin nombre', () => {
  const html = renderToStaticMarkup(<ResumenOficina solicitud={solicitud('I', { cierreDispuestoPorControl: true })} />)
  expect(html).toContain('Cierre o suspensión dispuesto por el organismo de control')
  expect(html).not.toContain('cierreDispuestoPorControl')
})
