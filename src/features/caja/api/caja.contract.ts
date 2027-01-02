import { z } from 'zod'

/*
 * Contrato del módulo de caja (`/api/v1/caja`) en camelCase, según `Backend/app/modules/caja` de develop.
 *
 * - CAJ-01 GET  /cajas-fisicas?idAgencia&activa            (CAJERO, SUPERVISOR, ADMIN)
 * - CAJ-03 POST /jornadas { idCajaFisica, dineroInicial, observacion? } → 201 (CAJERO)
 * - CAJ-04 GET  /jornadas/actual                            (CAJERO; 404 SIN_JORNADA_ABIERTA si no tiene)
 * - CAJ-08 GET  /jornadas/{idJornada}/dotaciones             (CAJERO, SUPERVISOR, CONTADOR)
 * - CAJ-12 GET  /jornadas/{idJornada}/movimientos?page&pageSize&sort (ídem; sort `fechaHora,desc`)
 *
 * Dotación en dos pasos (E7-02): el cajero la pide y un supervisor de su agencia la confirma con el
 * efectivo en la mano. `POST /jornadas/{id}/dotaciones` ya responde 410.
 * - GET  /jornadas/{idJornada}/autorizadores-dotacion       (CAJERO) supervisores que pueden confirmar
 * - POST /jornadas/{idJornada}/solicitudes-dotacion → 202    (CAJERO, con cabecera Idempotency-Key)
 * - GET  /jornadas/{idJornada}/solicitudes-dotacion          (CAJERO, SUPERVISOR, ADMIN) las 100 más recientes
 * - GET  /api/v1/boveda/bovedas?idAgencia                    bóvedas de la agencia con sus piezas
 * - CAJ-02 GET /jornadas?estado=ABIERTA&pageSize              (SUPERVISOR, ADMIN) jornadas abiertas de su agencia
 * - POST /solicitudes-dotacion/{idSolicitud}/confirmacion → 201 (200 si ya estaba) (SUPERVISOR o ADMIN asignado)
 * - POST /solicitudes-dotacion/{idSolicitud}/rechazo { motivo }                  (SUPERVISOR o ADMIN asignado)
 *
 * Cuadre y cierre (E7-09). El back solo admite este orden: conteo → autorización si hay diferencia →
 * devolución de todo lo contado → cierre. Un movimiento después del conteo da 409 CUADRE_DESACTUALIZADO al
 * autorizar, devolver o cerrar. La devolución va en dos pasos: el cajero la pide y el supervisor que eligió
 * la confirma desde su sesión (CAJ-15 `POST /devoluciones`, solo SUPERVISOR).
 * - CAJ-14 GET  /jornadas/{idJornada}/cuadre                 (CAJERO, SUPERVISOR, CONTADOR; 404 CUADRE_NO_ENCONTRADO)
 * - CAJ-13 POST /jornadas/{idJornada}/cuadre { observaciones? } → 201 (CAJERO)
 * - CAJ-16 PUT  /jornadas/{idJornada}/cuadre/conteo { saldoFinalFisico, observaciones? } (CAJERO)
 * - CAJ-16 PUT  /jornadas/{idJornada}/cuadre/conteo/borrador { desglose } (CAJERO). Solo se puede editar antes del
 *   primer conteo (409 BORRADOR_CONTEO_NO_EDITABLE). Con el inventario por jornada de E7-08 (rama del back sin mergear),
 *   un conteo distinto de cero sin borrador da 422 DESGLOSE_REQUERIDO.
 * - POST /jornadas/{idJornada}/solicitudes-devolucion { idCuadreCaja, idBovedaDestino, autorizadoPor, desglose, observacion? } → 201
 *   (CAJERO, con cabecera Idempotency-Key, que queda como `clave` de la solicitud)
 * - GET  /jornadas/{idJornada}/solicitudes-devolucion       (CAJERO, SUPERVISOR) solo las pendientes
 * - POST /jornadas/{idJornada}/solicitudes-devolucion/cancelacion → 204 (CAJERO, con la misma Idempotency-Key)
 * - CAJ-18 POST /jornadas/{idJornada}/cierre                 (CAJERO)
 *
 * El body se valida aparte porque el backend rechaza con 400 los campos que no conoce.
 * El dinero llega como number JSON y las fechas en hora de Ecuador (ISO con desfase).
 */

