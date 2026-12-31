import { z } from 'zod'

import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'
import { CUENTAS_ENDPOINTS } from '@/features/cuenta/api/cuentas.contract'

const listaCierreSchema = z.object({
  idCuenta: z.number().int().positive(),
  puedeCerrar: z.boolean(),
  puedeLiquidarIntereses: z.boolean().optional(),
  motivos: z.array(z.object({ codigo: z.string(), nombre: z.string() })).optional(),
  verificaciones: z.array(z.object({
    codigo: z.string(),
    resultado: z.enum(['Cumple', 'Impide', 'NoVerificable']),
    detalle: z.string(),
  })),
})

export async function consultarListaCierre(idCuenta: number) {
  const { data, status } = await apiClient.get<unknown>(`${CUENTAS_ENDPOINTS.detalle(idCuenta)}/cierre`)
  const lista = listaCierreSchema.safeParse(data)
  if (!lista.success || lista.data.idCuenta !== idCuenta) {
    throw new ApiError('No se pudo leer la lista de verificación.', status, 'respuesta_invalida')
  }
  return lista.data
}

export async function solicitarCierre(idCuenta: number, motivo: string, codigoMotivo?: string) {
  const { data, status } = await apiClient.post<unknown>(`${CUENTAS_ENDPOINTS.detalle(idCuenta)}/cierre`, {
    motivo, ...(codigoMotivo ? { codigoMotivo } : {}),
  })
  const solicitud = aceptadaSchema.safeParse(data)
  if (!solicitud.success) {
    throw new ApiError('No se pudo leer la confirmación de la solicitud.', status, 'respuesta_invalida')
  }
  return solicitud.data
}

export async function solicitarLiquidacionIntereses(idCuenta: number, motivo: string) {
  const { data, status } = await apiClient.post<unknown>(
    `${CUENTAS_ENDPOINTS.detalle(idCuenta)}/cierre/liquidacion-intereses`, { motivo },
  )
  const solicitud = aceptadaSchema.safeParse(data)
  if (!solicitud.success) {
    throw new ApiError('No se pudo leer la confirmación de la liquidación.', status, 'respuesta_invalida')
  }
  return solicitud.data
}

export async function descargarCertificadoCierre(idCuenta: number) {
  const { data, status } = await apiClient.get<Blob>(`${CUENTAS_ENDPOINTS.detalle(idCuenta)}/certificado-cierre`, {
    responseType: 'blob',
  })
  if (data.type !== 'application/pdf') {
    throw new ApiError('La respuesta no contiene el certificado PDF.', status, 'respuesta_invalida')
  }
  const url = URL.createObjectURL(data)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = `certificado-cierre-${idCuenta}.pdf`
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
