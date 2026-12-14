import { describe, expect, it } from 'vitest'

import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { borradorAsientosInicial, leerFiltrosAsientos } from '@/features/contabilidad/lib/filtros-asientos'
import { indiceDeCuentas } from '@/features/contabilidad/lib/grilla-asiento'

const CAJA = { idCuentaContable: 42, codigoCuenta: '110105', nombreCuenta: 'Efectivo', esImputable: true } as CuentaContable
const INDICE = indiceDeCuentas([CAJA])
const INICIAL = borradorAsientosInicial(new Date(2026, 11, 14))
const leer = (cambios: Partial<typeof INICIAL>) => leerFiltrosAsientos({ ...INICIAL, ...cambios }, INDICE)

describe('leerFiltrosAsientos', () => {
  it('lo vacío no filtra: solo queda el rango del mes', () => {
    expect(leer({})).toEqual({
      filtros: { fechaDesde: '2026-12-01', fechaHasta: '2026-12-14', origen: '', idAgencia: '', estado: '' },
      errores: {},
      cuenta: undefined,
    })
  })

  it('convierte la cuenta en su id y los montos en dólares, y recorta el número', () => {
    const { filtros, errores, cuenta } = leer({ cuenta: '110105 · Efectivo', numeroAsiento: ' 20261214-001-000003 ', montoMin: '0', montoMax: '1.234,50' })
    expect(errores).toEqual({})
    expect(cuenta).toBe(CAJA)
    expect(filtros).toMatchObject({ idCuentaContable: 42, numeroAsiento: '20261214-001-000003', montoMin: 0, montoMax: 1234.5 })
  })

  it('una cuenta que no está en el plan se avisa y no filtra', () => {
    const { filtros, errores } = leer({ cuenta: '999999' })
    expect(errores.cuenta).toMatch(/no está en el plan/)
    expect(filtros).not.toHaveProperty('idCuentaContable')
  })

  it('avisa de los montos que no se entienden y del rango al revés', () => {
    expect(leer({ montoMin: '1,2,3' }).errores.montoMin).toMatch(/monto válido/)
    expect(leer({ montoMax: '1,234' }).errores.montoMax).toMatch(/monto válido/)
    expect(leer({ montoMin: '100', montoMax: '99,99' }).errores.montoMax).toMatch(/menor que el mínimo/)
    expect(leer({ montoMin: '100', montoMax: '100' }).errores).toEqual({})
  })

  it('mantiene el límite del rango de fechas', () => {
    expect(leer({ fechaDesde: '2026-08-01' }).errores.fechaHasta).toMatch(/93 días/)
  })
})