const BASE = '/api/v1/caja'

export const CAJA_ENDPOINTS = {
  cajasFisicas: `${BASE}/cajas-fisicas`,
  limiteEfectivo: (id: number) => `${BASE}/cajas-fisicas/${id}/limite-efectivo`,
  estadoCaja: (id: number) => `${BASE}/cajas-fisicas/${id}/estado`,
  cuentaDestino: `${BASE}/cuentas-destino/consulta`,
  transferencias: (id: number) => `${BASE}/jornadas/${id}/transferencias`,
  jornadas: `${BASE}/jornadas`,
  jornadaActual: `${BASE}/jornadas/actual`,
  dotaciones: (idJornada: number) => `${BASE}/jornadas/${idJornada}/dotaciones`,
  movimientos: (idJornada: number) => `${BASE}/jornadas/${idJornada}/movimientos`,
  prevalidacion: (idJornada: number) => `${BASE}/jornadas/${idJornada}/operaciones/prevalidacion`,
  depositos: (idJornada: number) => `${BASE}/jornadas/${idJornada}/depositos`,
  aportes: (idJornada: number) => `${BASE}/jornadas/${idJornada}/aportes`,
  retiros: (idJornada: number) => `${BASE}/jornadas/${idJornada}/retiros`,
  certificados: (idCuenta: number) => `${BASE}/cuentas/${idCuenta}/certificados`,
  tiposPropios: (idCuenta: number) => `${BASE}/cuentas/${idCuenta}/tipos-propios`,
  seriesDeposito: (idTransaccion: number) => `${BASE}/depositos/${idTransaccion}/series`,
  solicitudMonetaria: (idSolicitud: number) => `${BASE}/solicitudes/${idSolicitud}`,
  autorizadoresDotacion: (idJornada: number) => `${BASE}/jornadas/${idJornada}/autorizadores-dotacion`,
  solicitudesDotacion: (idJornada: number) => `${BASE}/jornadas/${idJornada}/solicitudes-dotacion`,
  bovedas: '/api/v1/boveda/bovedas',
  confirmarDotacion: (idSolicitud: number) => `${BASE}/solicitudes-dotacion/${idSolicitud}/confirmacion`,
  rechazarDotacion: (idSolicitud: number) => `${BASE}/solicitudes-dotacion/${idSolicitud}/rechazo`,
  cuadre: (idJornada: number) => `${BASE}/jornadas/${idJornada}/cuadre`,
  conteo: (idJornada: number) => `${BASE}/jornadas/${idJornada}/cuadre/conteo`,
  borradorConteo: (idJornada: number) => `${BASE}/jornadas/${idJornada}/cuadre/conteo/borrador`,
  solicitudesDevolucion: (idJornada: number) => `${BASE}/jornadas/${idJornada}/solicitudes-devolucion`,
  devoluciones: (idJornada: number) => `${BASE}/jornadas/${idJornada}/devoluciones`,
  autorizarCuadre: (idJornada: number) => `${BASE}/jornadas/${idJornada}/cuadre/autorizacion`,
  cancelarDevolucion: (idJornada: number) => `${BASE}/jornadas/${idJornada}/solicitudes-devolucion/cancelacion`,
  cierre: (idJornada: number) => `${BASE}/jornadas/${idJornada}/cierre`,
  comprobante: (idTransaccion: number) => `/api/v1/transacciones/${idTransaccion}/comprobante`,
  finDeDia: (idAgencia: string) => `${BASE}/agencias/${encodeURIComponent(idAgencia)}/fin-de-dia`,
} as const

/** Ventanilla física de una agencia; `estado` es true cuando está activa */
export const cajaFisicaSchema = z.object({
  idCajaFisica: z.number(),
  idAgencia: z.string().nullable().optional(),
  codigoCaja: z.string().nullable().optional(),
  estado: z.boolean().nullable().optional(),
  descripcionEstado: z.string().nullable().optional(),
  limiteEfectivoCaja: z.number().nullable().optional(),
  montoMinimoApertura: z.number().nullish(),
})

