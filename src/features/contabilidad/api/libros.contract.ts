import { z } from 'zod'

/*
 * E4-02 · Libros contables (Banking-Platform #627), en camelCase.
 *
 * - CON08Mayor GET /contabilidad/cuentas-contables/{idCuentaContable}/mayor
 *   ?fechaDesde&fechaHasta (obligatorios, hasta 93 días contando los dos)&idAgencia&page&pageSize (≤ 100)
 *
 * Roles: CONTADOR, AUDITOR, ADMIN y SUPERVISOR, desde la matriz. Función: contabilidad.libros.consultar.
 * Sólo cuentan los asientos CONTABILIZADO y REVERSADO. El mayor de una cuenta de grupo junta
 * todas sus descendientes. `saldoAcumulado` sigue de una página a la otra.
 * Errores: 400 RANGO_REQUERIDO, RANGO_INVALIDO, RANGO_EXCEDIDO · 404 CUENTA_NO_ENCONTRADA ·
 * 403 SIN_PERMISO, ACCESO_EXCLUSIVO_MATRIZ, AGENCIA_OPERATIVA_REQUERIDA.
 */

const BASE = '/api/v1/contabilidad'

export const LIBROS_ENDPOINTS = {
  mayor: (idCuentaContable: number) => `${BASE}/cuentas-contables/${idCuentaContable}/mayor`,
} as const

export const MAYOR_RANGO_MAX_DIAS = 93
export const MAYOR_PAGE_SIZE = 50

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
