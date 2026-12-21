import { z } from 'zod'

/*
 * Contrato del canal ATM de administración (`/api/v1/atm`), en camelCase.
 *
 * - ATM10 GET   /terminales?idAgencia&estado&page&pageSize&sort
 * - ATM12 PATCH /terminales/{idATM}/estado        { estado, motivo? }
 * - ATM13 GET   /terminales/{idATM}/gavetas
 * - ATM14 GET   /solicitudes-efectivo?idATM&estado
 *         POST  /solicitudes-efectivo/{idSolicitud}/confirmacion   (otra persona: doble custodia)
 *         POST  /solicitudes-efectivo/{idSolicitud}/rechazo        { motivo }
 * - ATM12 GET   /terminales/{idATM}/historial-estados
 * - ATM07 GET   /terminales/{idATM}/transacciones?desde&hasta&tipo&estado&page&pageSize  (solo lectura, tarjeta enmascarada)
 * - ATM15 POST  /terminales/{idATM}/cuadres       { fechaContable, saldoInicial }
 * - ATM16 PATCH /cuadres/{idCuadreATM}/arqueo     { saldoFinalFisico, conteoMaquina?, observaciones? }
 * - ATM18 PATCH /cuadres/{idCuadreATM}/revision   (CON_DIFERENCIA a EN_REVISION, sin cuerpo)
 * - ATM19 PATCH /cuadres/{idCuadreATM}/cierre     { resolucion } (EN_REVISION a CERRADO; otra persona que el arqueo)
 * - ATM20 GET   /cuadres/{idCuadreATM}/alerta-integridad (ADMIN/SUPERVISOR)
 * - ATM21 POST  /cuadres/{idCuadreATM}/reingreso    { motivo? } → 202 solicitud de aprobación (doble control)
 * - ATM17 GET   /cuadres?idATM&desde&hasta&estado&page&pageSize&sort
 *
 * El dinero llega como number JSON. Las respuestas se validan en ejecución.
 */

const BASE = '/api/v1/atm'

export const ATM_ENDPOINTS = {
  terminales: `${BASE}/terminales`,
  estado: (id: number) => `${BASE}/terminales/${id}/estado`,
  gavetas: (id: number) => `${BASE}/terminales/${id}/gavetas`,
  historialEstados: (id: number) => `${BASE}/terminales/${id}/historial-estados`,
  transacciones: (id: number) => `${BASE}/terminales/${id}/transacciones`,
  solicitudes: `${BASE}/solicitudes-efectivo`,
  confirmar: (id: number) => `${BASE}/solicitudes-efectivo/${id}/confirmacion`,
  rechazar: (id: number) => `${BASE}/solicitudes-efectivo/${id}/rechazo`,
  abrirCuadre: (id: number) => `${BASE}/terminales/${id}/cuadres`,
  arqueo: (id: number) => `${BASE}/cuadres/${id}/arqueo`,
  revision: (id: number) => `${BASE}/cuadres/${id}/revision`,
  cierre: (id: number) => `${BASE}/cuadres/${id}/cierre`,
  alertaIntegridad: (id: number) => `${BASE}/cuadres/${id}/alerta-integridad`,
  reingreso: (id: number) => `${BASE}/cuadres/${id}/reingreso`,
  cuadres: `${BASE}/cuadres`,
  terminal: (id: number) => `${BASE}/terminales/${id}`,
  gaveta: (id: number, numero: number) => `${BASE}/terminales/${id}/gavetas/${numero}`,
  abastecimientos: (id: number) => `${BASE}/terminales/${id}/abastecimientos`,
  descargas: (id: number) => `${BASE}/terminales/${id}/descargas`,
  redesLiquidaciones: (idRed: number) => `${BASE}/redes/${idRed}/liquidaciones`,
  redesLiquidacion: (idRed: number, id: number) => `${BASE}/redes/${idRed}/liquidaciones/${id}`,
  redesAplicar: (idRed: number, id: number) => `${BASE}/redes/${idRed}/liquidaciones/${id}/aplicar`,
  redesPartidas: `${BASE}/redes/partidas`,
} as const

export const TIPOS_TERMINAL = ['ATM', 'Kiosco', 'POS'] as const
export const MAX_GAVETAS = 16
export const OBSERVACIONES_SOLICITUD_MAX = 300

export const ESTADOS_TERMINAL = ['A', 'I', 'M', 'R'] as const
export const ETIQUETA_ESTADO_TERMINAL: Record<(typeof ESTADOS_TERMINAL)[number], string> = {
  A: 'Activo',
  I: 'Inactivo (fuera de servicio)',
  M: 'En mantenimiento',
  R: 'Retirado',
}

export const terminalSchema = z.object({
  idATM: z.number().int(),
  codigoATM: z.string(),
  tipoTerminal: z.string(),
  idCanal: z.number().int(),
  idAgencia: z.string().nullable().optional(),
  ubicacion: z.string().nullable().optional(),
  codigoAdquirente: z.string().nullable().optional(),
  numeroSerieATM: z.string().nullable().optional(),
  estado: z.enum(ESTADOS_TERMINAL),
  fechaInstalacion: z.string().nullable().optional(),
})
export type Terminal = z.infer<typeof terminalSchema>

