import { z } from 'zod'

const BASE = '/api/v1/organizacion/agencias'

export const AGENCIAS_ENDPOINTS = {
  lista: BASE,
  agencia: (id: string) => `${BASE}/${encodeURIComponent(id)}`,
  estado: (id: string) => `${BASE}/${encodeURIComponent(id)}/estado`,
  restauracion: (id: string) => `${BASE}/${encodeURIComponent(id)}/restauracion`,
  cierre: (id: string) => `${BASE}/${encodeURIComponent(id)}/cierre`,
  reasignacion: (id: string) => `${BASE}/${encodeURIComponent(id)}/cierre/reasignacion`,
  actividades: '/api/v1/organizacion/actividades-oficina',
  actividadesTipo: (tipo: string) => `/api/v1/organizacion/actividades-oficina/${encodeURIComponent(tipo)}`,
  interbancarias: '/api/v1/organizacion/actividades-oficina/transacciones-interbancarias',
  autorizaciones: '/api/v1/organizacion/autorizaciones-operacion',
} as const

export const tipoAgenciaSchema = z.enum(['Matriz', 'Sucursal', 'Agencia', 'Ventanilla', 'Movil', 'CNB'])

export const estadoAgenciaSchema = z.enum(['A', 'I', 'C', 'E'])

export const agenciaEstadoSchema = z.object({
  idAgencia: z.string().min(1),
  estado: estadoAgenciaSchema,
})

export type AgenciaEstadoUpdate =
  | { estado: 'A'; motivo: string }
  /** Suspender exige el aviso a la Superintendencia y al público, salvo que lo disponga el control */
  | { estado: 'I'; motivo: string; fechaAvisoCierre?: string; cierreDispuestoPorControl?: boolean }
  | { estado: 'E'; motivo: string; confirmacion: 'ELIMINAR' }

export const tipoBovedaAgencia = z.enum(['General', 'Mayor', 'Menor'])

export type AltaBovedaAgencia = {
  tipoBoveda: z.infer<typeof tipoBovedaAgencia>
  codigoBoveda: string
  idBovedaSuperior?: number
  limiteMinimo: string
  limiteMaximo: string
}

/** Respuesta del detalle, de ORG-01 (201) y de ORG-02 (200). */
export const agenciaDetalleSchema = z.object({
  idAgencia: z.string().trim().min(1),
  codigo: z.string(),
  tipoAgencia: tipoAgenciaSchema,
  estado: estadoAgenciaSchema,
  idCiudad: z.number().int().positive(),
  telefono: z.string().nullish(),
  direccion: z.string().nullish(),
  fechaCreacion: z.string(),
  codigoSeps: z.string().nullish(),
  responsable: z.string().nullish(),
  resolucionApertura: z.string().nullish(),
  fechaInformeAsambleaApertura: z.string().nullish(),
  permisoFuncionamiento: z.string().nullish(),
  fechaCierre: z.string().nullish(),
  resolucionCierre: z.string().nullish(),
  fechaAvisoCierre: z.string().nullish(),
  cierreDispuestoPorControl: z.boolean().nullish(),
  fechaInformeAsambleaCierre: z.string().nullish(),
})

export type TipoAgencia = z.infer<typeof tipoAgenciaSchema>
export type EstadoAgencia = z.infer<typeof estadoAgenciaSchema>
export type AgenciaDetalle = z.infer<typeof agenciaDetalleSchema>

/** ORG-01 · Backend genera `idAgencia` y lo devuelve en la respuesta. */
export interface AgenciaCreate {
  codigo: string
  tipoAgencia: TipoAgencia
  idCiudad: number
  telefono?: string
  direccion?: string
  codigoSeps?: string
  responsable?: string
  resolucionApertura?: string
  fechaInformeAsambleaApertura?: string
  permisoFuncionamiento?: string
}

/** ORG-02 · Parcial: solo los campos presentes cambian. `null` borra un opcional. */
export interface AgenciaUpdate {
  codigo?: string
  tipoAgencia?: TipoAgencia
  idCiudad?: number
  telefono?: string | null
  direccion?: string | null
  codigoSeps?: string | null
  responsable?: string | null
  resolucionApertura?: string | null
  fechaInformeAsambleaApertura?: string | null
  permisoFuncionamiento?: string | null
  fechaInformeAsambleaCierre?: string | null
  /** Obligatorio al cambiar el tipo de una oficina activa (queda pendiente de una segunda persona) */
  motivo?: string
}

/** GET /agencias/{id}/cierre: lo que falta para cerrar la oficina */
export const situacionCierreSchema = z.object({
  idAgencia: z.string(),
  totalCuentas: z.number().int().nonnegative(),
  /** Solo las primeras 200 */
  cuentas: z.array(z.object({ idCuenta: z.number().int(), numeroCuenta: z.string(), estado: z.string() })),
  totalCreditos: z.number().int().nonnegative(),
  diferenciasSaldo: z.array(z.object({ codigoCuenta: z.string(), importe: z.union([z.string(), z.number()]).transform(String) })),
  bloqueos: z.array(z.string()),
})
export type SituacionCierre = z.infer<typeof situacionCierreSchema>

export interface CierreAgencia {
  fechaCierre: string
  resolucionCierre: string
  motivo: string
  fechaAvisoCierre?: string
  cierreDispuestoPorControl: boolean
  fechaInformeAsambleaCierre?: string
}

export const actividadOficinaSchema = z.object({
  tipoAgencia: tipoAgenciaSchema,
  codigoTransaccion: z.string().min(1),
  idProducto: z.number().int().positive().nullable(),
  permitida: z.boolean(),
})
export type ActividadOficina = z.infer<typeof actividadOficinaSchema>

export interface MatrizOficina {
  actividades: { codigoTransaccion: string; idProducto: number | null; permitida: boolean }[]
  motivo: string
}

/** PAR-I01 · Operación autorizada o suspendida a un segmento (COMF art. 194). Sin filas no hay restricción. */
export const autorizacionOperacionSchema = z.object({
  segmento: z.number().int().min(1).max(5),
  codigoTransaccion: z.string().min(1),
  permitida: z.boolean(),
  vigenteDesde: z.iso.date(),
  motivo: z.string(),
})
export type AutorizacionOperacion = z.infer<typeof autorizacionOperacionSchema>
