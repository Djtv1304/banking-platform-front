import type { SeguroDepositos } from '@/features/contabilidad/api/seguro-depositos.contract'

/** Datos de prueba: un mes con un cliente sobre la cobertura y los asientos ya registrados */
export const seguroDePrueba = (cambios: Partial<SeguroDepositos> = {}): SeguroDepositos => ({
  anio: 2026,
  mes: 11,
  fechaCorte: '2026-11-30',
  tasaPrimaFija: 0.6,
  tasaPrimaVariable: 0.05,
  cobertura: 32000,
  base: 120000,
  clientes: 40,
  cuentas: 52,
  primaFija: 60,
  primaVariable: 5,
  primaTotal: 65,
  clientesNoCubiertos: 1,
  totalNoCubierto: 8000,
  saldoNoCubiertoAnterior: 10000,
  ajusteNoCubierto: -2000,
  noCubiertosPorCuenta: [
    {
      idCuentaNoCubierto: 11,
      idCuentaContra: 12,
      total: 8000,
      saldoAnterior: 10000,
      ajuste: -2000,
      asiento: { idAsiento: 92, numeroAsiento: '2026-000092', estado: 'CONTABILIZADO' },
    },
  ],
  asientoPrima: { idAsiento: 91, numeroAsiento: '2026-000091', estado: 'CONTABILIZADO' },
  ...cambios,
})
