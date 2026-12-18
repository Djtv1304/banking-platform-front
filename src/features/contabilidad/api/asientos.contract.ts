import { z } from 'zod'

/*
 * Contrato de los asientos contables (E4-02) en camelCase.
 *
 * - CON-04 GET /contabilidad/asientos?fechaDesde&fechaHasta&origen&idAgencia&estado&idCuentaContable&numeroAsiento&montoMin&montoMax&page&pageSize&sort
 *   Las dos fechas son obligatorias (400 RANGO_REQUERIDO): hasta 93 días, contando ambos.
 *   La cuenta y el número son exactos (una cuenta de grupo no trae sus subcuentas); el monto es `totalDebito`
 * - CON-05 GET /contabilidad/asientos/{idAsiento}
 *
 * Roles: CONTADOR, AUDITOR y ADMIN. Están en develop del backend; si un entorno aún no los tiene,
 * el servidor responde 404/405/501 y la SPA lo muestra como «todavía no disponible».
 * El dinero es `Money`: llega como número JSON. En CON-04 `detalle` va vacío; las líneas salen de
 * CON-05. `origen` y `estado` son texto libre en el backend (pueden aparecer valores nuevos), por
 * eso el esquema acepta cualquier texto y las listas de abajo solo alimentan los filtros.
 */

const BASE = '/api/v1/contabilidad/asientos'

export const ASIENTOS_ENDPOINTS = {
  asientos: BASE,
  asiento: (idAsiento: number) => `${BASE}/${idAsiento}`,
  /** E4-04 (propuesto) · 202 = enviado a aprobación */
  envio: (idAsiento: number) => `${BASE}/${idAsiento}/envio`,
  /** E4-04 (propuesto) · sólo borradores */
  anulacion: (idAsiento: number) => `${BASE}/${idAsiento}/anulacion`,
  /** E4-04 (propuesto) · 202 = el reverso queda pendiente de aprobación */
  reverso: (idAsiento: number) => `${BASE}/${idAsiento}/reverso`,
} as const

/*
 * E4-04 · Asientos manuales: contrato del PR #554 de Banking-Platform (rutas sin lógica todavía; responden 501).
 *
 * - POST /contabilidad/asientos                 AsientoManual → 201 { idAsientoContable } en BORRADOR
 * - PUT  /contabilidad/asientos/{id}            AsientoManual → 200 (sólo BORRADOR; si no, 409 ASIENTO_NO_EDITABLE)
 * - POST /contabilidad/asientos/{id}/envio      → 202: queda PENDIENTE_APROBACION en /aprobaciones
 * - POST /contabilidad/asientos/{id}/anulacion  { motivo } → 200 ANULADO (sólo BORRADOR)
 * - POST /contabilidad/asientos/{id}/reverso    { motivo } → 202 (sólo CONTABILIZADO y manual; si no, 409 ASIENTO_DE_OPERACION)
 *
 * La fecha la pone el servidor (fecha contable vigente). E4-08: `tipo` MANUAL o APERTURA; el PUT reemplaza todo y, si no
 * lo trae, el borrador vuelve a MANUAL: se envía siempre.
 * Funciones: contabilidad.asientos.registrar (crear, editar, enviar y anular) y contabilidad.asientos.reversar; CONTADOR, ADMIN y SUPERVISOR.
 */

/** Largo máximo del concepto (propuesto; el backend tiene la última palabra con 422) */
export const CONCEPTO_ASIENTO_MAXIMO = 200
export const CONCEPTO_ASIENTO_MINIMO = 5

/** #456 · Topes del backend (`GlosaLinea` y `DocumentoSoporte` en schemas.py) */
export const GLOSA_LINEA_MAXIMO = 200
export const DOCUMENTO_TIPO_MAXIMO = 40
export const DOCUMENTO_NUMERO_MAXIMO = 60

/** #456 · Documento que respalda el asiento manual, p. ej. Factura 001-001-000012345 (tipo libre, sin catálogo) */
export interface DocumentoSoporte {
  tipo: string
  numero: string
}

