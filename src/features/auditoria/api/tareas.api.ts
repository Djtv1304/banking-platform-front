import { apiClient } from '@/shared/api'
import {
  paginaEjecucionesSchema,
  resultadoCambioEstadoSchema,
  resultadoCambioHorarioSchema,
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

/** PATCH /api/v1/sistema/tareas/{codigo}/estado — activar (A) o desactivar (I); motivo y confirmación solo en el body */
export async function cambiarEstadoTarea(codigo: string, estado: 'A' | 'I', motivo: string, confirmarCritica: boolean) {
  const { data } = await apiClient.patch(`${BASE}/${encodeURIComponent(codigo)}/estado`, { estado, motivo, confirmarCritica })
  return resultadoCambioEstadoSchema.parse(data)
}

/** PATCH /api/v1/sistema/tareas/{codigo}/horario — `hora` (HH:MM) en diarias/anual o `intervaloSegundos` en periódicas */
export async function cambiarHorarioTarea(
  codigo: string,
  horario: { hora: string } | { intervaloSegundos: number },
  motivo: string,
  confirmarCritica: boolean,
) {
  const { data } = await apiClient.patch(`${BASE}/${encodeURIComponent(codigo)}/horario`, { ...horario, motivo, confirmarCritica })
  return resultadoCambioHorarioSchema.parse(data)
}
