import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'
import { PRODUCTOS_ENDPOINTS } from '@/features/organizacion/api/productos.contract'

const campoSchema = z.object({
  clave: z.string().regex(/^[a-z0-9_]{1,48}$/),
  etiqueta: z.string().min(1),
  tipo: z.enum(['TEXTO', 'ENTERO', 'DECIMAL', 'FECHA', 'BOOLEANO']),
  editable: z.boolean(),
  obligatorio: z.boolean(),
  valor: z.string().nullable(),
})

export type CampoProducto = z.infer<typeof campoSchema>
export type ValoresProducto = Record<string, string | boolean | null>

const endpoint = (idProducto: number) => `${PRODUCTOS_ENDPOINTS.producto(idProducto)}/campos-adicionales`

export async function consultarCamposProducto(idProducto: number, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(endpoint(idProducto), { signal })
  const campos = campoSchema.array().safeParse(data)
  if (!campos.success) {
    throw new ApiError('No se pudieron cargar los campos adicionales.', status, 'respuesta_invalida')
  }
  return campos.data
}

export async function guardarCamposProducto(idProducto: number, valores: ValoresProducto) {
  await apiClient.put(endpoint(idProducto), { valores })
}

export function valoresEditables(campos: CampoProducto[], formulario: FormData): ValoresProducto {
  const valores = new Map<string, ValoresProducto[string]>()
  for (const campo of campos) {
    if (!campo.editable) continue
    const entrada = formulario.get(campo.clave)
    if (typeof entrada !== 'string') continue
    if (campo.tipo === 'BOOLEANO' && entrada !== '' && entrada !== 'true' && entrada !== 'false') continue
    valores.set(campo.clave, entrada === '' ? null : campo.tipo === 'BOOLEANO' ? entrada === 'true' : entrada)
  }
  return Object.fromEntries(valores)
}
