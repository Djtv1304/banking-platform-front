import { expect, it } from 'vitest'
import { controles } from '@/features/parametros/api/politicas'
import { compararPolitica } from '@/features/aprobaciones/lib/comparacionPolitica'

const anterior = { valor: '5', vigenciaDesde: '2024-02-01', vigenciaHasta: '2024-02-29' }
const datos = {
  tipoObjetivo: 'Parametro',
  antes: { valores: [
    { valor: '3', vigenciaDesde: '2024-03-01', vigenciaHasta: null },
    { valor: '1', vigenciaDesde: '2020-01-01', vigenciaHasta: '2024-01-31' },
    anterior,
  ] },
  despues: { valor: '2', vigenciaDesde: '2024-03-01' },
}

it('usa el intervalo inclusivo de la fecha propuesta y preserva los valores históricos sin aplicar los límites actuales', () => {
  const copia = structuredClone(datos)
  const resultado = compararPolitica(controles[0], datos)
  expect(resultado?.anterior).toEqual(datos.antes.valores[0])
  expect(resultado?.valores).toHaveLength(3)
  expect(datos).toEqual(copia)
})

it('incluye el día final y no anticipa el cierre de una fila', () => {
  const antes = { valores: [anterior] }
  const despues = { valor: '2', vigenciaDesde: '2024-02-29' }
  expect(compararPolitica(controles[0], { ...datos, antes, despues })?.anterior).toEqual(anterior)
  expect(compararPolitica(controles[0], { ...datos, antes })).toMatchObject({ anterior: undefined, incierto: false })
})

it('no elige arbitrariamente una fila solapada o incompleta', () => {
  const abiertas = datos.antes.valores[0]
  for (const valores of [[abiertas, { ...anterior, vigenciaHasta: null }], [abiertas, { valor: '2' }]]) {
    const resultado = compararPolitica(controles[0], { ...datos, antes: { valores } })
    expect(resultado).toMatchObject({ anterior: undefined, incierto: true })
    expect(resultado?.valores).toHaveLength(2)
  }
})

it('limita la presentación especial a las políticas y señala datos ausentes', () => {
  expect(compararPolitica(undefined, datos)).toBeUndefined()
  expect(compararPolitica(controles[0], { ...datos, tipoObjetivo: 'SubProducto' })).toBeUndefined()
  expect(compararPolitica(controles[0], { ...datos, antes: {} })?.incierto).toBe(true)
  expect(compararPolitica(controles[0], { ...datos, despues: {} })?.incierto).toBe(true)
})
