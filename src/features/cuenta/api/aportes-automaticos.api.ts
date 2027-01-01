import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

const id = z.number().int().positive()
const monto = z.string().regex(/^\d+(\.\d+)?$/)

const aportes = z.object({
  autorizaciones: z.array(z.object({
    idAporteAutomatico: id,
    idCuentaAhorro: id,
    modalidad: z.enum(['DIA_FIJO', 'CON_CUOTA']),
    dia: z.number().int().nullable(),
    idCredito: id.nullable(),
    monto,
    vigenciaDesde: z.iso.date(),
    vigenciaHasta: z.iso.date(),
    idArchivo: id,
    estado: z.enum(['PENDIENTE', 'ACTIVA', 'RECHAZADA', 'SUSPENDIDA', 'VENCIDA']),
    registradaPorMi: z.boolean(),
    motivoSuspension: z.string().nullable(),
  })),
  cobros: z.array(z.object({
    idCobro: id,
    periodo: z.number().int(),
    monto,
    estado: z.enum(['PENDIENTE', 'COBRADO', 'OMITIDO', 'REVERSADO']),
    codigoMotivo: z.string().nullable(),
    intentos: z.number().int(),
    ultimoIntento: z.iso.date(),
    idTransaccion: id.nullable(),
  })),
})
const opciones = z.object({
  cuentas: z.array(z.object({ idCuenta: id, terminacion: z.string(), producto: z.string() })),
  creditos: z.array(id),
  documentos: z.array(z.object({ idArchivo: id, nombre: z.string() })),
})
const solicitud = z.object({ idSolicitud: id })

export type AportesAutomaticos = z.infer<typeof aportes>
export type AutorizacionAporte = AportesAutomaticos['autorizaciones'][number]
export type CobroAporte = AportesAutomaticos['cobros'][number]
export type OpcionesAporte = z.infer<typeof opciones>

export interface NuevaAutorizacion {
  idCuentaAhorro: number
  monto: string
  modalidad: AutorizacionAporte['modalidad']
  dia: number | null
  idCredito: number | null
  vigenciaDesde: string
  vigenciaHasta: string
  idArchivo: number
}

function validar<T extends z.ZodType>(schema: T, data: unknown, status: number): z.infer<T> {
  const parsed = schema.safeParse(data)
  if (!parsed.success) throw new ApiError('No pudimos leer la respuesta del servidor.', status, 'respuesta_invalida')
  return parsed.data
}

const ruta = (cuenta: number) => `/api/v1/cuentas/${cuenta}/aportes-automaticos`
export const aportesAutomaticosKey = (cuenta: number) => ['cuentas', 'aportes-automaticos', cuenta] as const

export async function consultarAportesAutomaticos(cuenta: number) {
  const { data, status } = await apiClient.get<unknown>(ruta(cuenta))
  return validar(aportes, data, status)
}

export async function consultarOpcionesAporte(cuenta: number) {
  const { data, status } = await apiClient.get<unknown>(`${ruta(cuenta)}/opciones`)
  return validar(opciones, data, status)
}

export async function registrarAporteAutomatico(cuenta: number, datos: NuevaAutorizacion) {
  await apiClient.post(ruta(cuenta), datos)
}

export async function verificarAporteAutomatico(cuenta: number, aporte: number, aprobada: boolean) {
  await apiClient.post(`${ruta(cuenta)}/${aporte}/verificacion`, { aprobada })
}

export async function suspenderAporteAutomatico(cuenta: number, aporte: number, motivo: string) {
  await apiClient.post(`${ruta(cuenta)}/${aporte}/suspension`, { motivo })
}

export async function solicitarReversoAporte(cuenta: number, cobro: number, motivo: string) {
  const { data, status } = await apiClient.post<unknown>(`${ruta(cuenta)}/cobros/${cobro}/reverso`, { motivo })
  return validar(solicitud, data, status)
}