/** PUT reemplaza todo: si no trae `documentoSoporte` o la `glosa` de una línea, el backend los quita */
export interface AsientoManual {
  concepto: string
  idAgencia: string
  tipo: 'MANUAL' | 'APERTURA'
  documentoSoporte?: DocumentoSoporte | null
  lineas: { idCuentaContable: number; tipoMovimiento: 'DEBITO' | 'CREDITO'; monto: number; glosa?: string }[]
}

export const asientoCreadoSchema = z.object({ idAsientoContable: z.number() })

/** Máximo de filas por página que acepta el backend */
export const ASIENTOS_PAGE_SIZE = 20

/** Largo máximo de `numeroAsiento` en CON-04 */
export const NUMERO_ASIENTO_MAXIMO = 30

/** Días que admite el rango de CON-04, contando los dos extremos */
export const ASIENTOS_RANGO_MAX_DIAS = 93

/** Valores que hoy admite la base de datos (CK_AsientoContable_Origen / _Estado) */
export const ORIGENES_ASIENTO = [
  'AJUSTE',
  'ATM',
  'BOVEDA',
  'CAJA',
  'CIERRE',
  'CREDITO',
  'CUENTAS',
  'MANUAL',
  'NOMINA',
  'TARJETA',
  'TRANSACCIONES',
] as const

export const ESTADOS_ASIENTO = ['BORRADOR', 'PENDIENTE_APROBACION', 'CONTABILIZADO', 'REVERSADO', 'ANULADO'] as const

/** Campos por los que CON-04 acepta `sort` (`repository.ORDEN_ASIENTOS`) */
export type CampoOrdenAsiento = 'fechaAsiento' | 'numeroAsiento' | 'idAsientoContable' | 'totalDebito' | 'estado' | 'origen'

export const movimientoAsientoSchema = z.object({
  idMovimientoContable: z.number(),
  idCuentaContable: z.number(),
  codigoCuenta: z.string(),
  /** «DEBITO» o «CREDITO» */
  tipoMovimiento: z.string(),
  monto: z.number(),
  idTransaccion: z.number().nullable(),
  idAgencia: z.string().nullable(),
  /** #456 · Sólo en los asientos manuales; null si no se escribió */
  glosa: z.string().nullish(),
})

export const asientoSchema = z.object({
  idAsientoContable: z.number(),
  numeroAsiento: z.string(),
  /** Día contable `YYYY-MM-DD`, sin hora */
  fechaAsiento: z.string(),
  idTipoAsiento: z.number(),
  origen: z.string(),
  concepto: z.string(),
  totalDebito: z.number(),
  totalCredito: z.number(),
  estado: z.string(),
  /**
   * Solo el asiento de REVERSO lo trae: es el id del asiento original que reversa. El original
   * (estado REVERSADO) y el resto lo traen en null.
   */
  idAsientoReversion: z.number().nullable(),
  idAgencia: z.string(),
  detalle: z.array(movimientoAsientoSchema),
})

const documentoSoporteSchema = z.object({ tipo: z.string(), numero: z.string() })

/**
 * CON-05 · El asiento con su trazabilidad (#456). Las fechas llegan en hora de Ecuador, sin zona.
 * La aprobación va en null en los automáticos y en los manuales sin contabilizar.
 */
export const asientoDetalleSchema = asientoSchema.extend({
  idUsuarioRegistro: z.number().nullish(),
  nombreUsuarioRegistro: z.string().nullish(),
  fechaHoraRegistro: z.string().nullish(),
  idUsuarioAprobacion: z.number().nullish(),
  nombreUsuarioAprobacion: z.string().nullish(),
  fechaHoraAprobacion: z.string().nullish(),
  documentoSoporte: documentoSoporteSchema.nullish(),
})

export const paginaAsientosSchema = z.object({
  items: z.array(asientoSchema),
  page: z.number(),
  pageSize: z.number(),
  /** Todos los que cumplen los filtros, para paginar */
  total: z.number(),
  /** Sumas de todas las páginas, sin los ANULADO (sí cuentan borradores y pendientes) */
  totalDebitoPeriodo: z.number(),
  totalCreditoPeriodo: z.number(),
})

export type MovimientoAsiento = z.infer<typeof movimientoAsientoSchema>
export type Asiento = z.infer<typeof asientoSchema>
export type AsientoDetalle = z.infer<typeof asientoDetalleSchema>
export type PaginaAsientos = z.infer<typeof paginaAsientosSchema>
