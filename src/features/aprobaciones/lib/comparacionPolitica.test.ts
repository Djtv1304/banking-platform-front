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

it('usa el intervalo inclusivo de la víspera y preserva los valores históricos sin aplicar los límites actuales', () => {
  const copia = structuredClone(datos)
  const resultado = compararPolitica(controles[0], datos)
  expect(resultado?.anterior).toEqual(anterior)
  expect(resultado?.valores).toHaveLength(3)
  expect(datos).toEqual(copia)
})

it('elige el último inicio aplicable aunque el historial esté desordenado y la propuesta sea futura', () => {
  const antes = { valores: [{ ...anterior, vigenciaHasta: null }, { valor: 2, vigenciaDesde: '2098-12-31' }] }
  const despues = { valor: '3', vigenciaDesde: '2099-01-01' }
  expect(compararPolitica(controles[0], { ...datos, antes, despues })?.anterior?.valor).toBe(2)
})

it('no inventa un valor si la vigencia terminó antes de la víspera', () => {
  const antes = { valores: [{ ...anterior, vigenciaHasta: '2024-02-28' }] }
  expect(compararPolitica(controles[0], { ...datos, antes })?.anterior).toBeUndefined()
})

it('delega al comparador general las demás operaciones y los formatos no reconocidos', () => {
  expect(compararPolitica(undefined, datos)).toBeUndefined()
  expect(compararPolitica(controles[0], { ...datos, tipoObjetivo: 'SubProducto' })).toBeUndefined()
  expect(compararPolitica(controles[0], { ...datos, antes: { valor: '5' } })).toBeUndefined()
  expect(compararPolitica(controles[0], { ...datos, despues: { valor: '3' } })).toBeUndefined()
})
