import { z } from 'zod'

/*
 * E4-02 · Libros contables (Banking-Platform #627), en camelCase.
 *
 * - CON08Mayor GET /contabilidad/cuentas-contables/{idCuentaContable}/mayor
 *   ?fechaDesde&fechaHasta (obligatorios, hasta 93 días contando los dos)&idAgencia&page&pageSize (≤ 100)
 *
 * - CON09Balance GET /contabilidad/balance-comprobacion
 *   ?fechaDesde&fechaHasta (obligatorios, hasta 366 días)&idAgencia&nivel (1, 2, 4 o 6; por defecto 6)
 *
 * Roles: CONTADOR, AUDITOR, ADMIN y SUPERVISOR, desde la matriz. Función: contabilidad.libros.consultar.
 * Sólo cuentan los asientos CONTABILIZADO y REVERSADO. El mayor de una cuenta de grupo junta
 * todas sus descendientes. `saldoAcumulado` sigue de una página a la otra.
 * En el balance, cada movimiento suma en su cuenta del nivel pedido (el nivel es el largo del código)
 * y `totales.cuadra` dice si débitos = créditos y Activo = Pasivo + Patrimonio + Resultado.
 * Errores: 400 RANGO_REQUERIDO, RANGO_INVALIDO, RANGO_EXCEDIDO, NIVEL_INVALIDO · 404 CUENTA_NO_ENCONTRADA ·
 * 403 SIN_PERMISO, ACCESO_EXCLUSIVO_MATRIZ, AGENCIA_OPERATIVA_REQUERIDA.
 */

const BASE = '/api/v1/contabilidad'

export const LIBROS_ENDPOINTS = {
  mayor: (idCuentaContable: number) => `${BASE}/cuentas-contables/${idCuentaContable}/mayor`,
  balance: `${BASE}/balance-comprobacion`,
  /** #455 · Mismos filtros que CON-04, sin paginación ni orden */
  diarioExport: `${BASE}/asientos/export`,
  mayorExport: (idCuentaContable: number) => `${BASE}/cuentas-contables/${idCuentaContable}/mayor/export`,
} as const

export const FORMATOS_LIBRO = ['csv', 'pdf'] as const
export type FormatoLibro = (typeof FORMATOS_LIBRO)[number]

export const MAYOR_RANGO_MAX_DIAS = 93
export const MAYOR_PAGE_SIZE = 50
export const BALANCE_RANGO_MAX_DIAS = 366
/** Largo del código de cuenta: elemento, grupo, cuenta y subcuenta */
export const NIVELES_BALANCE = [1, 2, 4, 6] as const

export const movimientoMayorSchema = z.object({
  fechaAsiento: z.string(),
  idAsientoContable: z.number(),
  numeroAsiento: z.string(),
  concepto: z.string(),
  codigoCuenta: z.string(),
  /** «DEBITO» o «CREDITO» */
  tipoMovimiento: z.string(),
  monto: z.number(),
  saldoAcumulado: z.number(),
  idAgencia: z.string().nullable(),
})

export const mayorCuentaSchema = z.object({
  idCuentaContable: z.number(),
  codigoCuenta: z.string(),
  nombreCuenta: z.string(),
  naturaleza: z.string(),
  esGrupo: z.boolean(),
  fechaDesde: z.string(),
  fechaHasta: z.string(),
  idAgencia: z.string().nullable(),
  saldoInicial: z.number(),
  totalDebito: z.number(),
  totalCredito: z.number(),
  saldoFinal: z.number(),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
  movimientos: z.array(movimientoMayorSchema),
})

export type MovimientoMayor = z.infer<typeof movimientoMayorSchema>
export type MayorCuenta = z.infer<typeof mayorCuentaSchema>

export const cuentaBalanceSchema = z.object({
  idCuentaContable: z.number(),
  codigoCuenta: z.string(),
  nombreCuenta: z.string(),
  naturaleza: z.string(),
  nivel: z.number(),
  saldoInicial: z.number(),
  debitos: z.number(),
  creditos: z.number(),
  saldoFinal: z.number(),
})

export const totalesBalanceSchema = z.object({
  debitos: z.number(),
  creditos: z.number(),
  activo: z.number(),
  pasivo: z.number(),
  patrimonio: z.number(),
  ingresos: z.number(),
  gastos: z.number(),
  resultado: z.number(),
  cuadra: z.boolean(),
})

export const balanceComprobacionSchema = z.object({
  fechaDesde: z.string(),
  fechaHasta: z.string(),
  idAgencia: z.string().nullable(),
  nivel: z.number(),
  cuentas: z.array(cuentaBalanceSchema),
  totales: totalesBalanceSchema,
})

export type CuentaBalance = z.infer<typeof cuentaBalanceSchema>
export type TotalesBalance = z.infer<typeof totalesBalanceSchema>
export type BalanceComprobacion = z.infer<typeof balanceComprobacionSchema>
