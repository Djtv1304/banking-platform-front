import { describe, expect, it } from 'vitest'

import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { ESTADOS_CUADRE, ETIQUETA_ESTADO_CUADRE } from '@/features/atm/api/atm.contract'
import { cuentasBanco } from '@/features/atm/lib/acceso'
import { nombreOperacion } from '@/features/auditoria/lib/presentacion'

const cuenta = (id: number, codigo: string, nombre: string, extra: Partial<CuentaContable> = {}): CuentaContable => ({
  idCuentaContable: id, codigoCuenta: codigo, nombreCuenta: nombre, naturaleza: 'DEUDORA', tipoCuenta: 'ACTIVO',
  idCuentaSuperior: null, esImputable: true, saldo: 0, estado: 'Activo', ...extra,
})

describe('cuentasBanco', () => {
  const plan = [
    cuenta(3, '1.1.02', 'Bancos'), cuenta(1, '1.1.01', 'Caja'),
    cuenta(2, '2.1.01', 'Depósitos', { naturaleza: 'ACREEDORA', tipoCuenta: 'PASIVO' }),
    cuenta(4, '1.1', 'Disponible', { esImputable: false }), cuenta(5, '1.1.09', 'Vieja', { estado: 'Inactivo' }),
  ]
  it('ofrece solo cuentas de movimiento deudoras activas, ordenadas por código', () => {
    expect(cuentasBanco(plan, '', '').map((c) => c.codigoCuenta)).toEqual(['1.1.01', '1.1.02'])
  })
  it('filtra por texto y conserva la cuenta elegida', () => {
    expect(cuentasBanco(plan, 'banc', '').map((c) => c.idCuentaContable)).toEqual([3])
    expect(cuentasBanco(plan, 'banc', '1').map((c) => c.idCuentaContable)).toEqual([1, 3])
  })
})

describe('etiquetas en español', () => {
  it('todo estado de cuadre tiene etiqueta sin guion bajo', () => {
    for (const e of ESTADOS_CUADRE) expect(ETIQUETA_ESTADO_CUADRE[e]).not.toMatch(/_|[A-Z]{3}/)
    expect(ETIQUETA_ESTADO_CUADRE.EN_REVISION).toBe('En revisión')
  })
  it('traduce la operación de aprobación', () => {
    expect(nombreOperacion('Insert')).toBe('Alta')
    expect(nombreOperacion(null)).toBeNull()
  })
})
