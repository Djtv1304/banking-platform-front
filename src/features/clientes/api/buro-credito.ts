import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

const reporteSchema = z.object({
  idReporte: z.number().int().positive(),
  idCliente: z.number().int().positive(),
  score: z.number().int(),
  diasMoraMaxima: z.number().int(),
  operacionesCastigadas: z.number().int(),
  deudaSistema: z.string().regex(/^\d+(\.\d{1,2})?$/).transform((valor) => valor as `${number}`),
  historialPositivo: z.number().int(),
  historialFraude: z.boolean(),
  fechaConsulta: z.iso.datetime({ offset: true }),
  fechaReporte: z.iso.date(),
  vigenteHasta: z.iso.date(),
  origen: z.enum(['Simulado', 'Servicio']),
})

export type ReporteBuro = z.infer<typeof reporteSchema>

function leerReporte(data: unknown, status: number, idCliente: number): ReporteBuro {
  const resultado = reporteSchema.safeParse(data)
  if (!resultado.success || resultado.data.idCliente !== idCliente) {
    throw new ApiError('No pudimos leer el reporte del buró.', status, 'respuesta_invalida')
  }
  return resultado.data
}

export async function obtenerBuroVigente(idCliente: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(
    `/api/v1/creditos/clientes/${idCliente}/buro/vigente`,
    { signal },
  )
  return leerReporte(data, status, idCliente)
}

export async function consultarBuro(idCliente: number) {
  const { data, status } = await apiClient.post<unknown>('/api/v1/creditos/buro/consultas', {
    idCliente,
    consentimientoTitular: true,
  })
  return leerReporte(data, status, idCliente)
}