/** PATCH /cajas-fisicas/{id}/estado: el motivo es obligatorio solo al desactivar (mínimo 5, máximo 300 caracteres) */
export const MOTIVO_ESTADO_CAJA = { minimo: 5, maximo: 300 } as const

export const cambioEstadoCajaSchema = z.strictObject({
  activa: z.boolean(),
  motivo: z.string().trim().min(MOTIVO_ESTADO_CAJA.minimo).max(MOTIVO_ESTADO_CAJA.maximo).optional(),
}).refine((v) => v.activa || v.motivo !== undefined, { message: 'Indica el motivo para desactivar la caja.', path: ['motivo'] })
export type CambioEstadoCaja = z.infer<typeof cambioEstadoCajaSchema>

export const resultadoEstadoCajaSchema = z.object({
  idCajaFisica: z.number(),
  idAgencia: z.string(),
  codigoCaja: z.string(),
  activa: z.boolean(),
  activaAnterior: z.boolean(),
})

export const ESTADOS_JORNADA = ['ABIERTA', 'CERRADA', 'CANCELADA'] as const

export const jornadaSchema = z.object({
  idJornadaCaja: z.number(),
  idUsuario: z.number(),
  idCajaFisica: z.number(),
  idAgencia: z.string(),
  fechaHoraApertura: z.string(),
  fechaHoraCierre: z.string().nullable().optional(),
  dineroInicial: z.number(),
  estado: z.enum(ESTADOS_JORNADA),
  observacion: z.string().nullable().optional(),
  /** Solo en CAJ-04 (`/jornadas/actual`): mínimo vigente hoy para la dotación INICIAL; null si no se exige */
  montoMinimoApertura: z.number().nullish(),
})

/** `tipoDotacion` (INICIAL | ADICIONAL) y `estado` se leen como texto: un valor nuevo no tumba la pantalla */
export const dotacionSchema = z.object({
  idDotacionCaja: z.number(),
  idJornadaCaja: z.number().nullable().optional(),
  idBoveda: z.number().nullable().optional(),
  tipoDotacion: z.string().nullable().optional(),
  monto: z.number().nullable().optional(),
  idMovimientoBoveda: z.number().nullable().optional(),
  bovedaBajoMinimo: z.boolean().nullable().optional(),
  estado: z.string().nullable().optional(),
})

export const movimientoCajaSchema = z.object({
  idMovimientoCaja: z.number(),
  idTransaccion: z.number().nullable().optional(),
  idJornadaCaja: z.number().nullable().optional(),
  idTipoMovimiento: z.number().nullable().optional(),
  codigoTipoMovimiento: z.string().nullable().optional(),
  tipoTransaccion: z.string().nullish(),
  tipoOperacion: z.string().nullish(),
  estadoTransaccion: z.string().nullish(),
  idTransaccionRelacionada: z.number().nullish(),
  naturaleza: z.string().nullable().optional(),
  monto: z.number().nullable().optional(),
  fechaHora: z.string().nullable().optional(),
  observacion: z.string().nullable().optional(),
  idAsientoContable: z.number().nullable().optional(),
})

export const paginaMovimientosCajaSchema = z.object({
  items: z.array(movimientoCajaSchema),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
})

/** CAJ-03 · Texto500 del backend; los campos desconocidos dan 400, por eso el objeto es estricto */
export const abrirJornadaSchema = z.strictObject({
  idCajaFisica: z.number().int().positive(),
  dineroInicial: z.number().min(0),
  observacion: z.string().trim().max(500, 'Máximo 500 caracteres.').optional(),
})

/* ── Dotación en dos pasos (E7-02) ───────────────────────────────────── */

export const TIPOS_DOTACION = ['INICIAL', 'ADICIONAL'] as const
export const ESTADOS_SOLICITUD_DOTACION = ['PENDIENTE', 'CADUCADA', 'CONFIRMADA', 'RECHAZADA'] as const
/** Límites del backend: hasta 30 denominaciones, de 1 a 100.000 piezas cada una */
export const DENOMINACIONES_MAXIMAS = 30
export const PIEZAS_MAXIMAS = 100_000

