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

export type RecursoCampos = 'productos' | 'canales' | 'oficinas' | 'clientes' | 'empresas' | 'garantias'

export function prefijoCampos(recurso: RecursoCampos, sesion: readonly [string, string], personal = false) {
  return [personal ? 'campos-adicionales-personales' : 'campos-adicionales', recurso, ...sesion] as const
}

function endpoint(recurso: RecursoCampos, id: number | string, ruta = '') {
  const bases = {
    productos: () => PRODUCTOS_ENDPOINTS.producto(Number(id)),
    canales: () => `/api/v1/catalogos/canales/${id}`,
    oficinas: () => `/api/v1/organizacion/agencias/${encodeURIComponent(id)}`,
    clientes: () => `/api/v1/clientes/${encodeURIComponent(id)}`,
    empresas: () => `/api/v1/clientes/${encodeURIComponent(id)}`,
    garantias: () => `/api/v1/creditos/bienes-garantia/${encodeURIComponent(id)}`,
  } satisfies Record<RecursoCampos, () => string>
  const ambito = recurso === 'empresas' ? '?ambito=EMPRESA' : ''
  return `${bases[recurso]()}/campos-adicionales${ruta}${ambito}`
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

export async function consultarCamposPersonales(recurso: RecursoCampos, id: number | string, signal?: AbortSignal) {
  const { data, status } = await apiClient.get<unknown>(endpoint(recurso, id, '/personales'), { signal })
  const campos = campoSchema.extend({ valor: z.null() }).array().safeParse(data)
  if (!campos.success) {
    throw new ApiError('No se pudieron cargar los campos personales.', status, 'respuesta_invalida')
  }
  return campos.data
}

export async function guardarCamposPersonales(recurso: RecursoCampos, id: number | string, valores: ValoresCampos) {
  await apiClient.put(endpoint(recurso, id, '/personales'), { valores })
}

export async function desafiarCampoPersonal(recurso: RecursoCampos, id: number | string, clave: string) {
  const { data, status } = await apiClient.post<unknown>(endpoint(recurso, id, '/personales/revelacion/desafio'), { clave })
  const desafio = z.object({
    idDesafio: z.string().min(1),
    comprobante: z.string().min(1),
    expiraEn: z.string(),
    requiereCodigo: z.literal(true),
  }).safeParse(data)
  if (!desafio.success) {
    throw new ApiError('No se pudo preparar la verificación.', status, 'respuesta_invalida')
  }
  return desafio.data
}

export async function revelarCampoPersonal(recurso: RecursoCampos, id: number | string, clave: string, prueba: {
  idDesafio?: string
  comprobante?: string
  codigo?: string
}) {
  const { data, status } = await apiClient.post<unknown>(endpoint(recurso, id, '/personales/revelacion'), { clave, ...prueba })
  const respuesta = z.object({ valor: z.string().nullable() }).safeParse(data)
  if (!respuesta.success) {
    throw new ApiError('No se pudo mostrar el campo personal.', status, 'respuesta_invalida')
  }
  return respuesta.data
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
