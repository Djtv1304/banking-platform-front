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

export type CampoAdicional = z.infer<typeof campoSchema>
export type ValoresCampos = Record<string, string | boolean | null>

export type RecursoCampos = 'productos' | 'canales' | 'oficinas' | 'clientes' | 'garantias'

function endpoint(recurso: RecursoCampos, id: number | string) {
  const bases = {
    productos: () => PRODUCTOS_ENDPOINTS.producto(Number(id)),
    canales: () => `/api/v1/catalogos/canales/${id}`,
    oficinas: () => `/api/v1/organizacion/agencias/${encodeURIComponent(id)}`,
    clientes: () => `/api/v1/clientes/${encodeURIComponent(id)}`,
    garantias: () => `/api/v1/creditos/bienes-garantia/${encodeURIComponent(id)}`,
  } satisfies Record<RecursoCampos, () => string>
  return `${bases[recurso]()}/campos-adicionales`
}

export async function consultarCampos(recurso: RecursoCampos, id: number | string, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(endpoint(recurso, id), { signal })
  const campos = campoSchema.array().safeParse(data)
  if (!campos.success) {
    throw new ApiError('No se pudieron cargar los campos adicionales.', status, 'respuesta_invalida')
  }
  return campos.data
}

export async function guardarCampos(recurso: RecursoCampos, id: number | string, valores: ValoresCampos) {
  await apiClient.put(endpoint(recurso, id), { valores })
}

export function valoresEditables(campos: CampoAdicional[], formulario: FormData): ValoresCampos {
  const valores = new Map<string, ValoresCampos[string]>()
  for (const campo of campos) {
    if (!campo.editable) continue
    const entrada = formulario.get(campo.clave)
    if (typeof entrada !== 'string') continue
    if (campo.tipo === 'BOOLEANO' && entrada !== '' && entrada !== 'true' && entrada !== 'false') continue
    valores.set(campo.clave, entrada === '' ? null : campo.tipo === 'BOOLEANO' ? entrada === 'true' : entrada)
  }
  return Object.fromEntries(valores)
}