export const autorizadorDotacionSchema = z.object({
  idUsuario: z.number(),
  nombreCompleto: z.string(),
  /** ADMIN o SUPERVISOR: distingue homónimos en el selector (un backend anterior no lo envía) */
  rol: z.string().nullable().optional(),
})

export const piezaDotacionSchema = z.object({
  idDenominacion: z.number().int().positive(),
  cantidad: z.number().int().min(1).max(PIEZAS_MAXIMAS),
})

/** `estado` se lee como texto: un estado nuevo no tumba la lista */
export const solicitudDotacionSchema = z.object({
  idSolicitud: z.number(),
  idJornada: z.number(),
  idBoveda: z.number(),
  autorizadoPor: z.number(),
  fechaSolicitud: z.string(),
  tipoDotacion: z.string(),
  desglose: z.array(z.object({ idDenominacion: z.number(), cantidad: z.number() })),
  monto: z.number(),
  observacion: z.string().nullable().optional(),
  estado: z.string(),
  resueltoPor: z.number().nullable().optional(),
  fechaResolucion: z.string().nullable().optional(),
  motivo: z.string().nullable().optional(),
  idDotacionCaja: z.number().nullable().optional(),
  /**
   * CAJ-07 · El backend indica si la sesión es el supervisor asignado a una solicitud vigente. Sin valor por
   * defecto: ausente significa que el backend desplegado todavía no lo informa, que no es lo mismo que `false`.
   * Orienta la bandeja; no autoriza nada.
   */
  asignadaAMi: z.boolean().optional(),
})

/** Body estricto: el backend rechaza con 400 los campos que no conoce */
export const solicitarDotacionSchema = z.strictObject({
  idBoveda: z.number().int().positive(),
  autorizadoPor: z.number().int().positive(),
  tipoDotacion: z.enum(TIPOS_DOTACION),
  desglose: z.array(piezaDotacionSchema).min(1).max(DENOMINACIONES_MAXIMAS),
  observacion: z.string().trim().min(1).max(500).optional(),
})

export const paginaJornadasSchema = z.object({
  items: z.array(jornadaSchema),
  page: z.number(),
  pageSize: z.number(),
  total: z.number(),
})

export const rechazarDotacionSchema = z.strictObject({
  motivo: z.string().trim().min(1).max(500),
})

/** Lo que caja necesita de una bóveda (BOV-01): de cuál sale el efectivo y cuántas piezas tiene */
export const bovedaDotacionSchema = z.object({
  idBoveda: z.number(),
  codigoBoveda: z.string(),
  tipoBoveda: z.string(),
  idAgencia: z.string().nullable(),
  estado: z.string(),
  denominaciones: z.array(z.object({ idDenominacion: z.number(), cantidadActual: z.number() })),
})

/* ── Cuadre y cierre (E7-09) ─────────────────────────────────────────── */

const montoOpcional = z.number().nullable().optional()

/** `estadoCuadre` (PENDIENTE | CUADRADO | SOBRANTE | FALTANTE) se lee como texto. Los totales son los del último conteo */
export const cuadreSchema = z.object({
  idCuadreCaja: z.number(),
  idJornadaCaja: z.number().nullable().optional(),
  fechaHoraCuadre: z.string().nullable().optional(),
  saldoInicial: montoOpcional,
  totalDotaciones: montoOpcional,
  totalDepositos: montoOpcional,
  totalRetiros: montoOpcional,
  totalPagos: montoOpcional,
  totalDevolucionesBoveda: montoOpcional,
  saldoEsperado: montoOpcional,
  saldoFinalFisico: montoOpcional,
  diferenciaDinero: montoOpcional,
  estadoCuadre: z.string(),
  idAutorizadoPor: z.number().nullable().optional(),
  observaciones: z.string().nullable().optional(),
})

const observacionesCuadre = z.string().trim().min(1).max(500).optional()

export const generarCuadreSchema = z.strictObject({ observaciones: observacionesCuadre })

export const conteoSchema = z.strictObject({
  saldoFinalFisico: z.number().min(0),
  observaciones: observacionesCuadre,
})

export const borradorConteoSchema = z.strictObject({
  desglose: z.array(piezaDotacionSchema).min(1).max(DENOMINACIONES_MAXIMAS),
})

