import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'

import { ResumenAutorizacion } from '@/features/organizacion/components/ResumenAutorizacion'

const despues = { segmento: 4, codigoTransaccion: 'Deposito', permitida: false, vigenteDesde: '2026-12-30', motivo: 'Resolución SEPS', actor: 99 }

it('quien aprueba ve segmento, operación y lo que rige, sin el id de quien pide', () => {
  const html = renderToStaticMarkup(<ResumenAutorizacion solicitud={{ antes: {}, despues }} />)
  for (const texto of ['Segmento 4 · Depósito', 'Sin registro', 'Suspendida', '30/12/2026', 'Resolución SEPS']) expect(html).toContain(texto)
  expect(html).not.toContain('99')
  expect(html).not.toContain('actor')
})
