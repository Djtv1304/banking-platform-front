import { z } from 'zod'
import { CLIENTES_ENDPOINTS } from '@/features/clientes/api/clientes.contract'
import { apiClient } from '@/shared/api'

const finalidad = z.enum(['CONSULTA_IDENTIDAD', 'CONSULTA_SRI'])
const resultado = z.enum(['ENCONTRADO', 'NO_ENCONTRADO', 'NO_DISPONIBLE', 'ACTIVO', 'SUSPENDIDO', 'CANCELADO'])
const entero = z.number().int().positive()
const aviso = z.object({
  finalidad,
  versionAviso: entero,
  aviso: z.string(),
  idConsentimiento: entero.nullable(),
  vigente: z.boolean(),
  aplicable: z.boolean(),
})
const vista = z.object({
  simulado: z.literal(true),
  opciones: z.array(aviso),
  historial: z.array(z.object({
    idConsulta: entero,
    idConsentimiento: entero,
    finalidad,
    versionAviso: entero,
    fechaConsentimiento: z.iso.datetime({ offset: true }),
    fecha: z.iso.datetime({ offset: true }),
    resultado,
  })),
  siguiente: entero.nullable(),
})

export type OpcionConsulta = z.infer<typeof aviso>
export type OperacionConsulta =
  | { tipo: 'otorgar'; finalidad: OpcionConsulta['finalidad']; versionAviso: number; idArchivo: number; idRepresentante?: number }
  | { tipo: 'retirar'; idConsentimiento: number }
  | { tipo: 'consultar'; finalidad: OpcionConsulta['finalidad']; motivo: 'ALTA_CLIENTE' | 'ACTUALIZACION_FICHA' }

const ruta = (id: number) => `${CLIENTES_ENDPOINTS.detalle(id)}/consultas-externas`

export async function listarConsultas(id: number, antes: number | null, signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(ruta(id), { params: { antes }, signal })
  return vista.parse(data)
}

export async function operarConsulta(id: number, operacion: OperacionConsulta) {
  const { tipo, ...datos } = operacion
  if (tipo === 'retirar') {
    await apiClient.delete(`${ruta(id)}/consentimientos/${operacion.idConsentimiento}`)
  } else if (tipo === 'otorgar') {
    await apiClient.post(`${ruta(id)}/consentimientos`, { ...datos, confirmaFirma: true })
  } else {
    await apiClient.post(ruta(id), datos)
  }
}