export const solicitarDevolucionSchema = z.strictObject({
  idCuadreCaja: z.number().int().positive(),
  idBovedaDestino: z.number().int().positive(),
  autorizadoPor: z.number().int().positive(),
  desglose: z.array(piezaDotacionSchema).min(1).max(DENOMINACIONES_MAXIMAS),
  observacion: observacionesCuadre,
})

export const solicitudDevolucionSchema = z.object({
  clave: z.string(),
  autorizadoPor: z.number(),
  monto: montoOpcional,
  datos: z.object({
    /** Sin cuadre es una devolución parcial */
    idCuadreCaja: z.number().nullable().optional(),
    idBovedaDestino: z.number(),
    desglose: z.array(z.object({ idDenominacion: z.number(), cantidad: z.number() })),
    observacion: z.string().nullable().optional(),
  }),
})

/** El supervisor repite lo que pidió el cajero: el back lo compara con la solicitud */
export const confirmarDevolucionSchema = solicitarDevolucionSchema.partial({ idCuadreCaja: true })

export const devolucionSchema = z.object({
  idDevolucionCaja: z.number(),
  superaLimiteMaximo: z.boolean().nullable().optional(),
})

/** Sin `autorizadoPor` autoriza el supervisor de la sesión; con sobrante o faltante el back exige la observación */
export const autorizarCuadreSchema = z.strictObject({ observaciones: z.string().trim().min(1).max(500) })

export type CajaFisica = z.infer<typeof cajaFisicaSchema>
export type Jornada = z.infer<typeof jornadaSchema>
export type Dotacion = z.infer<typeof dotacionSchema>
export type MovimientoCaja = z.infer<typeof movimientoCajaSchema>
export type PaginaMovimientosCaja = z.infer<typeof paginaMovimientosCajaSchema>
export type AbrirJornada = z.infer<typeof abrirJornadaSchema>
export type TipoDotacion = (typeof TIPOS_DOTACION)[number]
export type AutorizadorDotacion = z.infer<typeof autorizadorDotacionSchema>
export type SolicitudDotacion = z.infer<typeof solicitudDotacionSchema>
export type SolicitarDotacion = z.infer<typeof solicitarDotacionSchema>
export type PiezaDotacion = z.infer<typeof piezaDotacionSchema>
export type BovedaDotacion = z.infer<typeof bovedaDotacionSchema>
export type PaginaJornadas = z.infer<typeof paginaJornadasSchema>
export type Cuadre = z.infer<typeof cuadreSchema>
export type Conteo = z.infer<typeof conteoSchema>
export type SolicitarDevolucion = z.infer<typeof solicitarDevolucionSchema>
export type SolicitudDevolucion = z.infer<typeof solicitudDevolucionSchema>

/** E7-12 · Lo que falta resolver en un punto del fin de día; `enlace` es la ruta del API, no la del front */
export const pendienteFinDeDiaSchema = z.object({
  tipo: z.string(),
  id: z.number(),
  enlace: z.string().nullable().optional(),
})

export const ESTADOS_PUNTO_FIN_DE_DIA = ['OK', 'FALLIDO', 'NO_DISPONIBLE'] as const

/** Un punto de la lista; `cantidad` es null cuando el punto no se pudo evaluar */
export const puntoFinDeDiaSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
  estado: z.enum(ESTADOS_PUNTO_FIN_DE_DIA),
  cantidad: z.number().nullable().optional(),
  detalle: z.string().nullable().optional(),
  pendientes: z.array(pendienteFinDeDiaSchema).default([]),
})

/** E7-12 · Si la agencia puede cerrar el día; solo consulta, no cierra nada */
export const finDeDiaSchema = z.object({
  idAgencia: z.string(),
  fecha: z.string(),
  idFechaContable: z.number().nullable().optional(),
  diaCerrado: z.boolean(),
  listo: z.boolean(),
  puntos: z.array(puntoFinDeDiaSchema).default([]),
})

export type PendienteFinDeDia = z.infer<typeof pendienteFinDeDiaSchema>
export type PuntoFinDeDia = z.infer<typeof puntoFinDeDiaSchema>
export type FinDeDia = z.infer<typeof finDeDiaSchema>