export const paginaTerminalesSchema = z.object({
  items: z.array(terminalSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})

export const gavetaSchema = z.object({
  idGaveta: z.number().int(),
  numeroGaveta: z.number().int(),
  idDenominacion: z.number().int().optional(),
  valor: z.number().nullable().optional(),
  capacidad: z.number().int(),
  cantidadActual: z.number().int(),
  monto: z.number().nullable().optional(),
  estado: z.enum(['A', 'I']),
  minimoPiezas: z.number().int().nullable().optional(),
  efectivoBajo: z.boolean().optional(),
})
export type Gaveta = z.infer<typeof gavetaSchema>

export const ESTADOS_SOLICITUD = ['Pendiente', 'Confirmada', 'Rechazada'] as const
export const solicitudEfectivoSchema = z.object({
  idSolicitud: z.number().int(),
  idATM: z.number().int(),
  idBoveda: z.number().int(),
  tipo: z.enum(['Abastecimiento', 'Descarga']),
  estado: z.enum(ESTADOS_SOLICITUD),
  monto: z.number(),
  gavetas: z.array(z.object({ numeroGaveta: z.number().int(), cantidad: z.number().int() })),
  observaciones: z.string().nullable().optional(),
  solicitadoPor: z.number().int(),
  solicitadoPorNombre: z.string().nullable().optional(),
  fechaSolicitud: z.string(),
  resueltoPor: z.number().int().nullable().optional(),
  resueltoPorNombre: z.string().nullable().optional(),
  fechaResolucion: z.string().nullable().optional(),
  motivoRechazo: z.string().nullable().optional(),
})
export type SolicitudEfectivo = z.infer<typeof solicitudEfectivoSchema>

export const ESTADOS_CUADRE = ['PENDIENTE_ARQUEO', 'CUADRADO', 'CON_DIFERENCIA', 'EN_REVISION', 'ALERTA_INTEGRIDAD', 'CERRADO', 'ANULADO'] as const
export const ETIQUETA_ESTADO_CUADRE: Record<(typeof ESTADOS_CUADRE)[number], string> = {
  PENDIENTE_ARQUEO: 'Pendiente de arqueo',
  CUADRADO: 'Cuadrado',
  CON_DIFERENCIA: 'Con diferencia',
  EN_REVISION: 'En revisión',
  ALERTA_INTEGRIDAD: 'Alerta de integridad',
  CERRADO: 'Cerrado',
  ANULADO: 'Anulado',
}
export const cuadreSchema = z.object({
  idCuadreATM: z.number().int(),
  idATM: z.number().int(),
  fechaContable: z.string().nullable().optional(),
  saldoInicial: z.number(),
  totalDepositos: z.number(),
  totalRetiros: z.number(),
  saldoFinalTeorico: z.number(),
  saldoFinalFisico: z.number().nullable().optional(),
  diferencia: z.number().nullable().optional(),
  estadoCuadre: z.enum(ESTADOS_CUADRE),
  observaciones: z.string().nullable().optional(),
  idUsuarioResponsable: z.number().int(),
  resolucionCierre: z.string().nullable().optional(),
  idCerradoPor: z.number().int().nullable().optional(),
  fechaHoraCierre: z.string().nullable().optional(),
})
export type Cuadre = z.infer<typeof cuadreSchema>

export const paginaCuadresSchema = z.object({
  items: z.array(cuadreSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})

const money = z.union([z.number(), z.string().trim().min(1)]).transform(Number).pipe(z.number().finite())

export const alertaIntegridadCuadreSchema = z.object({
  idCuadreATM: z.number().int(),
  idATM: z.number().int(),
  estadoCuadre: z.enum(ESTADOS_CUADRE),
  alarmaIntegridad: z.boolean(),
  saldoGavetasArqueo: money,
  saldoFisicoDeclarado: money,
  diferenciaIntegridad: money,
  saldoFinalTeorico: money,
})
export type AlertaIntegridadCuadre = z.infer<typeof alertaIntegridadCuadreSchema>

export const OBSERVACIONES_MAX = 500
export const RESOLUCION_MIN = 10
export const RESOLUCION_MAX = 500
export const MOTIVO_MAX = 200
export const MOTIVO_REINGRESO_MAX = 300

export interface AbrirCuadre {
  fechaContable: string
  saldoInicial: number
}
export interface Arqueo {
  saldoFinalFisico: number
  observaciones?: string
}

/** Cuerpos de alta y edición: el backend rechaza claves que no conoce y campos vacíos */
export interface TerminalAlta {
  codigoATM: string
  codigoAdquirente: string
  tipoTerminal: (typeof TIPOS_TERMINAL)[number]
  idCanal: number
  fechaInstalacion: string
  idAgencia?: string
  ubicacion?: string
  numeroSerieATM?: string
}
export interface TerminalEdicion {
  ubicacion?: string
  numeroSerieATM?: string
  codigoAdquirente?: string
}
export interface GavetaConfig {
  idDenominacion: number
  capacidad: number
  estado: 'A' | 'I'
}
export interface NuevaSolicitudEfectivo {
  idBoveda: number
  gavetas: { numeroGaveta: number; cantidad: number }[]
  observaciones?: string
}

export const MOTIVO_ESTADO_MAX = 200

/*
 * Redes de pago (`/api/v1/atm/redes`). Importar y aplicar: CONTADOR, ADMIN y SUPERVISOR; consultar: además AUDITOR.
 * Los montos llegan como texto con dos decimales. Aplicar queda siempre Pendiente de aprobación (202).
 */
export const MAX_BYTES_LIQUIDACION = 1024 * 1024
export const ETIQUETA_RESULTADO_LINEA = {
  Emparejada: 'Emparejada',
  MontoDistinto: 'Monto distinto',
  YaLiquidada: 'Ya liquidada',
  SinPartida: 'Sin partida',
} as const

const montoTexto = z.string().regex(/^-?\d{1,15}\.\d{2}$/)

export const lineaLiquidacionSchema = z.object({
  numeroFila: z.number().int(),
  sentido: z.enum(['C', 'P']),
  referencia: z.string(),
  monto: montoTexto,
  fecha: z.string(),
  resultado: z.enum(['Emparejada', 'MontoDistinto', 'YaLiquidada', 'SinPartida']),
})

export const liquidacionSchema = z.object({
  idLiquidacionRed: z.number().int(),
  idRed: z.number().int(),
  codigoRed: z.string(),
  nombreArchivo: z.string(),
  huellaArchivo: z.string(),
  idCuentaContableBanco: z.number().int(),
  estado: z.enum(['Importada', 'Aplicada']),
  idAsientoContable: z.number().int().nullable().optional(),
  fechaCarga: z.unknown().optional(),
  fechaAplicada: z.unknown().optional(),
  cantidadLineas: z.number().int(),
  emparejadas: z.number().int(),
  diferencias: z.number().int(),
  montoPorCobrar: montoTexto,
  montoPorPagar: montoTexto,
  netoBanco: montoTexto,
  lineas: z.array(lineaLiquidacionSchema),
})
export type Liquidacion = z.infer<typeof liquidacionSchema>

export const partidaRedSchema = z.object({
  idPartidaRed: z.number().int(),
  idRed: z.number().int(),
  codigoRed: z.string(),
  sentido: z.enum(['C', 'P']),
  referencia: z.string(),
  monto: montoTexto,
  fecha: z.string(),
  estado: z.enum(['Abierta', 'Liquidada']),
})

export const paginaPartidasSchema = z.object({
  items: z.array(partidaRedSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
  abiertasPorRed: z.array(z.object({ idRed: z.number().int(), codigoRed: z.string(), porCobrar: montoTexto, porPagar: montoTexto })),
})
export type PaginaPartidas = z.infer<typeof paginaPartidasSchema>

export const historialEstadoSchema = z.object({
  fechaHoraUtc: z.string().nullable().optional(),
  usuarioId: z.number().int().nullable().optional(),
  nombreUsuario: z.string().nullable().optional(),
  anterior: z.enum(ESTADOS_TERMINAL).nullable().optional(),
  nuevo: z.enum(ESTADOS_TERMINAL),
  motivo: z.string().nullable().optional(),
})
export type HistorialEstado = z.infer<typeof historialEstadoSchema>

export const TIPOS_MOVIMIENTO = ['Retiro', 'Deposito', 'Transferencia_Enviada', 'Transferencia_Recibida', 'Reverso'] as const
export const ETIQUETA_TIPO_MOVIMIENTO: Record<(typeof TIPOS_MOVIMIENTO)[number], string> = {
  Retiro: 'Retiro',
  Deposito: 'Depósito',
  Transferencia_Enviada: 'Transferencia enviada',
  Transferencia_Recibida: 'Transferencia recibida',
  Reverso: 'Reverso',
}

/** Solo la tarjeta enmascarada (****1234): el servidor nunca envía el número */
export const movimientoTerminalSchema = z.object({
  idTransaccion: z.number().int(),
  numeroComprobante: z.string(),
  tipoTransaccion: z.string(),
  tipoOperacion: z.string(),
  estado: z.string(),
  monto: z.number(),
  tarjeta: z.string().nullable().optional(),
  codigoRespuesta: z.string().nullable().optional(),
  idTransaccionRelacionada: z.number().int().nullable().optional(),
  fechaHoraSistema: z.string(),
})
export type MovimientoTerminal = z.infer<typeof movimientoTerminalSchema>

export const paginaMovimientosSchema = z.object({
  items: z.array(movimientoTerminalSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
