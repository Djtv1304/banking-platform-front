import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

/** GOB-I02 · Cada tipo de documento decide sus `campos`: la pantalla los muestra sin conocerlos */
const documento = z.object({
  tipo: z.string(),
  nombre: z.string(),
  entidad: z.string(),
  fecha: z.iso.date(),
  estado: z.string(),
  valido: z.boolean(),
  campos: z.array(z.object({ codigo: z.string(), etiqueta: z.string(), valor: z.string() })),
})

export type DocumentoVerificado = z.infer<typeof documento>

/** El código viaja en el cuerpo: en la dirección quedaría en el historial y en los registros */
export async function verificarDocumento(codigo: string) {
  const { data, status } = await apiClient.post<unknown>('/api/v1/verificacion/documentos', { codigo })
  const leido = documento.safeParse(data)
  if (!leido.success) throw new ApiError('No se pudo leer la respuesta de la verificación.', status, 'respuesta_invalida')
  return leido.data
}
