import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'

import type { DetalleSolicitud } from '@/features/aprobaciones/api/aprobaciones.contract'
import { ResumenReglaCalendario } from '@/features/organizacion/components/ResumenReglaCalendario'

const comun = { subproducto: 'Consumo QA', producto: 'Crédito QA', vigenciaDesde: '2027-01-04', baseDias: 360, conteoMeses: 'COMPLETOS' }

it('quien aprueba ve el modelo, la fecha y sólo lo que cambia, con palabras y no con códigos', () => {
  const solicitud = {
    idObjetivo: '41',
    antes: { ...comun, desplazamiento: 'NINGUNO' },
    despues: { ...comun, desplazamiento: 'SIGUIENTE' },
  } as unknown as DetalleSolicitud
  const html = renderToStaticMarkup(<ResumenReglaCalendario solicitud={solicitud} />)
  expect(html).toContain('Consumo QA · Crédito QA')
  expect(html).toContain('4/1/2027')
  expect(html).toContain('No se mueve')
  expect(html).toContain('Pasa al siguiente día hábil')
  expect(html).not.toContain('SIGUIENTE')
  expect(html).not.toContain('Base de cálculo')
})

it('la base se lee con sus días y sin nombre del modelo queda su número', () => {
  const solicitud = { idObjetivo: '41', antes: { baseDias: 360 }, despues: { baseDias: 365 } } as unknown as DetalleSolicitud
  const html = renderToStaticMarkup(<ResumenReglaCalendario solicitud={solicitud} />)
  expect(html).toContain('modelo comercial #41')
  expect(html).toContain('360 días')
  expect(html).toContain('365 días')
})
