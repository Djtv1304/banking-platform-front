import { describe, expect, it } from 'vitest'

import type { ProductoAdmin } from '@/features/organizacion/api/productos.contract'
import { condicionesDe } from '@/features/organizacion/lib/producto-form'
import { condicionesConsulta } from '@/features/organizacion/lib/productos-consulta'

const base: ProductoAdmin = {
  idProducto: 9,
  codigoProducto: 'AHO-QA',
  nombreProducto: 'Cuenta propia ñ',
  descripcion: 'Descripción propia ñ',
  tipoProducto: 'Cuenta',
  montoAperturaMinimo: 20,
  permiteOperacionesPresenciales: true,
  estado: 'A',
  idGrupoProducto: 1,
  codigoGrupo: 'CTA',
  nombreGrupo: 'Cuentas',
  subproductos: [],
}

describe('Condiciones del listado de Productos', () => {
  it.each([
    ['Ahorro', 'Savings account'],
    ['Corriente', 'Current account'],
    ['CERTIFICADO_APORTACION', 'Contribution certificate'],
    [null, 'Account'],
  ] as const)('muestra el importe y la clase de cuenta %s', (tipoCuenta, label) => {
    const producto = { ...base, tipoCuenta }
    expect(condicionesConsulta(producto, 'es')).toBe(condicionesDe(producto))
    expect(condicionesConsulta(producto, 'en')).toBe(`${label} · minimum opening amount $20.00`)
  })

  it('mantiene el código y el nombre personalizado del segmento', () => {
    const producto: ProductoAdmin = { ...base, tipoProducto: 'Credito', segmentoCredito: 'CR-01', nombreSegmento: 'Ahorro propio ñ' }
    expect(condicionesConsulta(producto, 'es')).toBe(condicionesDe(producto))
    expect(condicionesConsulta(producto, 'en')).toBe('Loan · CR-01 – Ahorro propio ñ')
  })

  it.each([['Debito', 'Debit card'], ['Credito', 'Credit card']] as const)('conserva la red de la tarjeta %s', (tipoTarjeta, label) => {
    const producto: ProductoAdmin = { ...base, tipoProducto: 'Tarjeta', tipoTarjeta, nombreRed: 'Red propia ñ' }
    expect(condicionesConsulta(producto, 'es')).toBe(condicionesDe(producto))
    expect(condicionesConsulta(producto, 'en')).toBe(`${label} Red propia ñ`)
  })

  it('localiza la inversión', () => {
    const producto: ProductoAdmin = { ...base, tipoProducto: 'Inversion' }
    expect(condicionesConsulta(producto, 'es')).toBe(condicionesDe(producto))
    expect(condicionesConsulta(producto, 'en')).toBe('Term deposit')
  })
})
