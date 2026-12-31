import { z } from 'zod'

import { apiClient } from '@/shared/api'
import { ErrorInterfazCredito } from '@/features/credito/presentacion'

const base = '/api/v1/creditos'
const fila = z.record(z.string(), z.unknown())
const version = z.object({
  idConfiguracion: z.number(),
  vigenciaDesde: z.iso.date(),
  vigenciaHasta: z.iso.date().nullable(),
  porConfirmar: z.boolean(),
  creadoPor: z.string().nullable(),
  idSolicitud: z.number().nullable(),
  filas: fila.array(),
})
const configuracion = z.object({
  fechaConsulta: z.iso.date(),
  versiones: version.array(),
  baseHeredada: fila.array().nullable(),
  basePorConfirmar: z.boolean(),
})
const politica = z.object({
  fechaConsulta: z.iso.date(),
  fechaContable: z.iso.date(),
  parametros: z.object({
    clave: z.string(),
    descripcion: z.string(),
    unidad: z.string().nullable(),
    valor: z.string().nullable(),
    vigenciaDesde: z.iso.date().nullable(),
    vigenciaHasta: z.iso.date().nullable(),
    porConfirmar: z.boolean(),
  }).array(),
})
const nivelExigido = z.object({
  nivelRequerido: z.number(),
  aprobacionesRequeridas: z.number(),
  /** Ausente en un backend sin ponderación */
  ponderacionRequerida: z.number().optional(),
  organosRequeridos: z.string().array(),
  motivos: z.string().array(),
})
const solicitud = z.object({ idSolicitud: z.number(), estado: z.literal('Pendiente') })

function validar<T>(schema: z.ZodType<T>, datos: unknown): T {
  const resultado = schema.safeParse(datos)
  if (!resultado.success) {
    throw new ErrorInterfazCredito('No pudimos interpretar la respuesta de configuración de crédito.')
  }
  return resultado.data
}

export type Fila = z.infer<typeof fila>
export type Configuracion = z.infer<typeof configuracion>
export type NivelExigido = z.infer<typeof nivelExigido>
export type OperacionNivel = 'OTORGAMIENTO' | 'NOVACION' | 'REFINANCIAMIENTO' | 'REESTRUCTURACION' | 'CONTINGENTE'
/** La versión que rige en la fecha consultada; sin versiones, la heredada. */
export function filasVigentes({ versiones, baseHeredada, fechaConsulta }: Configuracion): Fila[] {
  if (!versiones.length) return baseHeredada ?? []
  return versiones.find(v => v.vigenciaDesde <= fechaConsulta && (!v.vigenciaHasta || v.vigenciaHasta >= fechaConsulta))?.filas ?? []
}
export type Politica = z.infer<typeof politica>

export async function consultarConfiguracion(clase: string, alcance: number, signal: AbortSignal) {
  const { data } = await apiClient.get<unknown>(`${base}/configuracion/${clase}`, { params: { alcance }, signal })
  return validar(configuracion, data)
}

export async function proponerConfiguracion(clase: string, alcance: number, vigenciaDesde: string, motivo: string, filas: Fila[]) {
  const { data } = await apiClient.put<unknown>(`${base}/configuracion/${clase}`, { vigenciaDesde, motivo, filas }, { params: { alcance } })
  return validar(solicitud, data)
}

export async function simularNivel(caso: {
  monto: string; idTipoCredito: number; fecha: string; operacion: OperacionNivel
  criterios: string[]; originalConsejo: boolean; idAgencia: string | null
}) {
  const params = new URLSearchParams({
    monto: caso.monto, idTipoCredito: String(caso.idTipoCredito), fecha: caso.fecha,
    operacion: caso.operacion, originalConsejo: String(caso.originalConsejo),
  })
  for (const criterio of caso.criterios) params.append('criterio', criterio)
  if (caso.idAgencia) params.set('idAgencia', caso.idAgencia)
  const { data } = await apiClient.get<unknown>(`${base}/niveles-aprobacion`, { params })
  return validar(nivelExigido, data)
}

export async function consultarPolitica(fecha: string, signal: AbortSignal) {
  const { data } = await apiClient.get<unknown>(`${base}/parametros-politica`, { params: fecha ? { fecha } : {}, signal })
  return validar(politica, data)
}

export async function proponerPolitica(clave: string, valor: string, vigenciaDesde: string) {
  const { data } = await apiClient.put<unknown>(`${base}/parametros-politica/${encodeURIComponent(clave)}`, { valor, vigenciaDesde })
  return validar(solicitud, data)
}
