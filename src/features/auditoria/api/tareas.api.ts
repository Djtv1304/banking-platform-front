import { apiClient } from '@/shared/api'
import {
  paginaEjecucionesSchema,
  resultadoReejecucionSchema,
  tareasSchema,
} from '@/features/auditoria/api/tareas.contract'

const BASE = '/api/v1/sistema/tareas'

/** GET /api/v1/sistema/tareas — listado de tareas con última ejecución (el backend ordena fallidas primero) */
export async function listarTareas() {
  const { data } = await apiClient.get(BASE)
  return tareasSchema.parse(data)
}

/** GET /api/v1/sistema/tareas/{codigo}/ejecuciones — historial paginado de ejecuciones de una tarea */
export async function listarEjecucionesTarea(codigo: string, page: number, pageSize: number) {
  const { data } = await apiClient.get(`${BASE}/${encodeURIComponent(codigo)}/ejecuciones`, {
    params: { page, pageSize },
  })
  return paginaEjecucionesSchema.parse(data)
}

/** POST /api/v1/sistema/tareas/{codigo}/ejecuciones — reejecución manual con motivo únicamente en el body */
export async function reejecutarTarea(codigo: string, motivo: string) {
  const { data } = await apiClient.post(`${BASE}/${encodeURIComponent(codigo)}/ejecuciones`, { motivo })
  return resultadoReejecucionSchema.parse(data)
}
