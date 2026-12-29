import { z } from 'zod'

import { apiClient } from '@/shared/api'

const transacciones = '/api/v1/transacciones'

export async function comprobarIntegridad(codigo: string, pdf: Blob) {
  const huella = new Uint8Array(await crypto.subtle.digest('SHA-256', await pdf.arrayBuffer()))
  const sha256 = Array.from(huella, byte => byte.toString(16).padStart(2, '0')).join('')
  const { data } = await apiClient.post(`${transacciones}/comprobantes/verificar`, { codigo, sha256 })
  return z.object({ valido: z.boolean() }).parse(data).valido
}

export async function simularEntregaComprobante(idTransaccion: number) {
  const { data } = await apiClient.post(`${transacciones}/${idTransaccion}/comprobante/envio-simulado`)
  return z.object({ estado: z.literal('SIMULADO') }).parse(data)
}
