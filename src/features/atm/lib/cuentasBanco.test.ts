import { describe, expect, it } from 'vitest'

import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import { ESTADOS_CUADRE, ETIQUETA_ESTADO_CUADRE } from '@/features/atm/api/atm.contract'
import { cuentasBanco, simuladorHabilitado } from '@/features/atm/lib/acceso'
import { nombreOperacion } from '@/features/auditoria/lib/presentacion'

const cuenta = (id: number, codigo: string, nombre: string, extra: Partial<CuentaContable> = {}): CuentaContable => ({
  idCuentaContable: id, codigoCuenta: codigo, nombreCuenta: nombre, naturaleza: 'DEUDORA', tipoCuenta: 'ACTIVO',
  idCuentaSuperior: null, esImputable: true, saldo: 0, estado: 'Activo', ...extra,
})

describe('cuentasBanco', () => {
  const plan = [
    cuenta(3, '11030105', 'Bancos'), cuenta(1, '11010105', 'Caja'),
    cuenta(2, '21010105', 'Depósitos', { naturaleza: 'ACREEDORA', tipoCuenta: 'PASIVO' }),
    cuenta(4, '11', 'Disponible', { esImputable: false }), cuenta(6, '18010105', 'Terrenos'), cuenta(7, '16909005', 'Por cobrar a redes'), cuenta(5, '11030999', 'Vieja', { estado: 'Inactivo' }),
  ]
  it('ofrece solo fondos disponibles y por cobrar a redes (sin activos fijos), activas y de movimiento, por código', () => {
    expect(cuentasBanco(plan, '', '').map((c) => c.codigoCuenta)).toEqual(['11010105', '11030105', '16909005'])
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

describe('simulador ATM', () => {
  it('solo existe en desarrollo, no en el build desplegado', () => {
    expect(simuladorHabilitado(false)).toBe(false)
    expect(simuladorHabilitado(true)).toBe(true)
  })
})
