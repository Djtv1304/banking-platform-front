import { ApiError, apiClient } from '@/shared/api'
import {
  actualizarReglaSchema,
  detalleAlertaSchema,
  esquemaNotaRevision,
  paginaAlertasSchema,
  reglaAceptadaSchema,
  reglasAlertaSchema,
  type ActualizarReglaInput,
  type EstadoAlerta,
} from '@/features/auditoria/api/alertas.contract'

const BASE_ALERTAS = '/api/v1/auditoria/alertas'
const BASE_REGLAS = '/api/v1/auditoria/reglas-alerta'

export interface FiltrosAlertas {
  estado?: EstadoAlerta
  page: number
  pageSize: number
}

/** GET /api/v1/auditoria/alertas — listado paginado (nuevas primero) */
export async function listarAlertas({ estado, page, pageSize }: FiltrosAlertas) {
  const { data } = await apiClient.get(BASE_ALERTAS, {
    params: { ...(estado ? { estado } : {}), page, pageSize },
  })
  return paginaAlertasSchema.parse(data)
}

/** GET /api/v1/auditoria/alertas/{idAlerta} — detalle con los eventos de la ventana */
export async function obtenerAlerta(idAlerta: number) {
  const { data } = await apiClient.get(`${BASE_ALERTAS}/${idAlerta}`)
  return detalleAlertaSchema.parse(data)
}

/** POST /api/v1/auditoria/alertas/{idAlerta}/revision — la nota va únicamente en el body */
export async function revisarAlerta(idAlerta: number, nota: string) {
  const body = esquemaNotaRevision.parse({ nota })
  await apiClient.post(`${BASE_ALERTAS}/${idAlerta}/revision`, body)
}

/** GET /api/v1/auditoria/reglas-alerta — catálogo de reglas configurables */
export async function listarReglasAlerta() {
  const { data } = await apiClient.get(BASE_REGLAS)
  return reglasAlertaSchema.parse(data)
}

/** PUT /api/v1/auditoria/reglas-alerta/{codigo} — 202 con idSolicitud pendiente de aprobación */
export async function actualizarReglaAlerta(codigo: string, entrada: ActualizarReglaInput) {
  const body = actualizarReglaSchema.parse(entrada)
  const { data, status } = await apiClient.put<unknown>(
    `${BASE_REGLAS}/${encodeURIComponent(codigo)}`,
    body,
  )
  if (status !== 202) {
    throw new ApiError('El servidor no confirmó la solicitud de aprobación.', status, 'respuesta_invalida')
  }
  return reglaAceptadaSchema.parse(data)
}
